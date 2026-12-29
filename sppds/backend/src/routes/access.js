const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { logAudit } = require('../audit');

const router = Router();
router.use(requireAuth);

const ACTIONS = ['can_view', 'can_add', 'can_edit', 'can_delete', 'can_print'];

/** GET /api/access — seluruh matriks hak akses (super_admin). */
router.get('/', requireRole('super_admin'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM role_permissions ORDER BY role, menu_key');
    res.json({ data: rows });
  } catch (e) { next(e); }
});

/** GET /api/access/my — hak akses role user login (untuk filter menu & tombol). */
router.get('/my', async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM role_permissions WHERE role = $1', [req.user.role]);
    res.json({ role: req.user.role, data: rows });
  } catch (e) { next(e); }
});

/** PUT /api/access — super_admin menyimpan matriks hak akses untuk satu role (upsert). */
router.put('/', requireRole('super_admin'), async (req, res, next) => {
  try {
    const { role, items } = req.body || {};
    // super_admin sengaja TIDAK dapat diatur di sini: haknya penuh dan tetap,
    // agar tidak ada jalur yang bisa mengunci super_admin dari sistem.
    const validRoles = ['admin', 'pimpinan', 'kapten', 'jetty', 'supir', 'kernet'];
    if (!validRoles.includes(role) || !Array.isArray(items)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'role dan items (array) wajib diisi.' });
    }
    for (const it of items) {
      if (!it || !it.menu_key) continue;
      const vals = ACTIONS.map((a) => it[a] !== false);
      await db.query(
        `INSERT INTO role_permissions (role, menu_key, can_view, can_add, can_edit, can_delete, can_print, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7, NOW())
         ON CONFLICT (role, menu_key) DO UPDATE SET
           can_view = EXCLUDED.can_view, can_add = EXCLUDED.can_add, can_edit = EXCLUDED.can_edit,
           can_delete = EXCLUDED.can_delete, can_print = EXCLUDED.can_print, updated_at = NOW()`,
        [role, String(it.menu_key).slice(0, 60), ...vals]
      );
    }
    // Perubahan hak akses WAJIB tercatat: tanpa ini, siapa pun yang memegang
    // matriks dapat memberi/mencabut izin tanpa meninggalkan jejak.
    await logAudit({
      tipe: 'akses',
      aksi: 'ubah',
      target: `Hak akses ${role}`,
      detail: { role, items },
      req,
    });
    const { rows } = await db.query('SELECT * FROM role_permissions WHERE role = $1 ORDER BY menu_key', [role]);
    res.json({ role, data: rows });
  } catch (e) { next(e); }
});

module.exports = router;
