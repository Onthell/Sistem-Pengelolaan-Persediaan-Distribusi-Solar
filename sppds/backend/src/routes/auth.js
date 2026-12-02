const { Router } = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');
const { getSettings } = require('../helpers');
const { logAudit } = require('../audit');

const router = Router();

/** POST /api/auth/login */
router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Username dan password wajib diisi.' });
    }
    const { rows } = await db.query(
      `SELECT u.id, u.username, u.password_hash, u.nama, u.role, u.telepon, u.is_active,
              s.id AS supir_id
         FROM users u
         LEFT JOIN supir s ON s.user_id = u.id
        WHERE u.username = $1`, [username]
    );
    const user = rows[0];
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      await logAudit({ tipe: 'login', aksi: 'login', target: username, detail: { alasan: 'Kredensial salah' }, req, user: { username }, sukses: false });
      return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Username atau password salah.' });
    }
    if (!user.is_active) {
      await logAudit({ tipe: 'login', aksi: 'login', target: username, detail: { alasan: 'Akun nonaktif' }, req, user: { id: user.id, username, nama: user.nama }, sukses: false });
      return res.status(403).json({ error: 'ACCOUNT_DISABLED', message: 'Akun Anda dinonaktifkan. Hubungi admin.' });
    }
    const token = signToken(user);
    const { password_hash, ...safe } = user;
    await logAudit({ tipe: 'login', aksi: 'login', target: username, detail: { role: user.role }, req, user: { id: user.id, username, nama: user.nama }, sukses: true });
    res.json({ token, user: safe });
  } catch (e) { next(e); }
});

/** GET /api/auth/me */
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT u.id, u.username, u.nama, u.role, u.telepon, u.is_active, u.created_at,
              s.id AS supir_id
         FROM users u LEFT JOIN supir s ON s.user_id = u.id
        WHERE u.id = $1`, [req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'User tidak ditemukan.' });
    res.json({ user: rows[0] });
  } catch (e) { next(e); }
});

/** PUT /api/auth/profile — update nama & telepon sendiri */
router.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const { nama, telepon } = req.body || {};
    if (nama !== undefined && String(nama).trim().length === 0) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Nama tidak boleh kosong.' });
    }
    const { rows } = await db.query(
      `UPDATE users SET nama = COALESCE($2, nama), telepon = COALESCE($3, telepon), updated_at = NOW()
        WHERE id = $1
        RETURNING id, username, nama, role, telepon, is_active`, [req.user.id, nama, telepon]
    );
    await logAudit({ tipe: 'master', aksi: 'ubah', target: `Profil akun ${req.user.username}`, detail: { nama, telepon }, req });
    res.json({ user: rows[0], message: 'Profil diperbarui.' });
  } catch (e) { next(e); }
});

/** PUT /api/auth/password — ganti password sendiri */
router.put('/password', requireAuth, async (req, res, next) => {
  try {
    const { password_lama, password_baru } = req.body || {};
    const min = Number((await getSettings()).panjang_password_min) || 6;
    if (!password_lama || !password_baru || password_baru.length < min) {
      return res.status(400).json({ error: 'VALIDATION', message: `Password lama wajib diisi & password baru minimal ${min} karakter.` });
    }
    const { rows } = await db.query('SELECT id, password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'User tidak ditemukan.' });
    if (!bcrypt.compareSync(password_lama, rows[0].password_hash)) {
      return res.status(400).json({ error: 'WRONG_PASSWORD', message: 'Password lama salah.' });
    }
    const hash = bcrypt.hashSync(password_baru, 10);
    await db.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [hash, req.user.id]);
    await logAudit({ tipe: 'master', aksi: 'ubah', target: `Password akun ${req.user.username}`, req });
    res.json({ message: 'Password berhasil diubah.' });
  } catch (e) { next(e); }
});

module.exports = router;