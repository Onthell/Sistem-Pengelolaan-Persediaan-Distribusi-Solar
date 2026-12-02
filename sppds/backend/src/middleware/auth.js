const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET;
if (!SECRET) {
  throw new Error('JWT_SECRET wajib diset di lingkungan produksi.');
}

function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, is_active: user.is_active },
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
    db.query('SELECT is_active FROM users WHERE id = $1', [req.user.id]).then(({ rows }) => {
      if (!rows[0] || !rows[0].is_active) {
        return res.status(403).json({ error: 'ACCOUNT_DISABLED', message: 'Akun Anda dinonaktifkan. Hubungi admin.' });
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