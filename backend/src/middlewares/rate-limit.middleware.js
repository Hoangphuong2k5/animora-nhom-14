/**
 * Middleware rate-limit theo IP gọn nhẹ không cần dependency ngoài.
 * Hỗ trợ nhiều cửa sổ trượt đồng thời (mặc định: 15 req / phút và 60 req / giờ / IP),
 * tự dọn bộ nhớ định kỳ và dùng .unref() để không treo vòng lặp sự kiện / Jest.
 */

const DEFAULT_WINDOWS = Object.freeze([
  { windowMs: 60 * 1000, max: 15, label: 'phút' },
  { windowMs: 60 * 60 * 1000, max: 60, label: 'giờ' },
]);

const MAX_TRACKED_KEYS = 10000;

function extractClientIp(req) {
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const raw = req?.ip || req?.socket?.remoteAddress || req?.connection?.remoteAddress || 'unknown';
  return String(raw).replace(/^::ffff:/, '').trim() || 'unknown';
}

export function createIpRateLimiter({
  windows = DEFAULT_WINDOWS,
  keyGenerator = extractClientIp,
  cleanupIntervalMs = 5 * 60 * 1000,
  nowFn = () => Date.now(),
  errorMessageBuilder = (retryAfterSeconds) =>
    `Bạn đã gửi quá nhiều câu hỏi tới Trợ lý AI. Vui lòng thử lại sau ${retryAfterSeconds} giây.`,
} = {}) {
  const normalizedWindows = (Array.isArray(windows) && windows.length ? windows : DEFAULT_WINDOWS)
    .map((w) => ({
      windowMs: Math.max(1000, Number(w.windowMs) || 60000),
      max: Math.max(1, Math.trunc(Number(w.max) || 15)),
      label: w.label || '',
    }))
    .sort((a, b) => a.windowMs - b.windowMs);

  const maxWindowMs = normalizedWindows[normalizedWindows.length - 1].windowMs;
  const store = new Map();

  const pruneStaleEntries = () => {
    const now = nowFn();
    const cutoff = now - maxWindowMs;
    for (const [key, timestamps] of store.entries()) {
      const kept = timestamps.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        store.delete(key);
      } else if (kept.length !== timestamps.length) {
        store.set(key, kept);
      }
    }
  };

  let cleanupTimer = null;
  if (cleanupIntervalMs > 0) {
    cleanupTimer = setInterval(pruneStaleEntries, cleanupIntervalMs);
    if (typeof cleanupTimer.unref === 'function') {
      cleanupTimer.unref();
    }
  }

  const middleware = (req, res, next) => {
    const now = nowFn();
    const key = String(keyGenerator(req) || 'unknown');
    const cutoff = now - maxWindowMs;

    if (!store.has(key) && store.size >= MAX_TRACKED_KEYS) {
      pruneStaleEntries();
      if (store.size >= MAX_TRACKED_KEYS) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) store.delete(oldestKey);
      }
    }

    const existing = store.get(key) || [];
    const activeTimestamps = existing.filter((ts) => ts > cutoff);

    let violated = null;
    for (const win of normalizedWindows) {
      const winCutoff = now - win.windowMs;
      const inWindow = activeTimestamps.filter((ts) => ts > winCutoff);
      if (inWindow.length >= win.max) {
        const oldestTs = inWindow[0] ?? now;
        const retryAfterMs = Math.max(1000, oldestTs + win.windowMs - now);
        const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
        if (!violated || retryAfterSeconds > violated.retryAfterSeconds) {
          violated = { win, retryAfterSeconds };
        }
      }
    }

    const primaryWindow = normalizedWindows[0];
    const primaryCount = activeTimestamps.filter((ts) => ts > now - primaryWindow.windowMs).length;

    if (violated) {
      store.set(key, activeTimestamps);
      if (typeof res?.set === 'function') {
        res.set('Retry-After', String(violated.retryAfterSeconds));
        res.set('X-RateLimit-Limit', String(violated.win.max));
        res.set('X-RateLimit-Remaining', '0');
        res.set(
          'X-RateLimit-Reset',
          String(Math.ceil((now + violated.retryAfterSeconds * 1000) / 1000))
        );
      }
      return res.status(429).json({
        success: false,
        errorCode: 'TOO_MANY_REQUESTS',
        message: errorMessageBuilder(violated.retryAfterSeconds, violated.win),
        retryAfterSeconds: violated.retryAfterSeconds,
      });
    }

    activeTimestamps.push(now);
    store.set(key, activeTimestamps);

    if (typeof res?.set === 'function') {
      res.set('X-RateLimit-Limit', String(primaryWindow.max));
      res.set('X-RateLimit-Remaining', String(Math.max(0, primaryWindow.max - (primaryCount + 1))));
      res.set(
        'X-RateLimit-Reset',
        String(Math.ceil((now + primaryWindow.windowMs) / 1000))
      );
    }

    return next();
  };

  middleware.reset = () => {
    store.clear();
  };

  middleware.stop = () => {
    if (cleanupTimer) {
      clearInterval(cleanupTimer);
      cleanupTimer = null;
    }
    store.clear();
  };

  middleware.getTrackedKeyCount = () => store.size;

  return middleware;
}

export const aiChatRateLimiter = createIpRateLimiter({
  windows: DEFAULT_WINDOWS,
});

export default aiChatRateLimiter;

