import { AsyncLocalStorage } from 'async_hooks';
import crypto from 'crypto';

const traceStorage = new AsyncLocalStorage();

const stripQueryPath = (rawPath) => {
  if (!rawPath) return '/';
  const [cleanPath] = String(rawPath).split('?');
  return cleanPath || '/';
};

const extractClientIp = (req) => {
  if (!req) return null;
  const forwarded = req.headers?.['x-forwarded-for'];
  let rawIp = null;
  if (typeof forwarded === 'string' && forwarded.trim()) {
    rawIp = forwarded.split(',')[0].trim();
  } else if (Array.isArray(forwarded) && forwarded.length > 0) {
    rawIp = String(forwarded[0] || '').trim();
  }
  if (!rawIp) {
    rawIp = req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || null;
  }
  if (!rawIp) return null;
  return String(rawIp).trim().replace(/^::ffff:/i, '').slice(0, 45) || null;
};

/**
 * Middleware khởi tạo Distributed Trace Context (traceId + clientIp) cho mỗi HTTP Request
 */
const traceMiddleware = (req, res, next) => {
  const incomingTraceId = req.headers?.['x-trace-id'] || req.headers?.['x-correlation-id'];
  const traceId = incomingTraceId || crypto.randomUUID();
  const clientIp = extractClientIp(req);
  const path = stripQueryPath(req.originalUrl || req.url);

  res.setHeader('X-Trace-Id', traceId);

  traceStorage.run({ traceId, method: req.method, path, clientIp }, () => {
    next();
  });
};

const getTraceId = () => {
  const store = traceStorage.getStore();
  return store && store.traceId ? store.traceId : 'system-background-trace';
};

const getClientIp = () => {
  const store = traceStorage.getStore();
  return store && store.clientIp ? store.clientIp : null;
};

const runWithTrace = (traceIdOrFn, maybeFn, extraContext = {}) => {
  if (typeof traceIdOrFn === 'object' && traceIdOrFn !== null && typeof maybeFn === 'function') {
    const context = {
      traceId: traceIdOrFn.traceId || crypto.randomUUID(),
      clientIp: traceIdOrFn.clientIp || null,
      ...traceIdOrFn,
    };
    return traceStorage.run(context, maybeFn);
  }
  const fn = typeof traceIdOrFn === 'function' ? traceIdOrFn : maybeFn;
  const traceId = typeof traceIdOrFn === 'string' ? traceIdOrFn : crypto.randomUUID();
  return traceStorage.run({ traceId, clientIp: extraContext?.clientIp || null, ...extraContext }, fn);
};

export {
  traceStorage,
  traceMiddleware,
  getTraceId,
  getClientIp,
  extractClientIp,
  stripQueryPath,
  runWithTrace,
};
export default {
  traceStorage,
  traceMiddleware,
  getTraceId,
  getClientIp,
  extractClientIp,
  stripQueryPath,
  runWithTrace,
};
