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

const SELF_REQUEST_ROLES = new Set(['admin', 'pimpinan', 'kapten', 'jetty', 'supir']);
const ROLE_LABEL = {
  super_admin: 'Super Admin',
  admin: 'Admin Kantor',
  pimpinan: 'Pimpinan / Manajer',
  kapten: 'Kapten Kapal',
  jetty: 'Petugas Jetty',
  supir: 'Supir Truk',
};

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

/** POST /api/auth/account-requests — self-request akun (publik, tanpa login) */
router.post('/account-requests', async (req, res, next) => {
  try {
    const nama = String(req.body?.nama || '').trim();
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const role = String(req.body?.role || '').trim();
    const telepon = String(req.body?.telepon || '').trim() || null;
    const email = String(req.body?.email || '').trim().toLowerCase();
    const catatan = String(req.body?.catatan || '').trim() || null;

    if (!nama || !username || !password || !role || !email) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Nama, username, password, role, dan email wajib diisi.' });
    }
    if (username.length < 3 || username.length > 50 || !/^[a-zA-Z0-9._-]+$/.test(username)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Username harus 3-50 karakter (huruf/angka/titik/underscore/strip).' });
    }
    if (!SELF_REQUEST_ROLES.has(role)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Role yang diminta tidak valid.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Format email tidak valid.' });
    }
    const min = Number((await getSettings()).panjang_password_min) || 6;
    if (password.length < min) {
      return res.status(400).json({ error: 'VALIDATION', message: `Password minimal ${min} karakter.` });
    }

    const existingUser = await db.query('SELECT 1 FROM users WHERE username = $1', [username]);
    if (existingUser.rowCount > 0) {
      return res.status(409).json({ error: 'USERNAME_TAKEN', message: 'Username sudah digunakan. Silakan pilih username lain.' });
    }
    const existingEmailUser = await db.query('SELECT 1 FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1', [email]);
    if (existingEmailUser.rowCount > 0) {
      return res.status(409).json({ error: 'EMAIL_TAKEN', message: 'Email ini sudah terdaftar pada akun lain. Gunakan email lain atau hubungi admin.' });
    }
    const existingPending = await db.query(
      `SELECT 1 FROM account_requests WHERE username_requested = $1 AND status = 'pending'`,
      [username]
    );
    if (existingPending.rowCount > 0) {
      return res.status(409).json({ error: 'REQUEST_EXISTS', message: 'Sudah ada permintaan akun pending untuk username ini. Tunggu peninjauan admin.' });
    }
    const existingPendingEmail = await db.query(
      `SELECT 1 FROM account_requests WHERE LOWER(email) = LOWER($1) AND status = 'pending' LIMIT 1`,
      [email]
    );
    if (existingPendingEmail.rowCount > 0) {
      return res.status(409).json({ error: 'EMAIL_REQUEST_EXISTS', message: 'Sudah ada permintaan akun pending dengan email ini. Tunggu peninjauan admin.' });
    }

    const password_hash = bcrypt.hashSync(password, 10);
    const { rows } = await db.query(
      `INSERT INTO account_requests (nama, username_requested, password_hash, role_requested, telepon, email, catatan)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, nama, username_requested, role_requested, telepon, email, status, created_at`,
      [nama, username, password_hash, role, telepon, email, catatan]
    );
    const reqRow = rows[0];

    await logAudit({
      tipe: 'master',
      aksi: 'tambah',
      target: `Permintaan akun ${username}`,
      detail: { nama, username, role, email, telepon },
      req,
      user: { username, nama },
      sukses: true,
    });

    // Notifikasi ke super_admin (best-effort)
    try {
      const { notifyRoles } = require('../services/notifications');
      await notifyRoles(db, ['super_admin'], {
        type: 'account_request',
        severity: 'info',
        judul: 'Permintaan akun baru',
        pesan: `${nama} (@${username}) mengajukan akun ${ROLE_LABEL[role] || role}.`,
        link: '/superadmin/permintaan-akun',
        refType: 'account_request',
        refId: reqRow.id,
        dedupeKey: `account_request:${reqRow.id}:submitted`,
        meta: { username, role, email },
      });
    } catch (notifErr) {
      console.error('[account-request] Gagal membuat notifikasi:', notifErr.message);
    }

    res.status(201).json({
      message: 'Permintaan akun berhasil dikirim. Tunggu peninjauan Super Admin. Notifikasi persetujuan/penolakan akan dikirim ke email Anda.',
      request: { id: reqRow.id, username: reqRow.username_requested, status: reqRow.status },
    });
  } catch (e) {
    if (e && e.code === '23505') {
      return res.status(409).json({ error: 'REQUEST_EXISTS', message: 'Permintaan akun untuk username ini sudah ada.' });
    }
    next(e);
  }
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


/** POST /api/auth/deactivate-account ? nonaktifkan akun sendiri */
router.post('/deactivate-account', requireAuth, async (req, res, next) => {
  try {
    const password = String(req.body?.password || '');
    if (!password) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Password wajib diisi untuk konfirmasi.' });
    }

    const { rows } = await db.query(
      'SELECT id, username, nama, role, is_active, password_hash FROM users WHERE id = $1',
      [req.user.id]
    );
    const user = rows[0];
    if (!user) return res.status(404).json({ error: 'NOT_FOUND', message: 'User tidak ditemukan.' });
    if (!user.is_active) return res.status(400).json({ error: 'ALREADY_INACTIVE', message: 'Akun sudah nonaktif.' });

    if (!bcrypt.compareSync(password, user.password_hash)) {
      return res.status(400).json({ error: 'WRONG_PASSWORD', message: 'Password salah.' });
    }

    if (user.role === 'super_admin') {
      const activeAdmins = await db.query(
        `SELECT COUNT(*)::int AS total FROM users WHERE role = 'super_admin' AND is_active = TRUE`
      );
      if ((activeAdmins.rows[0]?.total || 0) <= 1) {
        return res.status(400).json({
          error: 'LAST_SUPER_ADMIN',
          message: 'Tidak bisa menonaktifkan akun sendiri karena Anda adalah super admin aktif terakhir.',
        });
      }
    }

    await db.query('UPDATE users SET is_active = FALSE, updated_at = NOW() WHERE id = $1', [user.id]);

    try {
      await db.query(
        `UPDATE user_sessions SET revoked_at = NOW(), revoked_reason = 'self_deactivate'
          WHERE user_id = $1 AND revoked_at IS NULL`,
        [user.id]
      );
    } catch (_) { /* fail-open */ }

    await logAudit({
      tipe: 'master',
      aksi: 'ubah',
      target: `Akun ${user.username} (dinonaktifkan sendiri)`,
      detail: { user_id: user.id, username: user.username, role: user.role },
      req,
      refType: 'user',
      refId: user.id,
      statusFrom: 'active',
      statusTo: 'inactive',
    });

    res.json({ message: 'Akun Anda berhasil dinonaktifkan.' });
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
  { key: 'account_request', label: 'Permintaan akun baru' },
];

function notifKeysForRole(role) {
  const map = {
    super_admin: ['tugas_pengambilan','penerimaan','loading_baru','loading_terlambat','pengiriman_terlambat','spj_terlambat','stok_min','tugas_menunggu','selisih_volume','account_request'],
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