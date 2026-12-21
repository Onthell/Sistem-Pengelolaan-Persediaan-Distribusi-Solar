const db = require('../db');

const ACTION_COLUMN = {
  view: 'can_view',
  add: 'can_add',
  edit: 'can_edit',
  delete: 'can_delete',
  print: 'can_print',
};

/**
 * Middleware: tolak bila role user tidak diizinkan melakukan `action` pada salah satu `keys`.
 * Bila belum ada baris konfigurasi (default) → izinkan (backward compatible).
 * @param {string|string[]} keys menu key (boleh beberapa, sesuai peran yang memakai route yang sama)
 * @param {string} action view|add|edit|delete|print
 */
function requireMenu(keys, action = 'view') {
  const list = Array.isArray(keys) ? keys : [keys];
  const col = ACTION_COLUMN[action] || 'can_view';
  return async (req, res, next) => {
    try {
      if (!req.user) return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Silakan login terlebih dahulu.' });
      const { rows } = await db.query(
        `SELECT menu_key, ${col} AS allowed FROM role_permissions
          WHERE role = $1 AND menu_key = ANY($2::text[])`,
        [req.user.role, list]
      );
      // Untuk aksi baca (view): izinkan bila salah satu menu dalam list diizinkan
      // (mis. admin menonaktifkan menu 'spj' tetapi tetap mengizinkan 'jadwal').
      // Untuk aksi tulis/ubah/hapus/cetak: tolak jika key utama (pertama) secara
      // eksplisit dimatikan agar tidak bypass lewat key sekunder.
      const primary = rows.find((r) => r.menu_key === list[0]);
      const deniedByPrimary = action !== 'view' && primary ? primary.allowed !== true : false;
      const denied = rows.length > 0 && (!rows.some((r) => r.allowed === true) || deniedByPrimary);
      if (denied) {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'Akses menu ini dibatasi oleh administrator.' });
      }
      return next();
    } catch (e) { return next(e); }
  };
}

/** Gate berdasarkan HTTP method → aksi (GET=view, POST=add, DELETE=delete, lainnya=edit). */
function menuGate(keys) {
  return (req, res, next) => {
    const action = req.method === 'GET' ? 'view'
      : req.method === 'POST' ? 'add'
        : req.method === 'DELETE' ? 'delete' : 'edit';
    return requireMenu(keys, action)(req, res, next);
  };
}

module.exports = { requireMenu, menuGate };
