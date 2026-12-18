import logger from '../utils/logger.js';
import { extractClientIp, getClientIp, stripQueryPath } from '../utils/traceContext.js';

/**
 * Structured JSON HTTP Access Logger cho môi trường production/staging.
 * Tự động đính kèm traceId (qua logger), cắt bỏ query string để không lộ token/query nhạy cảm.
 */
export const httpAccessLoggerMiddleware = (req, res, next) => {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const path = stripQueryPath(req.originalUrl || req.url);
    const ip = getClientIp() || extractClientIp(req);
    const userId = req.user?.id ?? req.user?.user_id ?? null;
    const userRole = req.user?.role ?? req.user?.role_code ?? null;

    logger.info('HTTP request completed', {
      method: req.method,
      path,
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      ip,
      userId,
      userRole,
    });
  });

  next();
};

export default httpAccessLoggerMiddleware;

