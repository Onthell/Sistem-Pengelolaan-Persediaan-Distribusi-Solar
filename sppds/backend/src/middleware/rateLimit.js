/**
 * Simple in-memory rate limiter (single-process).
 * Not for distributed deployments, but suitable for this app.
 */
function createRateLimiter({ windowMs, max, keyFn, message, onLimit, skipSuccessful = false }) {
  const hits = new Map(); // key -> { count, resetAt }

  // periodic cleanup
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) {
      if (v.resetAt <= now) hits.delete(k);
    }
  }, Math.max(windowMs, 60_000));
  if (timer.unref) timer.unref();

  return function rateLimit(req, res, next) {
    try {
      const key = keyFn(req);
      if (!key) return next();
      const now = Date.now();
      let entry = hits.get(key);

      if (!entry || entry.resetAt <= now) {
        entry = { count: 0, resetAt: now + windowMs };
        hits.set(key, entry);
      }

      if (entry.count >= max) {
        const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
        res.set('Retry-After', String(retryAfterSec));
        if (typeof onLimit === 'function') {
          try { onLimit(req, { key, retryAfterSec }); } catch (_) { /* ignore */ }
        }
        return res.status(429).json({
          error: 'RATE_LIMITED',
          message: message || `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(retryAfterSec / 60)} menit.`,
          retry_after_seconds: retryAfterSec,
        });
      }

      if (skipSuccessful) {
        res.on('finish', () => {
          if (res.statusCode >= 400) entry.count += 1;
        });
      } else {
        entry.count += 1;
      }

      return next();
    } catch (e) {
      // fail-open: do not block login if limiter errors
      return next();
    }
  };
}

function getClientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  const ip = Array.isArray(xf) ? xf[0] : String(xf || '').split(',')[0].trim();
  return ip || req.ip || req.socket?.remoteAddress || 'unknown';
}

module.exports = { createRateLimiter, getClientIp };
