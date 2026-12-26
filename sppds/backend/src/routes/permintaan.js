const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { menuGate } = require('../middleware/permission');
const { nextNomor, getSettings, notifOn, notifyRole } = require('../helpers');
const { transaksiAudit } = require('../audit');
const { assertTransition } = require('../helpers/statusTransitions');

const router = Router();
router.use(requireAuth);
router.use(menuGate('permintaan'));
router.use(transaksiAudit('Permintaan'));

const BASE_SELECT = `
  SELECT p.*, c.nama AS customer, COALESCE(lc.nama, p.alamat) AS lokasi, lc.alamat AS lokasi_alamat, js.nama AS jenis_solar, u.nama AS created_by,
         (SELECT json_build_object('id', sp.id, 'nomor', sp.nomor, 'status', sp.status)
            FROM spj sp WHERE sp.permintaan_id = p.id AND sp.status <> 'draft' ORDER BY sp.created_at DESC LIMIT 1) AS spj
    FROM permintaan p
    LEFT JOIN customers c ON c.id = p.customer_id
    LEFT JOIN lokasi_customer lc ON lc.id = p.lokasi_id
    LEFT JOIN jenis_solar js ON js.id = p.jenis_solar_id
    LEFT JOIN users u ON u.id = p.user_id
`;

router.get('/', requireRole('admin', 'pimpinan'), async (req, res, next) => {
  try {
    const { status } = req.query;
    const where = status ? ' WHERE p.status = $1' : '';
    const { rows } = await db.query(`${BASE_SELECT}${where} ORDER BY p.created_at DESC`, [status].filter(Boolean));
    res.json({ data: rows, total: rows.length });
  } catch (e) { next(e); }
});

/** Jumlah permintaan berstatus baru (badge menu sidebar) */
router.get('/badge', requireRole('admin', 'pimpinan'), async (req, res, next) => {
  try {
    const { rows } = await db.query(`SELECT COUNT(*)::int AS c FROM permintaan WHERE status = 'baru'`);
    res.json({ baru: rows[0]?.c || 0 });
  } catch (e) { next(e); }
});

router.get('/:id', requireRole('admin', 'pimpinan'), async (req, res, next) => {
  try {
    const { rows } = await db.query(`${BASE_SELECT} WHERE p.id = $1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Permintaan tidak ditemukan.' });
    const spj = await db.query(`SELECT id, nomor, status FROM spj WHERE permintaan_id = $1 AND status <> 'draft'`, [req.params.id]);
    res.json({ ...rows[0], spj: spj.rows[0] || null });
  } catch (e) { next(e); }
});

router.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const { customer_id, lokasi_id, alamat: formAlamat, jenis_solar_id, jumlah, tanggal_dibutuhkan, keterangan, surat_po_url } = req.body || {};
    if (!customer_id || !jenis_solar_id || !jumlah) {
      return res.status(400).json({ error: 'VALIDATION', message: 'customer, jenis solar, dan jumlah wajib diisi.' });
    }
    let suratPoUrl = null;
    if (typeof surat_po_url === 'string' && surat_po_url.trim()) {
      const v = surat_po_url.trim();
      if (!v.startsWith('/uploads/')) return res.status(400).json({ error: 'VALIDATION', message: 'Surat PO harus berupa file hasil upload.' });
      suratPoUrl = v.slice(0, 500);
    }
    const jml = Number(jumlah);
    if (!Number.isFinite(jml) || jml <= 0) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah harus angka lebih besar dari 0.' });
    }
    let lokasiId = lokasi_id || null;
    let alamatFinal = typeof formAlamat === 'string' ? formAlamat.trim() : (formAlamat || null);
    if (alamatFinal === '') alamatFinal = null;
    if (lokasiId) {
      const lok = await db.query('SELECT id, alamat, customer_id FROM lokasi_customer WHERE id = $1', [lokasiId]);
      if (!lok.rows[0]) return res.status(400).json({ error: 'VALIDATION', message: 'Lokasi tidak ditemukan.' });
      if (String(lok.rows[0].customer_id) !== String(customer_id)) {
        return res.status(400).json({ error: 'VALIDATION', message: 'Lokasi tidak sesuai dengan pelanggan yang dipilih.' });
      }
      if (!alamatFinal) alamatFinal = lok.rows[0].alamat || null;
    }
    if (!lokasiId && !alamatFinal) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Lokasi pengiriman wajib diisi (pilih lokasi master atau isi lokasi bebas).' });
    }
    const now = new Date();
    const yy = String(now.getFullYear()).slice(2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const s = await getSettings();
    const nomor = await nextNomor(`${s.prefix_req || 'REQ'}-`, 'permintaan', `${yy}${mm}`);
    const { rows } = await db.query(
      `INSERT INTO permintaan (nomor, customer_id, lokasi_id, alamat, jenis_solar_id, jumlah, tanggal_dibutuhkan, keterangan, surat_po_url, user_id, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'baru') RETURNING *`,
      [nomor, customer_id, lokasiId, alamatFinal, jenis_solar_id, jml, tanggal_dibutuhkan, keterangan, suratPoUrl, req.user.id]
    );
    // Notifikasi permintaan baru ke admin
    if (notifOn(s, 'permintaan')) {
      const cust = await db.query('SELECT nama FROM customers WHERE id = $1', [customer_id]);
      const nama = cust.rows[0]?.nama || 'pelanggan';
      await notifyRole(db, 'admin', 'Permintaan baru',
        `Permintaan baru dari pelanggan ${nama} (${nomor}).`, '/admin/permintaan',
        { type: 'permintaan', refType: 'permintaan', refId: rows[0].id });
    }
    res.status(201).json(rows[0]);
  } catch (e) { next(e); }
});

router.put('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const { customer_id, lokasi_id, alamat: formAlamat, jenis_solar_id, jumlah, tanggal_dibutuhkan, keterangan } = req.body || {};
    if (jumlah != null && jumlah !== '' && !(Number(jumlah) > 0)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah harus angka lebih besar dari 0.' });
    }
    const existing = await db.query('SELECT * FROM permintaan WHERE id = $1', [req.params.id]);
    if (!existing.rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Permintaan tidak ditemukan.' });
    const cur = existing.rows[0];
    if (['dijadwalkan', 'selesai', 'dibatalkan'].includes(cur.status)) {
      return res.status(409).json({ error: 'INVALID_STATE', message: `Permintaan berstatus "${cur.status}" tidak bisa diedit.` });
    }
    const nextCustomerId = customer_id || cur.customer_id;
    let nextLokasiId = cur.lokasi_id;
    let nextAlamat = cur.alamat;
    const lokasiTouched = Object.prototype.hasOwnProperty.call(req.body || {}, 'lokasi_id') || Object.prototype.hasOwnProperty.call(req.body || {}, 'alamat');
    if (lokasiTouched) {
      nextLokasiId = lokasi_id || null;
      nextAlamat = typeof formAlamat === 'string' ? formAlamat.trim() : (formAlamat || null);
      if (nextAlamat === '') nextAlamat = null;
      if (nextLokasiId) {
        const lok = await db.query('SELECT id, alamat, customer_id FROM lokasi_customer WHERE id = $1', [nextLokasiId]);
        if (!lok.rows[0]) return res.status(400).json({ error: 'VALIDATION', message: 'Lokasi tidak ditemukan.' });
        if (String(lok.rows[0].customer_id) !== String(nextCustomerId)) {
          return res.status(400).json({ error: 'VALIDATION', message: 'Lokasi tidak sesuai dengan pelanggan yang dipilih.' });
        }
        if (!nextAlamat) nextAlamat = lok.rows[0].alamat || null;
      }
      if (!nextLokasiId && !nextAlamat) {
        return res.status(400).json({ error: 'VALIDATION', message: 'Lokasi pengiriman wajib diisi (pilih lokasi master atau isi lokasi bebas).' });
      }
    } else if (customer_id && String(customer_id) !== String(cur.customer_id) && cur.lokasi_id) {
      // Customer berubah: pastikan lokasi master masih milik customer baru.
      const lok = await db.query('SELECT id FROM lokasi_customer WHERE id = $1 AND customer_id = $2', [cur.lokasi_id, customer_id]);
      if (!lok.rows[0]) return res.status(400).json({ error: 'VALIDATION', message: 'Lokasi tidak sesuai dengan pelanggan yang dipilih.' });
    }
    const { rows } = await db.query(
      `UPDATE permintaan
          SET customer_id = $1, lokasi_id = $2, alamat = $3,
              jenis_solar_id = COALESCE($4, jenis_solar_id), jumlah = COALESCE($5, jumlah),
              tanggal_dibutuhkan = COALESCE($6, tanggal_dibutuhkan), keterangan = COALESCE($7, keterangan),
              updated_at = NOW()
        WHERE id = $8 RETURNING *`,
      [nextCustomerId, nextLokasiId, nextAlamat, jenis_solar_id, (jumlah == null || jumlah === '') ? null : Number(jumlah), tanggal_dibutuhkan, keterangan, req.params.id]
    );
    res.json(rows[0]);
  } catch (e) { next(e); }
});

/** Upload/ganti Surat PO (opsional, boleh menyusul setelah permintaan diproses) */
router.put('/:id/surat-po', requireRole('admin'), async (req, res, next) => {
  try {
    const { surat_po_url } = req.body || {};
    let url = null;
    if (typeof surat_po_url === 'string' && surat_po_url.trim()) {
      const v = surat_po_url.trim();
      if (!v.startsWith('/uploads/')) return res.status(400).json({ error: 'VALIDATION', message: 'Surat PO harus berupa file hasil upload.' });
      url = v.slice(0, 500);
    }
    const cur = await db.query('SELECT id, status FROM permintaan WHERE id = $1', [req.params.id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Permintaan tidak ditemukan.' });
    if (cur.rows[0].status === 'dibatalkan') {
      return res.status(409).json({ error: 'INVALID_STATE', message: 'Permintaan yang dibatalkan tidak bisa diubah Surat PO-nya.' });
    }
    const { rows } = await db.query('UPDATE permintaan SET surat_po_url = $1, updated_at = NOW() WHERE id = $2 RETURNING *', [url, req.params.id]);
    res.json(rows[0]);
  } catch (e) { next(e); }
});

/** Set status manual (diproses / dibatalkan / dll) */
router.put('/:id/status', requireRole('admin'), async (req, res, next) => {
  try {
    const { status } = req.body || {};
    const allowed = ['baru', 'stok_cukup', 'stok_kurang', 'diproses', 'dijadwalkan', 'selesai', 'dibatalkan'];
    if (!status || !allowed.includes(status)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Status tidak valid.' });
    }
    const cur = await db.query('SELECT * FROM permintaan WHERE id = $1', [req.params.id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Permintaan tidak ditemukan.' });
    const err = assertTransition('permintaan', cur.rows[0].status, status);
    if (err) return res.status(409).json(err);
    if (cur.rows[0].status === status) return res.json(cur.rows[0]);
    const { rows } = await db.query('UPDATE permintaan SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *', [status, req.params.id]);
    res.json(rows[0]);
  } catch (e) { next(e); }
});

/** Cek ketersediaan stok untuk permintaan ini -> set stok_cukup / stok_kurang */
router.put('/:id/cek-stok', requireRole('admin'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM permintaan WHERE id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Permintaan tidak ditemukan.' });
    const p = rows[0];
    if (['selesai', 'dibatalkan', 'dijadwalkan'].includes(p.status)) {
      return res.status(409).json({ error: 'INVALID_TRANSITION', message: `Permintaan berstatus "${p.status}" tidak bisa dicek ulang stoknya.` });
    }
    const { rows: sumRows } = await db.query(
      `SELECT COALESCE(SUM(stok_saat_ini),0) AS total FROM tangki WHERE jenis_solar_id = $1 AND is_active`, [p.jenis_solar_id]
    );
    const tersedia = Number(sumRows[0].total);
    const status = tersedia >= Number(p.jumlah) ? 'stok_cukup' : 'stok_kurang';
    const err = assertTransition('permintaan', p.status, status);
    if (err && p.status !== status) return res.status(409).json(err);
    await db.query('UPDATE permintaan SET status = $1, updated_at = NOW() WHERE id = $2', [status, p.id]);
    res.json({ ...p, status, stok_tersedia: tersedia });
  } catch (e) { next(e); }
});

module.exports = router;