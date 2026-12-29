const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { menuGate } = require('../middleware/permission');
const { logAudit } = require('../audit');
const { sendMail, buildAccountRequestEmail } = require('../services/mailer');

const router = Router();
router.use(requireAuth, requireRole('super_admin'));
router.use(menuGate('account-requests'));

const ALLOWED_ROLES = new Set(['admin', 'pimpinan', 'kapten', 'jetty', 'supir', 'kernet']);
const ROLE_LABEL = {
  super_admin: 'Super Admin',
  admin: 'Admin Kantor',
  pimpinan: 'Pimpinan / Manajer',
  kapten: 'Kapten Kapal',
  jetty: 'Petugas Jetty',
  supir: 'Supir Truk',
  kernet: 'Kernet',
};

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function cleanUsername(v) {
  return String(v || '').trim();
}

/** GET /api/account-requests */
router.get('/', async (req, res, next) => {
  try {
    const { status, search } = req.query || {};
    const where = [];
    const params = [];
    if (status) {
      params.push(String(status));
      where.push(`ar.status = $${params.length}`);
    }
    if (search) {
      params.push(`%${String(search).trim()}%`);
      where.push(`(ar.nama ILIKE $${params.length} OR ar.username_requested ILIKE $${params.length} OR ar.email ILIKE $${params.length})`);
    }
    const sql = `
      SELECT ar.id, ar.nama, ar.username_requested, ar.role_requested, ar.telepon, ar.email,
             ar.catatan, ar.status, ar.catatan_admin, ar.reviewed_by, ar.reviewed_at,
             ar.approved_user_id, ar.created_at, ar.updated_at,
             rv.nama AS reviewed_by_nama
        FROM account_requests ar
        LEFT JOIN users rv ON rv.id = ar.reviewed_by
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY CASE ar.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, ar.created_at DESC`;
    const { rows } = await db.query(sql, params);
    res.json({ data: rows });
  } catch (e) { next(e); }
});

/** GET /api/account-requests/:id */
router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT ar.id, ar.nama, ar.username_requested, ar.role_requested, ar.telepon, ar.email,
              ar.catatan, ar.status, ar.catatan_admin, ar.reviewed_by, ar.reviewed_at,
              ar.approved_user_id, ar.created_at, ar.updated_at,
              rv.nama AS reviewed_by_nama
         FROM account_requests ar
         LEFT JOIN users rv ON rv.id = ar.reviewed_by
        WHERE ar.id = $1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Permintaan akun tidak ditemukan.' });
    res.json({ data: rows[0] });
  } catch (e) { next(e); }
});

/** PUT /api/account-requests/:id/approve */
router.put('/:id/approve', async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query('SELECT * FROM account_requests WHERE id = $1 FOR UPDATE', [req.params.id]);
    const reqRow = rows[0];
    if (!reqRow) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Permintaan akun tidak ditemukan.' });
    }
    if (reqRow.status !== 'pending') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INVALID_STATE', message: `Permintaan ini sudah ${reqRow.status}.` });
    }

    const nama = String(req.body?.nama ?? reqRow.nama).trim();
    const username = cleanUsername(req.body?.username ?? reqRow.username_requested);
    const role = String(req.body?.role ?? reqRow.role_requested).trim();
    const telepon = String(req.body?.telepon ?? reqRow.telepon ?? '').trim() || null;
    const email = String(req.body?.email ?? reqRow.email ?? '').trim().toLowerCase();
    const catatan_admin = String(req.body?.catatan_admin ?? '').trim() || null;

    if (!nama || !username || !role || !email) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Nama, username, role, dan email wajib diisi.' });
    }
    if (username.length < 3 || username.length > 50 || !/^[a-zA-Z0-9._-]+$/.test(username)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Username harus 3-50 karakter (huruf/angka/titik/underscore/strip).' });
    }
    if (!ALLOWED_ROLES.has(role)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Role tidak valid.' });
    }
    if (!isValidEmail(email)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Format email tidak valid.' });
    }

    const exists = await client.query('SELECT 1 FROM users WHERE username = $1', [username]);
    if (exists.rowCount > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'USERNAME_TAKEN', message: 'Username sudah digunakan. Ubah username sebelum menyetujui.' });
    }

    const emailExists = await client.query(
      'SELECT 1 FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2 LIMIT 1',
      [email, reqRow.approved_user_id || '00000000-0000-0000-0000-000000000000']
    );
    if (emailExists.rowCount > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'EMAIL_TAKEN', message: 'Email sudah terdaftar pada akun lain. Gunakan email lain sebelum menyetujui.' });
    }

    const userInsert = await client.query(
      `INSERT INTO users (username, password_hash, nama, role, telepon, email, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,TRUE)
       RETURNING id, username, nama, role, telepon, email, is_active, created_at`,
      [username, reqRow.password_hash, nama, role, telepon, email]
    );
    const newUser = userInsert.rows[0];

    let supirLinked = null;
    if (role === 'supir') {
      const existing = await client.query(
        `SELECT id, user_id FROM supir
          WHERE user_id IS NULL AND LOWER(nama) = LOWER($1) AND is_active = true
          ORDER BY created_at ASC
          LIMIT 1`,
        [nama]
      );
      if (existing.rows[0]) {
        const updSupir = await client.query(
          `UPDATE supir
              SET user_id = $1, nama = $2, telepon = COALESCE($3, telepon), is_active = true
            WHERE id = $4
            RETURNING id, nama, user_id`,
          [newUser.id, nama, telepon, existing.rows[0].id]
        );
        supirLinked = { action: 'linked', ...(updSupir.rows[0] || {}) };
      } else {
        const insSupir = await client.query(
          `INSERT INTO supir (user_id, nama, telepon, is_active)
           VALUES ($1, $2, $3, true)
           RETURNING id, nama, user_id`,
          [newUser.id, nama, telepon]
        );
        supirLinked = { action: 'created', ...(insSupir.rows[0] || {}) };
      }
    }

    let kernetLinked = null;
    if (role === 'kernet') {
      const existingKernet = await client.query(
        `SELECT id, user_id FROM kernet
          WHERE user_id IS NULL AND LOWER(nama) = LOWER($1) AND is_active = true
          ORDER BY created_at ASC
          LIMIT 1`,
        [nama]
      );
      if (existingKernet.rows[0]) {
        const updKernet = await client.query(
          `UPDATE kernet
              SET user_id = $1, nama = $2, telepon = COALESCE($3, telepon), is_active = true, updated_at = NOW()
            WHERE id = $4
            RETURNING id, nama, user_id`,
          [newUser.id, nama, telepon, existingKernet.rows[0].id]
        );
        kernetLinked = { action: 'linked', ...(updKernet.rows[0] || {}) };
      } else {
        const insKernet = await client.query(
          `INSERT INTO kernet (user_id, nama, telepon, is_active)
           VALUES ($1, $2, $3, true)
           RETURNING id, nama, user_id`,
          [newUser.id, nama, telepon]
        );
        kernetLinked = { action: 'created', ...(insKernet.rows[0] || {}) };
      }
    }

    const updated = await client.query(
      `UPDATE account_requests
          SET status = 'approved', catatan_admin = $2, reviewed_by = $3, reviewed_at = NOW(),
              approved_user_id = $4, nama = $5, username_requested = $6, role_requested = $7,
              telepon = $8, email = $9, updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [reqRow.id, catatan_admin, req.user.id, newUser.id, nama, username, role, telepon, email]
    );

    await client.query('COMMIT');

    await logAudit({
      tipe: 'master',
      aksi: 'ubah',
      target: `Permintaan akun ${username} (disetujui)`,
      detail: { request_id: reqRow.id, username, nama, role, email, approved_user_id: newUser.id, supir: supirLinked, kernet: kernetLinked },
      req,
      refType: 'account_request',
      refId: reqRow.id,
      statusFrom: 'pending',
      statusTo: 'approved',
    });

    const mail = buildAccountRequestEmail({
      nama,
      username,
      roleLabel: ROLE_LABEL[role] || role,
      status: 'approved',
      catatanAdmin: catatan_admin,
    });
    const mailResult = await sendMail({ to: email, subject: mail.subject, text: mail.text, html: mail.html });

    res.json({
      message: role === 'supir'
        ? 'Permintaan akun disetujui, akun supir dibuat, dan data supir terintegrasi.'
        : role === 'kernet'
          ? 'Permintaan akun disetujui, akun kernet dibuat, dan data kernet terintegrasi.'
          : 'Permintaan akun disetujui dan akun berhasil dibuat.',
      data: updated.rows[0],
      user: newUser,
      supir: supirLinked,
      kernet: kernetLinked,
      emailSent: mailResult.sent,
      emailWarning: mailResult.sent ? null : (mailResult.error || 'Email notifikasi tidak terkirim.'),
    });
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    if (e && e.code === '23505') {
      return res.status(409).json({ error: 'DUPLICATE', message: 'Username sudah digunakan.' });
    }
    next(e);
  } finally {
    client.release();
  }
});

/** PUT /api/account-requests/:id/reject */
router.put('/:id/reject', async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM account_requests WHERE id = $1', [req.params.id]);
    const reqRow = rows[0];
    if (!reqRow) return res.status(404).json({ error: 'NOT_FOUND', message: 'Permintaan akun tidak ditemukan.' });
    if (reqRow.status !== 'pending') {
      return res.status(409).json({ error: 'INVALID_STATE', message: `Permintaan ini sudah ${reqRow.status}.` });
    }

    const catatan_admin = String(req.body?.catatan_admin ?? '').trim() || null;
    const updated = await db.query(
      `UPDATE account_requests
          SET status = 'rejected', catatan_admin = $2, reviewed_by = $3, reviewed_at = NOW(), updated_at = NOW()
        WHERE id = $1
        RETURNING id, nama, username_requested, role_requested, telepon, email, catatan, status, catatan_admin, reviewed_by, reviewed_at, created_at`,
      [reqRow.id, catatan_admin, req.user.id]
    );

    await logAudit({
      tipe: 'master',
      aksi: 'ubah',
      target: `Permintaan akun ${reqRow.username_requested} (ditolak)`,
      detail: { request_id: reqRow.id, username: reqRow.username_requested, email: reqRow.email, catatan_admin },
      req,
      refType: 'account_request',
      refId: reqRow.id,
      statusFrom: 'pending',
      statusTo: 'rejected',
    });

    const mail = buildAccountRequestEmail({
      nama: reqRow.nama,
      username: reqRow.username_requested,
      roleLabel: ROLE_LABEL[reqRow.role_requested] || reqRow.role_requested,
      status: 'rejected',
      catatanAdmin: catatan_admin,
    });
    const mailResult = await sendMail({ to: reqRow.email, subject: mail.subject, text: mail.text, html: mail.html });

    res.json({
      message: 'Permintaan akun ditolak.',
      data: updated.rows[0],
      emailSent: mailResult.sent,
      emailWarning: mailResult.sent ? null : (mailResult.error || 'Email notifikasi tidak terkirim.'),
    });
  } catch (e) { next(e); }
});

module.exports = router;
