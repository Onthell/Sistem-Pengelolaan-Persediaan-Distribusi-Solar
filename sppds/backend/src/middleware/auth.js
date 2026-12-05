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
      // Jika token punya jti (sesi), pastikan sesi belum dicabut. Token lama tanpa jti tetap diterima (kompatibilitas).
      if (req.user.jti) {
        try {
          const s = await db.query('SELECT revoked_at FROM user_sessions WHERE jti = $1 AND user_id = $2 LIMIT 1', [req.user.jti, req.user.id]);
          if (!s.rows[0] || s.rows[0].revoked_at) {
            return res.status(401).json({ error: 'SESSION_REVOKED', message: 'Sesi perangkat ini sudah dikeluarkan. Silakan login ulang.' });
          }
          // update last_seen_at ringan (best effort, non-blocking)
          db.query('UPDATE user_sessions SET last_seen_at = NOW() WHERE jti = $1 AND revoked_at IS NULL', [req.user.jti]).catch(() => {});
        } catch (_) {
          // fail-open jika tabel sesi belum siap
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