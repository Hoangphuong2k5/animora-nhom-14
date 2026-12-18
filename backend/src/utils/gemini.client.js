import { GoogleGenerativeAI } from '@google/generative-ai';
import CircuitBreaker from 'opossum';
import geminiConfig from '../config/gemini.config.js';
import logger from './logger.js';

/**
 * GeminiClient - tích hợp dịch vụ ngoài theo Rule 18 (Resilience):
 *  - Timeout cứng cho mỗi lần gọi (không bao giờ chờ vô hạn)
 *  - Circuit Breaker (opossum): lỗi liên tục -> mở mạch, trả lỗi ngay, không cạn thread/socket
 *  - Retry chỉ với lỗi mạng chập chờn / 429 / 5xx bằng Exponential Backoff with Jitter
 *    (KHÔNG retry lỗi logic 400, 401, 403, 404)
 * Việc fallback (Graceful Degradation) do AiService quyết định.
 */
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

const isRetryableError = (error) => {
  if (error && error.code === 'EOPENBREAKER') return false;
  if (error && error.status !== undefined) return RETRYABLE_STATUS.has(Number(error.status));
  return true; // timeout / lỗi mạng không có status
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Exponential backoff with full jitter: random(0, base * 2^attempt)
const computeBackoffMs = (attempt, baseMs = 300, capMs = 3000) =>
  Math.floor(Math.random() * Math.min(capMs, baseMs * 2 ** attempt));

const VERTEX_EXPRESS_BASE_URL =
  'https://aiplatform.googleapis.com/v1/publishers/google/models';

const isVertexExpressMode = (config) =>
  String(config?.provider || '').toLowerCase() === 'vertex';

const buildCombinedSystemPrompt = (basePrompt, extraSystemInstruction = null) => {
  const cleanExtra =
    typeof extraSystemInstruction === 'string' && extraSystemInstruction.trim()
      ? extraSystemInstruction.trim()
      : null;
  return cleanExtra ? `${basePrompt}\n\n${cleanExtra}` : basePrompt;
};

class GeminiClient {
  constructor(config = geminiConfig, sdkFactory = null, fetchImpl = null) {
    this.config = config;
    this.sdkFactory = sdkFactory;
    this.fetchImpl = fetchImpl;
    this.model = null;
    this.dynamicModelCache = { key: null, model: null };
    this.breaker = new CircuitBreaker((payload) => this.callOnce(payload), {
      timeout: config.timeoutMs,
      errorThresholdPercentage: 50,
      volumeThreshold: 5,
      resetTimeout: 30000,
    });
    this.breaker.on('open', () => logger.warn('Gemini circuit breaker OPEN'));
    this.breaker.on('halfOpen', () => logger.info('Gemini circuit breaker HALF-OPEN'));
    this.breaker.on('close', () => logger.info('Gemini circuit breaker CLOSED'));
  }

  isAvailable() {
    return this.config.isConfigured;
  }

  getModel(extraSystemInstruction = null) {
    const cleanExtra =
      typeof extraSystemInstruction === 'string' && extraSystemInstruction.trim()
        ? extraSystemInstruction.trim()
        : null;

    if (!cleanExtra) {
      if (!this.model) {
        const genAI = this.sdkFactory
          ? this.sdkFactory(this.config.apiKey)
          : new GoogleGenerativeAI(this.config.apiKey);
        this.model = genAI.getGenerativeModel({
          model: this.config.model,
          systemInstruction: this.config.systemPrompt,
        });
      }
      return this.model;
    }

    if (this.dynamicModelCache.key === cleanExtra && this.dynamicModelCache.model) {
      return this.dynamicModelCache.model;
    }

    const genAI = this.sdkFactory
      ? this.sdkFactory(this.config.apiKey)
      : new GoogleGenerativeAI(this.config.apiKey);
    const combinedPrompt = buildCombinedSystemPrompt(this.config.systemPrompt, cleanExtra);
    const dynamicModel = genAI.getGenerativeModel({
      model: this.config.model,
      systemInstruction: combinedPrompt,
    });
    this.dynamicModelCache = { key: cleanExtra, model: dynamicModel };
    return dynamicModel;
  }

  async callVertexExpress({ history = [], message, systemInstruction = null }) {
    const fetchFn = this.fetchImpl || globalThis.fetch;
    if (typeof fetchFn !== 'function') {
      throw new Error('Fetch API không khả dụng trong môi trường hiện tại');
    }
    const modelName = encodeURIComponent(this.config.model || 'gemini-2.5-flash');
    const endpoint = `${VERTEX_EXPRESS_BASE_URL}/${modelName}:generateContent`;
    const systemPrompt = buildCombinedSystemPrompt(
      this.config.systemPrompt,
      systemInstruction
    );
    const contents = [
      ...(Array.isArray(history) ? history : []),
      { role: 'user', parts: [{ text: String(message ?? '') }] },
    ];

    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': String(this.config.apiKey || '').trim(),
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
      }),
      signal:
        typeof AbortSignal?.timeout === 'function'
          ? AbortSignal.timeout(Number(this.config.timeoutMs) || 10000)
          : undefined,
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const apiMsg = data?.error?.message || `Vertex AI Express HTTP ${res.status}`;
      const error = new Error(apiMsg);
      error.status = res.status;
      error.code = data?.error?.status || `HTTP_${res.status}`;
      throw error;
    }

    const parts = data?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(parts)
      ? parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').trim()
      : '';
    if (!text) {
      const error = new Error('Vertex AI Express trả về phản hồi rỗng');
      error.status = 502;
      throw error;
    }
    return text;
  }

  async callOnce({ history, message, systemInstruction = null }) {
    if (!this.sdkFactory && isVertexExpressMode(this.config)) {
      return this.callVertexExpress({ history, message, systemInstruction });
    }
    const chat = this.getModel(systemInstruction).startChat({ history });
    const result = await chat.sendMessage(message);
    return result.response.text();
  }

  /**
   * @param {{history: Array<{role:'user'|'model', parts:Array<{text:string}>}>, message: string}} payload
   * @returns {Promise<string>} nội dung trả lời
   */
  async generate(payload) {
    if (!this.isAvailable()) {
      const error = new Error('GEMINI_API_KEY chưa được cấu hình');
      error.code = 'GEMINI_NOT_CONFIGURED';
      throw error;
    }

    let lastError;
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt += 1) {
      try {
        return await this.breaker.fire(payload);
      } catch (error) {
        lastError = error;
        if (!isRetryableError(error) || attempt === this.config.maxRetries) break;
        const delayMs = computeBackoffMs(attempt);
        logger.warn('Gemini call failed, retrying', {
          attempt: attempt + 1,
          delayMs,
          message: error.message,
          status: error.status,
        });
        await sleep(delayMs);
      }
    }
    throw lastError;
  }
}

const defaultGeminiClient = new GeminiClient();
export { defaultGeminiClient, GeminiClient, isRetryableError, computeBackoffMs };
export default defaultGeminiClient;
