const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET;
if (!SECRET) {
  throw new Error('JWT_SECRET wajib diset di lingkungan produksi.');
}

function signToken(user, jti) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, is_active: user.is_active, jti: jti || undefined },
    SECRET,
    { expiresIn: process.env.JWT_EXPIRES || '8h' }
  );
}

/** Middleware: verifies Bearer token, attaches req.user */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Silakan login terlebih dahulu.' });
  try {
    req.user = jwt.verify(token, SECRET);
    // Selalu cek status akun terbaru di DB agar akun nonaktif langsung terblokir
    const db = require('../db');
    db.query('SELECT is_active FROM users WHERE id = $1', [req.user.id]).then(async ({ rows }) => {
      if (!rows[0] || !rows[0].is_active) {
        return res.status(403).json({ error: 'ACCOUNT_DISABLED', message: 'Akun Anda dinonaktifkan. Hubungi admin.' });
      }
      // Validasi sesi berbasis jti.
      if (req.user.jti) {
        try {
          const s = await db.query('SELECT revoked_at, last_seen_at, created_at FROM user_sessions WHERE jti = $1 AND user_id = $2 LIMIT 1', [req.user.jti, req.user.id]);
          const sess = s.rows[0];
          if (!sess || sess.revoked_at) {
            return res.status(401).json({ error: 'SESSION_REVOKED', message: 'Sesi perangkat ini sudah dikeluarkan. Silakan login ulang.' });
          }

          // Idle timeout sesi (menit). 0/non-angka = nonaktif.
          let idleMinutes = Number(process.env.SESSION_IDLE_TIMEOUT_MINUTES || 0);
          try {
            const cfg = await db.query("SELECT value FROM settings WHERE key = 'session_idle_timeout_minutes' LIMIT 1");
            if (cfg.rows[0] && cfg.rows[0].value !== undefined && cfg.rows[0].value !== null && String(cfg.rows[0].value).trim() !== '') {
              idleMinutes = Number(cfg.rows[0].value);
            }
          } catch (_) { /* pakai env/default */ }

          if (Number.isFinite(idleMinutes) && idleMinutes > 0) {
            const last = new Date(sess.last_seen_at || sess.created_at || 0).getTime();
            if (last && (Date.now() - last) > idleMinutes * 60 * 1000) {
              await db.query("UPDATE user_sessions SET revoked_at = NOW(), revoked_reason = 'idle_timeout' WHERE jti = $1 AND revoked_at IS NULL", [req.user.jti]).catch(() => {});
              return res.status(401).json({ error: 'SESSION_EXPIRED', message: 'Sesi berakhir karena tidak aktif. Silakan login ulang.' });
            }
          }

          // update last_seen_at ringan (best effort, non-blocking)
          db.query('UPDATE user_sessions SET last_seen_at = NOW() WHERE jti = $1 AND revoked_at IS NULL', [req.user.jti]).catch(() => {});
        } catch (err) {
          // Fail-closed untuk token bersesi (jti) agar revoke tidak bisa dilewati saat error cek sesi.
          console.error('[auth] session check failed:', err.message);
          return res.status(401).json({ error: 'SESSION_CHECK_FAILED', message: 'Sesi tidak dapat diverifikasi. Silakan login ulang.' });
        }
      } else {
        // Token lama tanpa jti: diterima hanya selama masa transisi (default: true).
        const allowLegacy = String(process.env.ALLOW_LEGACY_JWT_WITHOUT_JTI ?? 'true').toLowerCase() !== 'false';
        if (!allowLegacy) {
          return res.status(401).json({ error: 'SESSION_REQUIRED', message: 'Sesi lama tidak berlaku. Silakan login ulang.' });
        }
      }
      next();
    }).catch(next);
  } catch (e) {
    return res.status(401).json({ error: 'INVALID_TOKEN', message: 'Sesi berakhir, silakan login ulang.' });
  }
}

/** Middleware factory: only allows listed roles */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Silakan login terlebih dahulu.' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Anda tidak memiliki akses ke fitur ini.' });
    }
    return next();
  };
}

module.exports = { signToken, requireAuth, requireRole };