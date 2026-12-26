const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { menuGate } = require('../middleware/permission');
const { transaksiAudit, logAudit } = require('../audit');
const { notifyRole, getSettings, calcSelisih } = require('../helpers');
const { notifyRoles, dayBucket, cleanupSpjNotifications } = require('../services/notifications');
const { assertTransition } = require('../helpers/statusTransitions');

const router = Router();
router.use(requireAuth);
router.use(menuGate(['pengiriman', 'tugas', 'riwayat']));
router.use(transaksiAudit('Pengiriman'));

const BASE_SELECT = `
  SELECT d.*, s.nomor AS spj_nomor, s.tanggal_pengiriman, s.jumlah_perintah, s.jenis_solar_id,
         c.nama AS customer, COALESCE(lc.nama, s.alamat) AS lokasi, js.nama AS jenis_solar,
         sup.nama AS supir,
         COALESCE(d.customer_vessel, trl.nomor_polisi, trst.nomor_polisi, tr.nomor_polisi) AS truk_plat,
         COALESCE(ld.volume_aktual, ld.volume_diminta, s.jumlah_perintah) AS volume_dibawa
    FROM pengiriman d
    JOIN spj s ON s.id = d.spj_id
    LEFT JOIN customers c ON c.id = s.customer_id
    LEFT JOIN lokasi_customer lc ON lc.id = s.lokasi_id
    LEFT JOIN jenis_solar js ON js.id = s.jenis_solar_id
    LEFT JOIN supir sup ON sup.id = d.supir_id
    LEFT JOIN truk tr ON tr.id = s.truk_id
    LEFT JOIN LATERAL (
      SELECT lt.nomor_polisi
        FROM loading l
        JOIN truk lt ON lt.id = l.truk_id
       WHERE l.spj_id = d.spj_id AND l.supir_id = d.supir_id AND l.status IN ('menunggu','proses','selesai')
       ORDER BY l.created_at DESC LIMIT 1
    ) trl ON true
    LEFT JOIN LATERAL (
      SELECT l.volume_aktual, l.volume_diminta
        FROM loading l
       WHERE l.spj_id = d.spj_id AND l.supir_id = d.supir_id AND l.status IN ('proses','selesai')
       ORDER BY l.created_at DESC LIMIT 1
    ) ld ON true
    LEFT JOIN LATERAL (
      SELECT tt.nomor_polisi
        FROM spj_truk st
        JOIN truk tt ON tt.id = st.truk_id
       WHERE st.spj_id = d.spj_id AND st.supir_id = d.supir_id
       LIMIT 1
    ) trst ON true
`;

/** Cek apakah pengiriman menjadi milik supir yang login (untuk role supir).
 *  Daftar memang sudah difilter milik sendiri, tapi request langsung by-ID harus ikut dicek. */
async function isOwnSupir(userId, supirId) {
  const { rows } = await db.query('SELECT 1 FROM supir WHERE id = $1 AND user_id = $2', [supirId, userId]);
  return !!rows[0];
}

router.get('/', requireRole('admin', 'pimpinan', 'supir'), async (req, res, next) => {
  try {
    const { status } = req.query;
    const conds = [];
    const params = [];
    if (req.user.role === 'supir') {
      conds.push(`d.supir_id = (SELECT id FROM supir WHERE user_id = $${params.length + 1})`);
      params.push(req.user.id);
    }
    if (status) { conds.push(`d.status = $${params.length + 1}`); params.push(status); }
    const where = conds.length ? ' WHERE ' + conds.join(' AND ') : '';
    const { rows } = await db.query(`${BASE_SELECT}${where} ORDER BY d.created_at DESC LIMIT 300`, params);
    res.json({ data: rows, total: rows.length });
  } catch (e) { next(e); }
});

router.get('/:id', requireRole('admin', 'pimpinan', 'supir'), async (req, res, next) => {
  try {
    const params = [req.params.id];
    let own = '';
    if (req.user.role === 'supir') {
      own = ` AND d.supir_id = (SELECT id FROM supir WHERE user_id = $${params.length + 1})`;
      params.push(req.user.id);
    }
    const { rows } = await db.query(`${BASE_SELECT} WHERE d.id = $1${own}`, params);
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Pengiriman tidak ditemukan.' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

/** Konfirmasi berangkat — supir menandai truk meninggalkan jetty.
 *  Loading selesai membuat pengiriman 'belum_berangkat' tanpa waktu_berangkat;
 *  baris ini yang mencatat keberangkatan sebenarnya dan menaikkan SPJ ke 'dalam_perjalanan'. */
router.put('/:id/berangkat', requireRole('supir', 'admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM pengiriman WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Pengiriman tidak ditemukan.' }); }
    if (req.user.role === 'supir' && !(await isOwnSupir(req.user.id, rows[0].supir_id))) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Pengiriman ini bukan milik Anda.' });
    }
    const tr = assertTransition('pengiriman', rows[0].status, 'dalam_perjalanan');
    if (tr) { await client.query('ROLLBACK'); return res.status(409).json(tr); }
    const updated = await client.query(
      `UPDATE pengiriman SET status = 'dalam_perjalanan', waktu_berangkat = NOW() WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    await client.query(`UPDATE spj SET status = 'dalam_perjalanan', updated_at = NOW() WHERE id = $1`, [rows[0].spj_id]);
    await notifyRole(client, 'admin', 'Truk berangkat',
      'Truk sudah meninggalkan jetty dan sedang dalam perjalanan.', '/admin/pengiriman');
    await client.query('COMMIT');
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `Pengiriman — ${rows[0].spj_id}`, req,
      refType: 'pengiriman', refId: req.params.id, statusFrom: rows[0].status, statusTo: 'dalam_perjalanan',
      meta: { spj_id: rows[0].spj_id } });
    res.json(updated.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

/** Konfirmasi tiba — supir */
router.put('/:id/konfirmasi-tiba', requireRole('supir', 'admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { jumlah_diterima, keterangan, selisih_alasan, selisih_bukti_url } = req.body || {};
    const { rows } = await client.query('SELECT * FROM pengiriman WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Pengiriman tidak ditemukan.' }); }
    if (req.user.role === 'supir' && !(await isOwnSupir(req.user.id, rows[0].supir_id))) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Pengiriman ini bukan milik Anda.' });
    }
    const jml = Number(jumlah_diterima);
    if (!Number.isFinite(jml) || jml <= 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah diterima harus angka lebih besar dari 0.' });
    }
    const trTiba = assertTransition('pengiriman', rows[0].status, 'tiba');
    if (trTiba) { await client.query('ROLLBACK'); return res.status(409).json(trTiba); }

    const ld = await client.query(
      `SELECT volume_aktual, volume_diminta FROM loading
        WHERE spj_id = $1 AND (truk_id = $2 OR ($2 IS NULL AND supir_id = $3))
        ORDER BY completed_at DESC NULLS LAST, created_at DESC LIMIT 1`,
      [rows[0].spj_id, rows[0].truk_id || null, rows[0].supir_id]
    );
    const volumeAcuan = ld.rows[0]?.volume_aktual != null ? Number(ld.rows[0].volume_aktual) : (ld.rows[0]?.volume_diminta != null ? Number(ld.rows[0].volume_diminta) : null);
    const settings = await getSettings();
    const selisihInfo = volumeAcuan != null ? calcSelisih(volumeAcuan, jml, settings, selisih_alasan, selisih_bukti_url) : { selisih: null, status: null, perluPenjelasan: false };
    if (selisihInfo.perluPenjelasan) {
      const wajibAlasan = String(settings?.selisih_wajib_alasan ?? '1') !== '0';
      if (wajibAlasan && !String(selisih_alasan || '').trim()) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'VALIDATION', message: 'Selisih volume melebihi toleransi. Alasan selisih wajib diisi.' });
      }
    }

    const updated = await client.query(
      `UPDATE pengiriman SET status = 'tiba', waktu_tiba = NOW(), jumlah_diterima = $1, keterangan = COALESCE($2, keterangan),
         volume_acuan = $4, selisih_volume = $5, selisih_alasan = $6, selisih_bukti_url = $7, selisih_status = $8
       WHERE id = $3 RETURNING *`,
      [jml, keterangan, req.params.id, volumeAcuan, selisihInfo.selisih, selisih_alasan ? String(selisih_alasan).trim() : null, selisih_bukti_url || null, selisihInfo.status]
    );
    await client.query(`UPDATE spj SET status = 'tiba', updated_at = NOW() WHERE id = $1`, [rows[0].spj_id]);
    await client.query('COMMIT');
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `Pengiriman — ${rows[0].spj_id}`, req,
      refType: 'pengiriman', refId: req.params.id, statusFrom: rows[0].status, statusTo: 'tiba',
      meta: { spj_id: rows[0].spj_id, jumlah_diterima: jml, volume_acuan: volumeAcuan, selisih_volume: selisihInfo.selisih, selisih_status: selisihInfo.status } });
    if (selisihInfo.status === 'perlu_penjelasan') {
      try {
        const spjNomor = (await db.query('SELECT nomor FROM spj WHERE id = $1', [rows[0].spj_id])).rows[0]?.nomor || rows[0].spj_id;
        await notifyRoles(db, ['admin', 'pimpinan'], {
          judul: 'Selisih volume perlu penjelasan',
          pesan: `Pengiriman SPJ ${spjNomor} selisih ${selisihInfo.selisih > 0 ? '+' : ''}${selisihInfo.selisih} L. Acuan ${volumeAcuan} L, diterima ${jml} L.`,
          linkByRole: { admin: '/admin/pengiriman', pimpinan: '/pimpinan/laporan?type=selisih' },
          type: 'selisih_volume',
          severity: 'warning',
          refType: 'pengiriman',
          refId: req.params.id,
          dedupeKey: `selisih:pengiriman:${req.params.id}:${dayBucket()}`,
          meta: { spj_id: rows[0].spj_id, selisih_volume: selisihInfo.selisih, selisih_status: selisihInfo.status },
        });
      } catch (_) { /* notifikasi tidak boleh menggagalkan transaksi */ }
    }
    res.json(updated.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

/** Upload bukti — multipart url disimpan setelah upload ke /api/upload.
 *  Satu bukti serah terima juga menjadi bukti selisih bila pengiriman berselisih volume. */
router.put('/:id/bukti', requireRole('supir', 'admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { bukti_surat_jalan, bukti_tanda_terima } = req.body || {};
    const existing = await client.query('SELECT * FROM pengiriman WHERE id = $1 FOR UPDATE', [req.params.id]);
    const d = existing.rows[0];
    if (!d) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Pengiriman tidak ditemukan.' }); }
    if (req.user.role === 'supir' && !(await isOwnSupir(req.user.id, d.supir_id))) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Pengiriman ini bukan milik Anda.' });
    }
    if (!bukti_surat_jalan && !bukti_tanda_terima) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Minimal satu bukti (surat jalan / tanda terima) wajib diupload.' });
    }
    const adaSelisih = d.selisih_volume != null && Number(d.selisih_volume) !== 0;
    const selisihBukti = bukti_tanda_terima && adaSelisih ? bukti_tanda_terima : d.selisih_bukti_url;
    let selisihStatus = d.selisih_status;
    if (bukti_tanda_terima && adaSelisih && d.selisih_status === 'perlu_penjelasan') {
      const settings = await getSettings();
      const wajibAlasan = String(settings?.selisih_wajib_alasan ?? '1') !== '0';
      if (!wajibAlasan || String(d.selisih_alasan || '').trim()) selisihStatus = 'dijelaskan';
    }
    const { rows } = await client.query(
      `UPDATE pengiriman SET
         bukti_surat_jalan = COALESCE($1, bukti_surat_jalan),
         bukti_tanda_terima = COALESCE($2, bukti_tanda_terima),
         selisih_bukti_url = $3,
         selisih_status = $4
       WHERE id = $5 RETURNING *`,
      [bukti_surat_jalan || null, bukti_tanda_terima || null, selisihBukti, selisihStatus, req.params.id]
    );
    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

/** Selesai — wajib ada jumlah_diterima & minimal satu bukti */
router.put('/:id/selesai', requireRole('supir', 'admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM pengiriman WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Pengiriman tidak ditemukan.' }); }
    const d = rows[0];
    if (req.user.role === 'supir' && !(await isOwnSupir(req.user.id, d.supir_id))) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Pengiriman ini bukan milik Anda.' });
    }
    if (!d.jumlah_diterima && d.jumlah_diterima !== 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah diterima belum diisi.' });
    }
    if (!d.bukti_tanda_terima) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'BUKTI_REQUIRED', message: 'Upload bukti tanda terima terlebih dahulu.' });
    }
    const trSelesai = assertTransition('pengiriman', d.status, 'selesai');
    if (trSelesai) { await client.query('ROLLBACK'); return res.status(409).json(trSelesai); }
    const updated = await client.query(
      `UPDATE pengiriman SET status = 'selesai', completed_at = NOW() WHERE id = $1 RETURNING *`, [req.params.id]
    );
    // SPJ jadi 'selesai' hanya bila semua pengiriman milik SPJ ini sudah selesai
    const spj = await client.query('SELECT id FROM spj WHERE id = $1', [d.spj_id]);
    if (spj.rows[0]) {
      const unfinished = await client.query(
        `SELECT id FROM pengiriman WHERE spj_id = $1 AND status <> 'selesai'`, [d.spj_id]
      );
      if (!unfinished.rows[0]) {
        await client.query(`UPDATE spj SET status = 'selesai', updated_at = NOW() WHERE id = $1`, [d.spj_id]);
        await client.query(
          `UPDATE permintaan SET status = 'selesai', updated_at = NOW()
            WHERE id = (SELECT permintaan_id FROM spj WHERE id = $1)`, [d.spj_id]
        );
        await cleanupSpjNotifications(client, d.spj_id);
      }
    }
    await client.query('COMMIT');
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `Pengiriman — ${d.spj_id}`, req,
      refType: 'pengiriman', refId: req.params.id, statusFrom: d.status, statusTo: 'selesai',
      meta: { spj_id: d.spj_id, jumlah_diterima: Number(d.jumlah_diterima) } });
    res.json(updated.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});


/** Batalkan pengiriman (admin). Aman hanya untuk status belum_berangkat.
 *  Jika loading selesai terkait sudah ada, admin harus gunakan reversal loading (agar stok ikut direversal).
 */
router.put('/:id/batal', requireRole('admin', 'super_admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    const alasan = String(req.body?.alasan || '').trim();
    if (alasan.length < 5) return res.status(400).json({ error: 'VALIDATION', message: 'Alasan pembatalan wajib diisi (minimal 5 karakter).' });

    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM pengiriman WHERE id = $1 FOR UPDATE', [req.params.id]);
    const d = rows[0];
    if (!d) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Pengiriman tidak ditemukan.' }); }

    if (d.status !== 'belum_berangkat') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'INVALID_STATE',
        message: `Pengiriman berstatus "${d.status}" tidak bisa dibatalkan otomatis. Untuk pengiriman yang sudah berangkat/tiba/selesai, gunakan proses koreksi manual/administratif.`
      });
    }

    // Jika ada loading selesai terkait, wajib reversal loading agar stok konsisten.
    const ld = await client.query(
      `SELECT id, status FROM loading
        WHERE spj_id = $1
          AND ($2::uuid IS NULL OR truk_id = $2::uuid OR truk_id IS NULL)
          AND ($3::uuid IS NULL OR supir_id = $3::uuid)
          AND status = 'selesai'
        ORDER BY completed_at DESC NULLS LAST, created_at DESC LIMIT 1`,
      [d.spj_id, d.truk_id || null, d.supir_id || null]
    );
    if (ld.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'LOADING_REVERSAL_REQUIRED',
        message: 'Pengiriman ini sudah memiliki loading selesai. Batalkan/reversal melalui menu Loading agar stok tangki ikut direversal dengan benar.',
        loading_id: ld.rows[0].id,
      });
    }

    await client.query(
      `UPDATE pengiriman SET status = 'dibatalkan', keterangan = COALESCE(keterangan,'') || $2, updated_at = NOW() WHERE id = $1`,
      [d.id, (d.keterangan ? '\n' : '') + `[DIBATALKAN] ${alasan}`]
    );

    // Sesuaikan SPJ jika tidak ada pengiriman aktif lain
    const aktif = await client.query(`SELECT status FROM pengiriman WHERE spj_id = $1 AND id <> $2 AND status <> 'dibatalkan'`, [d.spj_id, d.id]);
    if (!aktif.rows[0]) {
      await client.query(`UPDATE spj SET status = 'dijadwalkan', updated_at = NOW() WHERE id = $1 AND status NOT IN ('selesai','dibatalkan')`, [d.spj_id]);
    }

    await client.query('COMMIT');
    await logAudit({
      tipe: 'transaksi', aksi: 'status', target: `Pengiriman - ${d.spj_id}`, req,
      refType: 'pengiriman', refId: d.id, statusFrom: d.status, statusTo: 'dibatalkan',
      meta: { spj_id: d.spj_id, alasan },
    });
    res.json({ message: 'Pengiriman dibatalkan.', id: d.id });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});


/** Koreksi administratif pengiriman (admin). Tidak mengubah stok/status otomatis.
 *  Dipakai untuk kasus pengiriman sudah berangkat/tiba/selesai yang butuh catatan koreksi.
 */
router.put('/:id/koreksi-admin', requireRole('admin', 'super_admin'), async (req, res, next) => {
  try {
    const alasan = String(req.body?.alasan || '').trim();
    if (alasan.length < 5) return res.status(400).json({ error: 'VALIDATION', message: 'Catatan koreksi administratif wajib diisi (minimal 5 karakter).' });

    const { rows } = await db.query('SELECT * FROM pengiriman WHERE id = $1', [req.params.id]);
    const d = rows[0];
    if (!d) return res.status(404).json({ error: 'NOT_FOUND', message: 'Pengiriman tidak ditemukan.' });

    const stamp = new Date().toISOString();
    const note = `[KOREKSI ADMIN ${stamp}] ${alasan}`;
    const keterangan = [d.keterangan || '', note].filter(Boolean).join('\n');
    const updated = await db.query(
      `UPDATE pengiriman SET keterangan = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [keterangan, d.id]
    );

    await logAudit({
      tipe: 'transaksi', aksi: 'koreksi', target: `Pengiriman - ${d.spj_id || d.id}`, req,
      refType: 'pengiriman', refId: d.id, statusFrom: d.status, statusTo: d.status,
      meta: { spj_id: d.spj_id, alasan, mode: 'administratif_no_stock_change' },
      detail: { alasan, mode: 'administratif_no_stock_change', status: d.status },
    });

    res.json({ message: 'Catatan koreksi administratif disimpan (tanpa perubahan stok/status).', data: updated.rows[0] });
  } catch (e) { next(e); }
});

module.exports = router;