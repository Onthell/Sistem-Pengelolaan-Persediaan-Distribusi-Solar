const { Router } = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { menuGate } = require('../middleware/permission');
const { listTable, insertRow, updateRow, softDelete, nextKode, getSettings, getPasswordMinLength, validatePasswordPolicy } = require('../helpers');
const { masterAudit } = require('../audit');

const router = Router();
router.use(requireAuth);

const MENU_BY_RESOURCE = {
  'jenis-solar': 'jenis-solar',
  suppliers: 'supplier',
  jetties: 'jetty-tangki',
  tangki: 'jetty-tangki',
  customers: 'customer',
  'lokasi-customer': 'customer',
  truk: 'armada',
  supir: 'armada',
  kernet: 'armada',
  users: 'users',
};
router.use((req, res, next) => {
  const seg = req.path.split('/').filter(Boolean)[0];
  const key = MENU_BY_RESOURCE[seg];
  if (!key) return next();
  return menuGate(key)(req, res, next);
});
router.use(masterAudit());

router.use((req, res, next) => {
  const isOperationalRead = req.method === 'GET';
  const isImport = req.method === 'POST' && req.path.endsWith('/import');
  const seg = (req.path.split('/').filter(Boolean)[0] || '');
  const jettyReadResources = new Set(['jenis-solar', 'tangki']);
  const adminWriteResources = new Set(['customers', 'lokasi-customer', 'suppliers', 'jenis-solar', 'tangki', 'jetties']);
  let allowed = (isOperationalRead || isImport || (adminWriteResources.has(seg) && (req.method === 'POST' || req.method === 'PUT')))
    ? ['super_admin', 'admin'] : ['super_admin'];
  if (isOperationalRead) {
    allowed = ['super_admin', 'admin', 'pimpinan'];
    if (jettyReadResources.has(seg)) allowed.push('jetty');
    if (seg === 'users') allowed = ['super_admin']; // sensitif
  }
  // Jetty boleh tambah jenis-solar dari UI Penerimaan Langsung (quick-add), tapi bukan resource master lain.
  if (seg === 'jenis-solar' && req.method === 'POST') allowed = ['super_admin', 'admin', 'jetty'];
  return requireRole(...allowed)(req, res, next);
});

const JENIS_SOLAR_COLS = ['kode', 'nama', 'keterangan', 'is_active'];
const SUPPLIER_COLS = ['kode_supplier', 'nama', 'jenis', 'alamat', 'telepon', 'email', 'npwp', 'kontak_pic', 'is_active'];
const JETTY_COLS = ['nama', 'lokasi', 'is_active'];
const TANGKI_COLS = ['jetty_id', 'kode', 'kapasitas', 'batas_minimum', 'jenis_solar_id', 'status', 'keterangan', 'is_active'];
const CUSTOMER_COLS = ['kode_pelanggan', 'nama', 'jenis_perusahaan', 'alamat', 'telepon', 'email', 'npwp', 'nib', 'kontak_pic', 'jabatan_pic', 'keterangan', 'is_active'];
const LOKASI_COLS = ['customer_id', 'nama', 'alamat', 'latitude', 'longitude', 'keterangan', 'is_active'];
const TRUK_COLS = ['kode_truk', 'nomor_polisi', 'kapasitas', 'supir_tetap_id', 'kernet_tetap_id', 'status', 'keterangan', 'is_active'];
const SUPIR_COLS = ['user_id', 'nama', 'telepon', 'nik', 'sim', 'is_active'];
const KERNET_COLS = ['nama', 'telepon', 'nik', 'is_active'];
const USER_COLS = ['username', 'password_hash', 'nama', 'role', 'telepon', 'is_active'];

// lokasi-customer GET with join
router.get('/lokasi-customer', async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT l.*, c.nama AS customer, c.kode_pelanggan
        FROM lokasi_customer l
        LEFT JOIN customers c ON c.id = l.customer_id
       WHERE COALESCE(l.is_active, true) = true
       ORDER BY l.created_at DESC`);
    res.json({ data: rows });
  } catch (e) { next(e); }
});

// jetties GET with jumlah_tangki
router.get('/jetties', async (req, res, next) => {
  try {
    const search = req.query.search ? `%${req.query.search}%` : null;
    const { rows } = await db.query(
      `SELECT j.*, COUNT(t.id) FILTER (WHERE COALESCE(t.is_active, true) = true)::int AS jumlah_tangki
         FROM jetties j
         LEFT JOIN tangki t ON t.jetty_id = j.id
        ${search ? 'WHERE (j.nama ILIKE $1 OR j.lokasi ILIKE $1)' : ''}
        GROUP BY j.id
        ORDER BY j.created_at DESC`,
      search ? [search] : []
    );
    res.json({ data: rows });
  } catch (e) { next(e); }
});

// tangki GET with join (jetty & jenis solar names)
router.get('/tangki', async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT t.*, j.nama AS jetty, js.nama AS jenis_solar
        FROM tangki t
        LEFT JOIN jetties j ON j.id = t.jetty_id
        LEFT JOIN jenis_solar js ON js.id = t.jenis_solar_id
       WHERE COALESCE(t.is_active, true) = true
       ORDER BY t.kode`);
    res.json({ data: rows });
  } catch (e) { next(e); }
});

// truk GET with join (supir/kernet tetap names)
router.get('/truk', async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT t.*, s.nama AS supir_tetap, k.nama AS kernet_tetap
        FROM truk t
        LEFT JOIN supir s ON s.id = t.supir_tetap_id
        LEFT JOIN kernet k ON k.id = t.kernet_tetap_id
       WHERE COALESCE(t.is_active, true) = true
       ORDER BY t.created_at DESC`);
    res.json({ data: rows });
  } catch (e) { next(e); }
});

// kernet GET with info akun login (username / status aktif)
router.get('/kernet', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const params = [];
    let where = '';
    if (search) {
      params.push(`%${search}%`);
      where = `WHERE (k.nama ILIKE $1 OR COALESCE(k.telepon, '') ILIKE $1 OR COALESCE(k.nik, '') ILIKE $1 OR COALESCE(u.username, '') ILIKE $1)`;
    }
    const { rows } = await db.query(`
      SELECT k.*, u.username AS akun_username, u.nama AS akun_nama,
             u.is_active AS akun_active, u.role AS akun_role
        FROM kernet k
        LEFT JOIN users u ON u.id = k.user_id
        ${where}
       ORDER BY k.created_at DESC`, params);
    res.json({ data: rows });
  } catch (e) { next(e); }
});

/** Buat / tautkan baris master kernet untuk akun user ber-role kernet. */
async function ensureKernetForUser(executor, user) {
  const nama = user.nama || user.username;
  const existing = await executor.query(
    `SELECT id FROM kernet WHERE user_id IS NULL AND LOWER(nama) = LOWER($1) AND is_active = true ORDER BY created_at ASC LIMIT 1`,
    [nama]
  );
  if (existing.rows[0]) {
    const upd = await executor.query(
      `UPDATE kernet SET user_id = $1, nama = $2, telepon = COALESCE($3, telepon), is_active = true, updated_at = NOW()
        WHERE id = $4 RETURNING id, nama, user_id`,
      [user.id, nama, user.telepon || null, existing.rows[0].id]
    );
    return { action: 'linked', ...(upd.rows[0] || {}) };
  }
  const ins = await executor.query(
    `INSERT INTO kernet (user_id, nama, telepon, is_active) VALUES ($1, $2, $3, true) RETURNING id, nama, user_id`,
    [user.id, nama, user.telepon || null]
  );
  return { action: 'created', ...(ins.rows[0] || {}) };
}

function crud(resource, table, cols) {
  // skip GET for tangki, lokasi-customer, truk, kernet (handled above with joins)
  if (resource !== 'jetties' && resource !== 'tangki' && resource !== 'lokasi-customer' && resource !== 'truk' && resource !== 'kernet') {
    router.get('/' + resource, async (req, res, next) => {
      try {
        const rows = await listTable(table, { search: req.query.search, searchCols: cols.filter((c) => ['nama','kode','kode_supplier','kode_truk','nomor_polisi','kode_pelanggan'].includes(c)) });
        res.json({ data: rows });
      } catch (e) { next(e); }
    });
  }
  router.get('/' + resource + '/:id', async (req, res, next) => {
    try {
      const { rows } = await db.query(`SELECT * FROM ${table} WHERE id = $1`, [req.params.id]);
      if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND' });
      res.json(rows[0]);
    } catch (e) { next(e); }
  });
  router.post('/' + resource, async (req, res, next) => {
    try {
      const body = req.body || {};
      if (resource === 'suppliers' && !body.kode_supplier) {
        body.kode_supplier = await nextKode('SPL', 'suppliers', 'kode_supplier', 4);
      }
      if (resource === 'customers' && !body.kode_pelanggan) {
        body.kode_pelanggan = await nextKode('PLG', 'customers', 'kode_pelanggan', 4);
      }
      if (resource === 'truk') {
        if (body.supir_tetap_id === '') body.supir_tetap_id = null;
        if (body.kernet_tetap_id === '') body.kernet_tetap_id = null;
      }
      if (resource === 'truk' && body.nomor_polisi) {
        const ex = await db.query('SELECT id FROM truk WHERE nomor_polisi = $1', [body.nomor_polisi]);
        if (ex.rows[0]) {
          return res.status(409).json({ error: 'DUPLICATE', message: 'Nomor polisi truk sudah terdaftar.' });
        }
      }
      const t = await insertRow(table, body, cols);
      res.status(201).json(t);
    } catch (e) { next(e); }
  });
  router.put('/' + resource + '/:id', async (req, res, next) => {
    try {
      const body = req.body || {};
      if (resource === 'truk') {
        if (body.supir_tetap_id === '') body.supir_tetap_id = null;
        if (body.kernet_tetap_id === '') body.kernet_tetap_id = null;
      }
      if (resource === 'tangki') {
        const cur = await db.query('SELECT * FROM tangki WHERE id = $1', [req.params.id]);
        if (!cur.rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki tidak ditemukan.' });
        const tk = cur.rows[0];
        if (body.jenis_solar_id !== undefined && Number(tk.stok_saat_ini) > 0 && String(body.jenis_solar_id || '') !== String(tk.jenis_solar_id || '')) {
          return res.status(409).json({ error: 'TANK_NOT_EMPTY', message: 'Tangki sedang berisi solar, jenis solar tidak dapat diubah.' });
        }
        if (body.kapasitas !== undefined && Number(body.kapasitas) < Number(tk.stok_saat_ini)) {
          return res.status(409).json({ error: 'KAPASITAS_TANGKI', message: `Kapasitas tidak boleh lebih kecil dari stok saat ini (${Number(tk.stok_saat_ini)} L).` });
        }
      }
      const t = await updateRow(table, req.params.id, body, cols);
      if (!t) return res.status(404).json({ error: 'NOT_FOUND', message: 'Data tidak ditemukan.' });
      res.json(t);
    } catch (e) { next(e); }
  });
  router.delete('/' + resource + '/:id', async (req, res, next) => {
    try {
      const t = await softDelete(table, req.params.id);
      res.json(t);
    } catch (e) { next(e); }
  });
}

crud('jenis-solar', 'jenis_solar', JENIS_SOLAR_COLS);
crud('suppliers', 'suppliers', SUPPLIER_COLS);
crud('jetties', 'jetties', JETTY_COLS);
crud('tangki', 'tangki', TANGKI_COLS);
crud('customers', 'customers', CUSTOMER_COLS);
crud('lokasi-customer', 'lokasi_customer', LOKASI_COLS);
crud('truk', 'truk', TRUK_COLS);
crud('supir', 'supir', SUPIR_COLS);
crud('kernet', 'kernet', KERNET_COLS);

router.get('/users', async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT u.id, u.username, u.nama, u.role, u.telepon, u.email, u.is_active, u.created_at,
             COALESCE(s.active_sessions, 0)::int AS active_sessions,
             s.last_seen_at
        FROM users u
        LEFT JOIN (
          SELECT user_id,
                 COUNT(*) FILTER (WHERE revoked_at IS NULL)::int AS active_sessions,
                 MAX(last_seen_at) FILTER (WHERE revoked_at IS NULL) AS last_seen_at
            FROM user_sessions
           GROUP BY user_id
        ) s ON s.user_id = u.id
       ORDER BY u.nama`);
    res.json({ data: rows });
  } catch (e) { next(e); }
});

router.post('/users', async (req, res, next) => {
  const client = await db.connect();
  try {
    const body = req.body || {};
    const username = String(body.username || '').trim();
    if (!username) return res.status(400).json({ error: 'VALIDATION', message: 'Username wajib diisi.' });
    const rawPassword = String(body.password ?? 'Password123').trim();
    const settings = await getSettings();
    const pwCheck = validatePasswordPolicy(rawPassword, { username, minLength: getPasswordMinLength(settings) });
    if (!pwCheck.ok) return res.status(400).json({ error: 'VALIDATION', message: pwCheck.message });
    const password_hash = await bcrypt.hash(pwCheck.value, 10);
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO users (username, password_hash, nama, role, telepon, email, is_active, must_change_password)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, username, nama, role, telepon, email, is_active, must_change_password, created_at`,
      [username, password_hash, body.nama, body.role, body.telepon || null, body.email || null, body.is_active !== false, true]
    );
    const newUser = rows[0];
    let supir = null;
    if (newUser.role === 'supir') {
      const existing = await client.query(
        `SELECT id FROM supir WHERE user_id IS NULL AND LOWER(nama)=LOWER($1) AND is_active = true ORDER BY created_at ASC LIMIT 1`,
        [newUser.nama || username]
      );
      if (existing.rows[0]) {
        const upd = await client.query(
          `UPDATE supir SET user_id=$1, nama=$2, telepon=COALESCE($3, telepon), is_active=true WHERE id=$4 RETURNING id, nama, user_id`,
          [newUser.id, newUser.nama || username, newUser.telepon || null, existing.rows[0].id]
        );
        supir = { action: 'linked', ...(upd.rows[0] || {}) };
      } else {
        const ins = await client.query(
          `INSERT INTO supir (user_id, nama, telepon, is_active) VALUES ($1,$2,$3,true) RETURNING id, nama, user_id`,
          [newUser.id, newUser.nama || username, newUser.telepon || null]
        );
        supir = { action: 'created', ...(ins.rows[0] || {}) };
      }
    }
    let kernet = null;
    if (newUser.role === 'kernet') {
      kernet = await ensureKernetForUser(client, newUser);
    }
    await client.query('COMMIT');
    res.status(201).json({ ...newUser, ...(supir ? { supir } : {}), ...(kernet ? { kernet } : {}) });
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    next(e);
  } finally {
    client.release();
  }
});

router.put('/users/:id', async (req, res, next) => {
  try {
    const body = req.body || {};
    const fields = [];
    const values = [];
    let idx = 1;
    for (const k of ['username','nama','role','telepon','email','is_active']) {
      if (body[k] !== undefined) { fields.push(`${k} = $${idx++}`); values.push(body[k]); }
    }
    if (!fields.length) {
      const { rows } = await db.query('SELECT id, username, nama, role, telepon, email, is_active, created_at FROM users WHERE id=$1', [req.params.id]);
      return res.json(rows[0]);
    }
    values.push(req.params.id);
    const { rows } = await db.query(`UPDATE users SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${values.length} RETURNING id, username, nama, role, telepon, email, is_active, created_at`, values);
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'User tidak ditemukan.' });
    if (rows[0].is_active === false) {
      try {
        await db.query(
          `UPDATE user_sessions SET revoked_at = NOW(), revoked_reason = 'admin_deactivate'
            WHERE user_id = $1 AND revoked_at IS NULL`,
          [rows[0].id]
        );
      } catch (_) { /* fail-open */ }
    }
    if (rows[0].role === 'supir') {
      try {
        const existing = await db.query('SELECT id FROM supir WHERE user_id = $1 LIMIT 1', [rows[0].id]);
        if (!existing.rows[0]) {
          const byName = await db.query(
            `SELECT id FROM supir WHERE user_id IS NULL AND LOWER(nama)=LOWER($1) AND is_active = true ORDER BY created_at ASC LIMIT 1`,
            [rows[0].nama || rows[0].username]
          );
          if (byName.rows[0]) {
            await db.query(
              `UPDATE supir SET user_id=$1, nama=$2, telepon=COALESCE($3, telepon), is_active=true WHERE id=$4`,
              [rows[0].id, rows[0].nama || rows[0].username, rows[0].telepon || null, byName.rows[0].id]
            );
          } else {
            await db.query(
              `INSERT INTO supir (user_id, nama, telepon, is_active) VALUES ($1,$2,$3,true)`,
              [rows[0].id, rows[0].nama || rows[0].username, rows[0].telepon || null]
            );
          }
        }
      } catch (_) { /* jangan gagalkan update user */ }
    }
    if (rows[0].role === 'kernet') {
      try {
        const existing = await db.query('SELECT id FROM kernet WHERE user_id = $1 LIMIT 1', [rows[0].id]);
        if (!existing.rows[0]) {
          await ensureKernetForUser(db, rows[0]);
        }
      } catch (_) { /* jangan gagalkan update user */ }
    }
    res.json(rows[0]);
  } catch (e) {
    if (e && e.code === '23505') return res.status(409).json({ error: 'DUPLICATE', message: 'Username sudah dipakai.' });
    next(e);
  }
});

router.put('/users/:id/password', async (req, res, next) => {
  try {
    const bcrypt = require('bcryptjs');
    const { password_baru, password } = req.body || {};
    const nextPassword = String(password_baru ?? password ?? '').trim();
    if (!nextPassword) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Password baru wajib diisi.' });
    }
    const { rows: users } = await db.query('SELECT id, username FROM users WHERE id = $1', [req.params.id]);
    if (!users[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'User tidak ditemukan.' });
    const settings = await getSettings();
    const pwCheck = validatePasswordPolicy(nextPassword, { username: users[0].username, minLength: getPasswordMinLength(settings) });
    if (!pwCheck.ok) {
      return res.status(400).json({ error: 'VALIDATION', message: pwCheck.message });
    }
    const password_hash = await bcrypt.hash(pwCheck.value, 10);
    await db.query('UPDATE users SET password_hash = $1, must_change_password = TRUE, updated_at = NOW() WHERE id = $2', [password_hash, req.params.id]);
    try {
      await db.query(
        `UPDATE user_sessions SET revoked_at = NOW(), revoked_reason = 'admin_password_reset'
          WHERE user_id = $1 AND revoked_at IS NULL`,
        [req.params.id]
      );
    } catch (_) { /* fail-open */ }
    res.json({ ok: true, message: 'Password berhasil direset. Pengguna wajib ganti password saat login berikutnya. Sesi aktif dicabut.' });
  } catch (e) { next(e); }
});

router.delete('/users/:id', async (req, res, next) => {
  try {
    const { rows } = await db.query('UPDATE users SET is_active = FALSE, updated_at = NOW() WHERE id = $1 RETURNING id, username, is_active', [req.params.id]);
    if (rows[0]) {
      try {
        await db.query(
          `UPDATE user_sessions SET revoked_at = NOW(), revoked_reason = 'admin_deactivate'
            WHERE user_id = $1 AND revoked_at IS NULL`,
          [rows[0].id]
        );
      } catch (_) { /* fail-open */ }
    }
    res.json(rows[0]);
  } catch (e) { next(e); }
});

router.put('/users/:id/activate', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      'UPDATE users SET is_active = TRUE, updated_at = NOW() WHERE id = $1 RETURNING id, username, nama, is_active',
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'User tidak ditemukan.' });
    res.json({ ok: true, message: `Akun ${rows[0].username} berhasil diaktifkan.`, user: rows[0] });
  } catch (e) { next(e); }
});

router.delete('/users/:id/permanent', async (req, res, next) => {
  try {
    if (String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ error: 'SELF_DELETE', message: 'Tidak bisa menghapus akun sendiri.' });
    }

    const target = await db.query('SELECT id, username, nama, role FROM users WHERE id = $1', [req.params.id]);
    if (!target.rows[0]) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'User tidak ditemukan.' });
    }

    await db.query('DELETE FROM users WHERE id = $1', [req.params.id]);
    res.json({ ok: true, message: `Akun ${target.rows[0].username} berhasil dihapus permanen.` });
  } catch (e) {
    if (e && e.code === '23503') {
      return res.status(409).json({
        error: 'FK_CONSTRAINT',
        message: 'Akun tidak bisa dihapus permanen karena sudah memiliki riwayat data. Gunakan Nonaktifkan.',
      });
    }
    next(e);
  }
});

router.post('/:resource/import', async (req, res, next) => {
  try {
    const resource = req.params.resource;
    const body = Array.isArray(req.body) ? { records: req.body } : (req.body || {});
    const rawRows = Array.isArray(req.body) ? req.body : (body.records || body.rows || []);
    const dryRun = !!(body.dryRun || body.dry_run || body.validate_only);
    const rows = rawRows.map((r) => {
      const out = {};
      for (const k of Object.keys(r || {})) out[String(k).trim().toLowerCase().replace(/\s+/g, '_')] = r[k];
      return out;
    });
    let inserted = 0, updated = 0, failed = 0;
    const errors = [];

    if (!['truk','supir','kernet','suppliers','jenis-solar','customers','tangki','lokasi-customer'].includes(resource)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Resource import tidak didukung: ' + resource });
    }

    const seenKeys = new Set();
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || {};
      try {
        if (dryRun) {
          let dupKey = '';
          if (resource === 'truk') dupKey = 'nopol:' + String(row.nomor_polisi || row.nopol || row.plat || row.no_polisi || row.nomor || row.no || '').trim().toLowerCase();
          if (resource === 'jenis-solar') dupKey = 'kode:' + String(row.kode || row.nama || row.name || '').trim().toLowerCase();
          if (resource === 'suppliers' || resource === 'supir' || resource === 'kernet') dupKey = 'nama:' + String(row.nama || row.name || '').trim().toLowerCase();
          if (resource === 'customers') dupKey = 'nama:' + String(row.nama || row.name || row.customer || row.pelanggan || '').trim().toLowerCase();
          if (resource === 'tangki') dupKey = 'kode:' + String(row.kode || '').trim().toLowerCase();
          if (resource === 'lokasi-customer') dupKey = 'custnama:' + String(row.customer_id || '').trim().toLowerCase() + '|' + String(row.nama || row.name || '').trim().toLowerCase();
          const keyVal = dupKey.split(':').slice(1).join(':').replace(/\|/g,'').trim();
          if (dupKey && keyVal) {
            if (seenKeys.has(dupKey)) throw new Error('Duplikat data dalam file: ' + keyVal);
            seenKeys.add(dupKey);
          }
          const has = (keys) => keys.some((k) => row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '');
          if (resource === 'truk') {
            const nopol = row.nomor_polisi || row.nopol || row.plat || row.no_polisi || row.nomor || row.no;
            if (!nopol && !Object.keys(row).some((k) => /polisi|nopol|plat|mobil|kendaraan/i.test(k) && String(row[k]).trim())) throw new Error('nomor_polisi wajib');
          } else if (resource === 'supir' || resource === 'kernet' || resource === 'suppliers' || resource === 'lokasi-customer') {
            if (!has(['nama','name'])) throw new Error('nama wajib');
            if (resource === 'lokasi-customer' && !has(['customer_id'])) throw new Error('customer_id wajib (UUID customer)');
            if (resource === 'lokasi-customer' && row.customer_id) {
              const c = await db.query('SELECT id FROM customers WHERE id = $1', [row.customer_id]);
              if (!c.rows[0]) throw new Error('customer_id tidak ditemukan');
            }
          } else if (resource === 'jenis-solar') {
            if (!has(['nama','name']) && !has(['kode'])) throw new Error('nama/kode wajib');
          } else if (resource === 'customers') {
            if (!has(['nama','name','customer','pelanggan'])) throw new Error('nama wajib');
          } else if (resource === 'tangki') {
            if (!has(['kode'])) throw new Error('kode wajib');
            if (!has(['jetty_id'])) throw new Error('jetty_id wajib (UUID jetty)');
            if (row.kapasitas !== undefined && row.kapasitas !== '' && !Number.isFinite(Number(row.kapasitas))) throw new Error('kapasitas harus angka');
            if (row.batas_minimum !== undefined && row.batas_minimum !== '' && !Number.isFinite(Number(row.batas_minimum))) throw new Error('batas_minimum harus angka');
            if (row.jetty_id) {
              const j = await db.query('SELECT id FROM jetties WHERE id = $1', [row.jetty_id]);
              if (!j.rows[0]) throw new Error('jetty_id tidak ditemukan');
            }
            if (row.jenis_solar_id) {
              const js = await db.query('SELECT id FROM jenis_solar WHERE id = $1', [row.jenis_solar_id]);
              if (!js.rows[0]) throw new Error('jenis_solar_id tidak ditemukan');
            }
          }
          inserted++;
          continue;
        }
        if (i === 0) console.log('DEBUG_TRUK_KEYS:', JSON.stringify(Object.keys(row)));
        if (resource === 'truk') {
          // extract nomor_polisi from various possible column names
          const findNopol = (r) => {
            for (const k of Object.keys(r)) {
              const lk = k.toLowerCase();
              // Expanded plate column detection patterns
              if (
                lk === 'nomor_polisi' ||
                lk === 'nopol' ||
                lk === 'no.polisi' ||
                lk === 'no_polisi' ||
                lk === 'plat' ||
                lk === 'no.plat' ||
                lk === 'plat_nomor' ||
                lk === 'no_plat' ||
                lk === 'no.mobil' ||
                lk === 'no_mobil' ||
                lk === 'nomor_mobil' ||
                lk === 'no_kendaraan' ||
                lk === 'nomor_kendaraan' ||
                lk.includes('polisi') ||
                lk.includes('nopol') ||
                lk.includes('plat') ||
                lk.includes('no.') ||
                lk.includes('mobil') ||
                lk.includes('kendaraan') ||
                lk === 'nomor' ||
                lk === 'no' ||
                lk === 'plate' ||
                lk === 'nomor_polisi_tugas' ||
                lk === 'nomor_polisi_kendaraan'
              ) {
                if (r[k] !== undefined && r[k] !== null && r[k] !== '') return r[k];
              }
            }
            return undefined;
          };
          let nopol = row.nomor_polisi || row.nopol || findNopol(row);
          if (!nopol) {
            for (const k of Object.keys(row)) {
              const lk = k.toLowerCase().replace(/[^a-z0-9]/g,'');
              if ((lk.includes('polisi')||lk.includes('nopol')) && row[k]) { nopol = row[k]; break; }
            }
          }
          // fallback: any cell containing letters+numbers like a plate number OR just has letters/numbers pattern
          if (!nopol) {
            for (const k of Object.keys(row)) {
              const v = String(row[k]).trim();
              if (!v) continue;
              // Common plate patterns: B 1234 ABC, B1234ABC, L-1234-AB
              if (/[A-Z]{1,2}[\s\-]?\d{3,4}[\s\-]?[A-Z]{2,3}/i.test(v)) { nopol = v; break; }
              // or just contains letter+digit
              if (/[A-Z]/i.test(v) && /\d/.test(v) && v.length >= 4 && v.length <= 12) { nopol = v; break; }
            }
          }
          if (!nopol) throw new Error('nomor_polisi wajib');
          const ex = await db.query('SELECT id FROM truk WHERE nomor_polisi = $1', [nopol]);
          const get = (r, keys) => {
            for (const k of keys) if (r[k] !== undefined && r[k] !== null && r[k] !== '') return r[k];
            const all = Object.keys(r);
            for (const ak of all) {
              const alk = ak.toLowerCase().replace(/[^a-z]/g,'');
              if (keys.some(x=>{const lx=x.replace(/[^a-z]/g,''); return alk.includes(lx)||lx.includes(alk);})) if (r[ak]) return r[ak];
            }
            return undefined;
          };
          let kodeTruk = get(row, ['kode_truk','kode','plat','nopol_kode','no._mobil','no_mobil','nomor_mobil','kode_mobil','no_unit','unit','kode_kendaraan']) || row.no_mobil || row['no._mobil'] || row['nomor_mobil'] || '';
          if (!kodeTruk) {
            kodeTruk = row['no._mobil'] || row.no_mobil || '';
          }
          // try to map supir tetap from 'Nama' or supir columns
          const supirNama = get(row, ['nama','supir','nama_supir','driver','pengemudi','supir_tetap','nama_sopir']) || row.supir || row.nama_supir || row['nama'] || '';
          let supirId = null;
          if (supirNama && String(supirNama).trim()) {
            try {
              const sn = String(supirNama).trim();
              const { rows: srows } = await db.query('SELECT id FROM supir WHERE LOWER(nama)=LOWER($1) AND is_active ORDER BY created_at LIMIT 1', [sn]);
              if (srows[0]) supirId = srows[0].id;
              else {
                const { rows: srows2 } = await db.query('SELECT id FROM supir WHERE nama ILIKE $1 AND is_active ORDER BY created_at LIMIT 1', [`%${sn}%`]);
                if (srows2[0]) supirId = srows2[0].id;
              }
            } catch(e) {}
          }
          const body = { nomor_polisi: nopol, kode_truk: kodeTruk || nopol, kapasitas: row.kapasitas || get(row, ['kapasitas']) || 0, status: row.status || 'tersedia', is_active: true };
          if (supirId) body.supir_tetap_id = supirId;
          if (ex.rows[0]) { await updateRow('truk', ex.rows[0].id, body, TRUK_COLS); updated++; }
          else { await insertRow('truk', body, TRUK_COLS); inserted++; }
        } else if (resource === 'supir') {
          const get = (r, keys) => {
            for (const k of keys) {
              if (r[k] !== undefined && r[k] !== null && r[k] !== '') return r[k];
            }
            const all = Object.keys(r);
            for (const ak of all) {
              const alk = ak.toLowerCase().replace(/[^a-z]/g,'');
              if (keys.some(x=>{const lx=x.replace(/[^a-z]/g,''); return alk.includes(lx)||lx.includes(alk);})) {
                if (r[ak] !== undefined && r[ak] !== null && r[ak] !== '') return r[ak];
              }
            }
            return undefined;
          };
          await insertRow('supir', { nama: get(row, ['nama','name']) || row.nama || row.name, telepon: get(row, ['telepon','hp','phone','telp','no_telp','nomor_telepon']) || '', nik: get(row, ['nik']) || '', sim: get(row, ['sim','no_sim']) || '', is_active: true }, SUPIR_COLS);
          inserted++;
        } else if (resource === 'kernet') {
          await insertRow('kernet', { nama: row.nama || row.name, telepon: row.telepon || row.phone, nik: row.nik, is_active: true }, KERNET_COLS);
          inserted++;
        } else if (resource === 'suppliers') {
          const body = { nama: row.nama || row.name, kode_supplier: row.kode_supplier || row.kode, jenis: row.jenis, alamat: row.alamat, telepon: row.telepon, is_active: true };
          if (!body.kode_supplier) body.kode_supplier = await nextKode('SPL', 'suppliers', 'kode_supplier', 4);
          await insertRow('suppliers', body, SUPPLIER_COLS);
          inserted++;
        } else if (resource === 'jenis-solar') {
          await insertRow('jenis_solar', { nama: row.nama || row.name, kode: row.kode, keterangan: row.keterangan, is_active: true }, JENIS_SOLAR_COLS);
          inserted++;
        } else if (resource === 'customers') {
          const get = (r, keys) => {
            for (const k of keys) {
              if (r[k] !== undefined && r[k] !== null && r[k] !== '') return r[k];
            }
            // also try fuzzy
            const all = Object.keys(r);
            for (const ak of all) {
              const alk = ak.toLowerCase();
              if (keys.some(x=>alk.includes(x.replace(/_/g,'')) || x.replace(/_/g,'').includes(alk))) {
                if (r[ak] !== undefined && r[ak] !== null && r[ak] !== '') return r[ak];
              }
            }
            return undefined;
          };
          // also scan all keys for kode
          let kode = get(row, ['kode_pelanggan', 'kode', 'kodepelanggan', 'customer_code', 'kode_cust']);
          if (!kode) {
            for (const k of Object.keys(row)) {
              const lk = k.toLowerCase();
              if ((lk.includes('kode') || lk.includes('code')) && row[k] !== undefined && row[k] !== null && row[k] !== '') { kode = row[k]; break; }
            }
          }
          if (!kode) {
            kode = await nextKode('PLG', 'customers', 'kode_pelanggan', 4);
          }
          const body = {
            nama: get(row, ['nama', 'name', 'customer', 'pelanggan']) || row.nama || row.name,
            kode_pelanggan: kode,
            jenis_perusahaan: get(row, ['jenis_perusahaan', 'jenis']) || 'perusahaan',
            alamat: get(row, ['alamat', 'address']) || '',
            telepon: get(row, ['telepon', 'hp', 'no_telp', 'phone', 'telp']) || '',
            email: get(row, ['email']) || '',
            npwp: get(row, ['npwp']) || '',
            nib: get(row, ['nib']) || '',
            kontak_pic: get(row, ['kontak_pic', 'pic', 'nama_pic', 'contact_pic']) || '',
            jabatan_pic: get(row, ['jabatan_pic', 'jabatan']) || '',
            keterangan: get(row, ['keterangan', 'ket']) || '',
            is_active: true
          };
          await insertRow('customers', body, CUSTOMER_COLS);
          inserted++;
                } else if (resource === 'tangki') {
          if (row.jetty_id) {
            const j = await db.query('SELECT id FROM jetties WHERE id = $1', [row.jetty_id]);
            if (!j.rows[0]) throw new Error('jetty_id tidak ditemukan');
          }
          if (row.jenis_solar_id) {
            const js = await db.query('SELECT id FROM jenis_solar WHERE id = $1', [row.jenis_solar_id]);
            if (!js.rows[0]) throw new Error('jenis_solar_id tidak ditemukan');
          }
          const kapasitas = row.kapasitas === undefined || row.kapasitas === '' ? 0 : Number(row.kapasitas);
          const batasMin = row.batas_minimum === undefined || row.batas_minimum === '' ? 0 : Number(row.batas_minimum);
          if (!Number.isFinite(kapasitas) || kapasitas < 0) throw new Error('kapasitas harus angka >= 0');
          if (!Number.isFinite(batasMin) || batasMin < 0) throw new Error('batas_minimum harus angka >= 0');
          await insertRow('tangki', {
            jetty_id: row.jetty_id,
            kode: row.kode,
            kapasitas,
            batas_minimum: batasMin,
            jenis_solar_id: row.jenis_solar_id || null,
            stok_saat_ini: 0,
            status: 'kosong',
            is_active: row.is_active === undefined ? true : !!row.is_active,
          }, TANGKI_COLS);
          inserted++;
        } else if (resource === 'lokasi-customer') {
          await insertRow('lokasi_customer', { nama: row.nama || row.name, alamat: row.alamat, customer_id: row.customer_id, is_active: true }, LOKASI_COLS);
          inserted++;
        } else {
          throw new Error('Resource import tidak didukung: ' + resource);
        }
      } catch (err) {
        failed++;
        errors.push({ row: i + 1, message: err.message });
      }
    }
    res.json({ inserted, updated, failed, total: rows.length, errors, dryRun });
  } catch (e) { next(e); }
});


// Admin: daftar sesi perangkat user
router.get('/users/:id/sessions', requireRole('super_admin','admin'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, jti, ip_address, user_agent, created_at, last_seen_at, revoked_at, revoked_reason
         FROM user_sessions
        WHERE user_id = $1
        ORDER BY (revoked_at IS NULL) DESC, last_seen_at DESC NULLS LAST, created_at DESC
        LIMIT 50`,
      [req.params.id]
    );
    res.json({ data: rows });
  } catch (e) { next(e); }
});

// Admin: cabut semua sesi user
router.post('/users/:id/sessions/revoke-all', requireRole('super_admin','admin'), async (req, res, next) => {
  try {
    const alasan = String(req.body?.alasan || 'admin_revoke_all').trim() || 'admin_revoke_all';
    const result = await db.query(
      `UPDATE user_sessions SET revoked_at = NOW(), revoked_reason = $2
        WHERE user_id = $1 AND revoked_at IS NULL`,
      [req.params.id, alasan]
    );
    await logAudit({ tipe: 'login', aksi: 'logout_others', target: `user:${req.params.id}`, detail: { revoked: result.rowCount || 0, by_admin: true, alasan }, req });
    res.json({ message: 'Semua sesi user dicabut.', revoked: result.rowCount || 0 });
  } catch (e) { next(e); }
});

// Admin: cabut satu sesi user
router.delete('/users/:id/sessions/:sessionId', requireRole('super_admin','admin'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `UPDATE user_sessions SET revoked_at = NOW(), revoked_reason = 'admin_revoke'
        WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
        RETURNING id`,
      [req.params.sessionId, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Sesi tidak ditemukan / sudah dicabut.' });
    await logAudit({ tipe: 'login', aksi: 'logout_others', target: `user:${req.params.id}`, detail: { session_id: req.params.sessionId, by_admin: true }, req });
    res.json({ message: 'Sesi dicabut.' });
  } catch (e) { next(e); }
});

module.exports = router;
