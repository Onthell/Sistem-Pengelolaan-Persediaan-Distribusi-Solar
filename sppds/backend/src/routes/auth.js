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
      `SELECT u.id, u.username, u.password_hash, u.nama, u.role, u.telepon, u.is_active, u.avatar_url, u.last_login_at, u.created_at,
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
    await db.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);
    user.last_login_at = new Date().toISOString();
    const jti = crypto.randomUUID();
    try {
      await db.query(
        `INSERT INTO user_sessions (user_id, jti, ip_address, user_agent, last_seen_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [user.id, jti, req.ip || req.headers['x-forwarded-for'] || null, req.headers['user-agent'] || null]
      );
    } catch (_) { /* fail-open */ }
    const token = signToken(user, jti);
    const { password_hash, ...safe } = user;
    await logAudit({ tipe: 'login', aksi: 'login', target: username, detail: { role: user.role }, req, user: { id: user.id, username, nama: user.nama }, sukses: true });
    res.json({ token, user: safe, session_jti: jti });
  } catch (e) { next(e); }
});

/** GET /api/auth/me */
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT u.id, u.username, u.nama, u.role, u.telepon, u.is_active, u.created_at, u.avatar_url, u.last_login_at,
              s.id AS supir_id
         FROM users u LEFT JOIN supir s ON s.user_id = u.id
        WHERE u.id = $1`, [req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'User tidak ditemukan.' });
    res.json({ user: rows[0] });
  } catch (e) { next(e); }
});

/** PUT /api/auth/profile � update nama, telepon, avatar sendiri */
router.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const { nama, telepon, avatar_url } = req.body || {};
    if (nama !== undefined && String(nama).trim().length === 0) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Nama tidak boleh kosong.' });
    }
    const { rows } = await db.query(
      `UPDATE users SET nama = COALESCE($2, nama), telepon = COALESCE($3, telepon), avatar_url = COALESCE($4, avatar_url), updated_at = NOW()
        WHERE id = $1
        RETURNING id, username, nama, role, telepon, is_active, created_at, avatar_url, last_login_at`,
      [req.user.id, nama, telepon, avatar_url ?? null]
    );
    await logAudit({ tipe: 'master', aksi: 'ubah', target: `Profil akun ${req.user.username}`, detail: { nama, telepon, avatar: !!avatar_url }, req });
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

const NOTIF_PREF_ALL = [
  { key: 'tugas_pengambilan', label: 'Tugas pengambilan' },
  { key: 'penerimaan', label: 'Penerimaan / validasi' },
  { key: 'loading_baru', label: 'Loading baru' },
  { key: 'loading_terlambat', label: 'Loading terlambat' },
  { key: 'pengiriman_terlambat', label: 'Pengiriman terlambat' },
  { key: 'spj_terlambat', label: 'SPJ terlambat' },
  { key: 'stok_min', label: 'Stok minimum' },
  { key: 'tugas_menunggu', label: 'Tugas menunggu' },
  { key: 'selisih_volume', label: 'Selisih volume' },
];

function notifKeysForRole(role) {
  const map = {
    super_admin: ['tugas_pengambilan','penerimaan','loading_baru','loading_terlambat','pengiriman_terlambat','spj_terlambat','stok_min','tugas_menunggu','selisih_volume'],
    admin:       ['tugas_pengambilan','penerimaan','loading_baru','loading_terlambat','pengiriman_terlambat','spj_terlambat','stok_min','tugas_menunggu','selisih_volume'],
    pimpinan:    ['loading_terlambat','pengiriman_terlambat','spj_terlambat','stok_min','tugas_menunggu','selisih_volume'],
    kapten:      ['tugas_pengambilan','penerimaan'],
    jetty:       ['tugas_pengambilan','loading_baru','penerimaan'],
    supir:       ['tugas_pengambilan','selisih_volume','pengiriman_terlambat'],
  };
  const allowed = new Set(map[role] || map.admin);
  return NOTIF_PREF_ALL.filter((k) => allowed.has(k.key));
}

/** GET /api/auth/notification-prefs � preferensi notifikasi pribadi */
router.get('/notification-prefs', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      'SELECT notif_key, enabled FROM user_notification_prefs WHERE user_id = $1',
      [req.user.id]
    );
    const map = Object.fromEntries(rows.map((r) => [r.notif_key, r.enabled !== false]));
    const keys = notifKeysForRole(req.user.role);
    const data = keys.map((k) => ({ ...k, enabled: map[k.key] !== false }));
    res.json({ data });
  } catch (e) { next(e); }
});

/** PUT /api/auth/notification-prefs � simpan preferensi notifikasi pribadi */
router.put('/notification-prefs', requireAuth, async (req, res, next) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const allowed = new Set(notifKeysForRole(req.user.role).map((k) => k.key));
    for (const it of items) {
      if (!it || !allowed.has(it.key)) continue;
      await db.query(
        `INSERT INTO user_notification_prefs (user_id, notif_key, enabled, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (user_id, notif_key) DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = NOW()`,
        [req.user.id, it.key, it.enabled !== false]
      );
    }
    res.json({ message: 'Preferensi notifikasi disimpan.' });
  } catch (e) { next(e); }
});

/** GET /api/auth/login-history � riwayat login akun sendiri */
router.get('/login-history', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, waktu AS created_at, ip AS ip_address, NULL::text AS user_agent, sukses, detail
         FROM audit_log
        WHERE tipe = 'login' AND user_id = $1
        ORDER BY waktu DESC
        LIMIT 10`,
      [req.user.id]
    );
    res.json({ data: rows });
  } catch (e) { next(e); }
});

/** GET /api/auth/sessions � daftar sesi/perangkat aktif akun sendiri */
router.get('/sessions', requireAuth, async (req, res, next) => {
  try {
    const currentJti = req.user.jti || null;
    const { rows } = await db.query(
      `SELECT id, jti, ip_address, user_agent, created_at, last_seen_at, revoked_at
         FROM user_sessions
        WHERE user_id = $1
        ORDER BY (revoked_at IS NULL) DESC, last_seen_at DESC NULLS LAST, created_at DESC
        LIMIT 20`,
      [req.user.id]
    );
    const data = rows.map((r) => ({
      ...r,
      is_current: !!(currentJti && r.jti === currentJti),
      is_active: !r.revoked_at,
    }));
    res.json({ data, current_jti: currentJti, legacy_session: !currentJti });
  } catch (e) { next(e); }
});

/** POST /api/auth/sessions/logout-others � keluarkan perangkat lain */
router.post('/sessions/logout-others', requireAuth, async (req, res, next) => {
  try {
    const currentJti = req.user.jti || null;
    let result;
    if (currentJti) {
      result = await db.query(
        `UPDATE user_sessions SET revoked_at = NOW(), revoked_reason = 'logout_others'
          WHERE user_id = $1 AND revoked_at IS NULL AND jti <> $2`,
        [req.user.id, currentJti]
      );
    } else {
      // Token lama tanpa jti: cabut semua sesi tercatat (sesi lama ini sendiri tidak tercatat)
      result = await db.query(
        `UPDATE user_sessions SET revoked_at = NOW(), revoked_reason = 'logout_others'
          WHERE user_id = $1 AND revoked_at IS NULL`,
        [req.user.id]
      );
    }
    await logAudit({ tipe: 'login', aksi: 'logout_others', target: req.user.username, detail: { revoked: result.rowCount || 0 }, req });
    res.json({ message: 'Perangkat lain berhasil dikeluarkan.', revoked: result.rowCount || 0 });
  } catch (e) { next(e); }
});

/** DELETE /api/auth/sessions/:id � cabut satu sesi */
router.delete('/sessions/:id', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `UPDATE user_sessions SET revoked_at = NOW(), revoked_reason = 'revoked_by_user'
        WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
        RETURNING id`,
      [req.params.id, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Sesi tidak ditemukan / sudah dicabut.' });
    res.json({ message: 'Sesi perangkat dicabut.' });
  } catch (e) { next(e); }
});

module.exports = router;