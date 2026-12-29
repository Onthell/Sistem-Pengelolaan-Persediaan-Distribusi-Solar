const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = Router();
router.use(requireAuth);
const viewer = requireRole('admin', 'pimpinan', 'super_admin');

/* ============================================================
   MONITORING DISTRIBUSI
   ============================================================ */
router.get('/monitoring/distribusi', viewer, async (req, res, next) => {
  try {
    const byStatus = await db.query(`
      SELECT status, COUNT(*)::int AS jumlah, COALESCE(SUM(jumlah_perintah),0) AS volume
        FROM spj WHERE status <> 'draft'
       GROUP BY status`);
    const trend = await db.query(`
      SELECT tanggal_pengiriman::date AS tanggal,
             COUNT(*)::int AS spj_count,
             COALESCE(SUM(jumlah_perintah),0) AS volume_terjadwal,
             COALESCE((SELECT SUM(l.volume_aktual) FROM loading l
                        JOIN spj s2 ON s2.id = l.spj_id
                       WHERE s2.tanggal_pengiriman = spj.tanggal_pengiriman AND l.status='selesai'),0) AS volume_terkirim
        FROM spj
       WHERE tanggal_pengiriman >= NOW()::date - INTERVAL '6 days'
       GROUP BY tanggal_pengiriman ORDER BY tanggal_pengiriman`);
    const { rows: permintaanPending } = await db.query(
      `SELECT COUNT(*)::int AS jumlah, COALESCE(SUM(jumlah),0) AS volume FROM permintaan WHERE status IN ('baru','diproses','dijadwalkan','stok_cukup','stok_kurang')`);
    res.json({
      byStatus: byStatus.rows,
      trend: trend.rows,
      permintaanPending: permintaanPending[0],
    });
  } catch (e) { next(e); }
});

/* ============================================================
   MONITORING ARMADA
   ============================================================ */
router.get('/monitoring/armada', viewer, async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT t.id, t.kode_truk, t.nomor_polisi, t.kapasitas, t.status AS truk_status,
              (SELECT COUNT(DISTINCT k.id) FROM spj k JOIN spj_truk st ON st.spj_id = k.id WHERE st.truk_id = t.id AND k.status NOT IN ('draft','dibatalkan'))::int AS total_spj,
              (SELECT COALESCE(SUM(k.jumlah_perintah),0) FROM spj k JOIN spj_truk st ON st.spj_id = k.id WHERE st.truk_id = t.id AND k.status NOT IN ('draft','dibatalkan')) AS total_volume,
              (SELECT k.status FROM spj k JOIN spj_truk st ON st.spj_id = k.id WHERE st.truk_id = t.id AND k.status <> 'draft' ORDER BY k.created_at DESC, k.id DESC LIMIT 1) AS spj_kini
        FROM truk t
       WHERE t.is_active
       ORDER BY t.kode_truk NULLS LAST, t.nomor_polisi`);
    res.json({ data: rows });
  } catch (e) { next(e); }
});

/** Riwayat No. SPJ yang pernah diterima satu truk (seluruh periode, kecuali draft). */
router.get('/monitoring/armada/riwayat', viewer, async (req, res, next) => {
  try {
    const UUID_RE_T = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const id = String(req.query.id || req.query.truk_id || '').trim();
    if (!UUID_RE_T.test(id)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'ID truk tidak valid.' });
    }
    const master = await db.query(
      'SELECT id, kode_truk, nomor_polisi, kapasitas, status FROM truk WHERE id = $1', [id]
    );
    if (!master.rows[0]) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Truk tidak ditemukan.' });
    }
    const perPageRaw = Number.parseInt(req.query.per_page, 10);
    const pageRaw = Number.parseInt(req.query.page, 10);
    const perPage = Number.isFinite(perPageRaw) ? Math.min(100, Math.max(5, perPageRaw)) : 10;
    const countRes = await db.query(
      `SELECT COUNT(*)::int AS total_tugas, COUNT(DISTINCT st.spj_id)::int AS total_spj
         FROM spj_truk st
         JOIN spj s ON s.id = st.spj_id
        WHERE st.truk_id = $1 AND s.status <> 'draft'`, [id]
    );
    const totalTugas = countRes.rows[0]?.total_tugas || 0;
    const totalSpj = countRes.rows[0]?.total_spj || 0;
    const totalPages = Math.max(1, Math.ceil(totalTugas / perPage));
    const page = Number.isFinite(pageRaw) ? Math.min(totalPages, Math.max(1, pageRaw)) : 1;
    const { rows } = await db.query(`
      SELECT st.id AS spj_truk_id, st.spj_id, st.truk_id, st.supir_id, st.kernet_id,
             st.kernet_usulan_id, st.kernet_dipilih_at,
             st.kernet_bukti_keberangkatan_url, st.kernet_bukti_at,
             s.nomor, s.tanggal_pengiriman, s.jam_mulai, s.status AS spj_status,
             c.nama AS customer, COALESCE(lc.nama, s.alamat) AS tujuan,
             t.nomor_polisi, t.kode_truk AS truk_kode,
             sp2.nama AS supir, sp2.telepon AS supir_telepon,
             k.nama AS kernet, k.telepon AS kernet_telepon,
             ku.nama AS kernet_usulan,
             COALESCE(d.status::text, 'belum_berangkat') AS pengiriman_status,
             d.waktu_berangkat, d.waktu_tiba
        FROM spj_truk st
        JOIN spj s ON s.id = st.spj_id
        LEFT JOIN truk t ON t.id = st.truk_id
        LEFT JOIN supir sp2 ON sp2.id = st.supir_id
        LEFT JOIN kernet k ON k.id = st.kernet_id
        LEFT JOIN kernet ku ON ku.id = st.kernet_usulan_id
        LEFT JOIN customers c ON c.id = s.customer_id
        LEFT JOIN lokasi_customer lc ON lc.id = s.lokasi_id
        LEFT JOIN LATERAL (
          SELECT dr.status, dr.waktu_berangkat, dr.waktu_tiba
            FROM pengiriman dr
           WHERE dr.spj_id = s.id AND dr.status <> 'dibatalkan'
           ORDER BY dr.created_at DESC
           LIMIT 1
        ) d ON true
       WHERE st.truk_id = $1
         AND s.status <> 'draft'
       ORDER BY s.tanggal_pengiriman DESC, s.created_at DESC
       LIMIT $2 OFFSET $3`, [id, perPage, (page - 1) * perPage]);
    const data = rows.map((r) => {
      const penanda = derivePenanda(r);
      return { ...r, penanda, penanda_label: PENANDA_LABEL[penanda] || penanda };
    });
    res.json({
      truk: master.rows[0],
      total_spj: totalSpj,
      total_tugas: totalTugas,
      page,
      per_page: perPage,
      total_pages: totalPages,
      data,
    });
  } catch (e) { next(e); }
});

/* ============================================================
   MONITORING TANGKI (alias monitoring stok)
   ============================================================ */
router.get('/monitoring/tangki', viewer, async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT t.*, ts.nama AS jenis_solar, j.nama AS jetty,
             ROUND((t.stok_saat_ini / NULLIF(t.kapasitas,0)) * 100, 1) AS percentage
        FROM tangki t
        LEFT JOIN jenis_solar ts ON ts.id = t.jenis_solar_id
        LEFT JOIN jetties j ON j.id = t.jetty_id
       WHERE t.is_active ORDER BY t.kode`);
    res.json({ data: rows });
  } catch (e) { next(e); }
});

/* ============================================================
   LAPORAN
   ============================================================ */
router.get('/laporan/persediaan', viewer, async (req, res, next) => {
  try {
    const { tanggal_awal, tanggal_akhir, tangki_id } = req.query;
    const conds = [];
    const params = [];
    if (tanggal_awal) { conds.push(`sm.tanggal::date >= $${params.length + 1}`); params.push(tanggal_awal); }
    if (tanggal_akhir) { conds.push(`sm.tanggal::date <= $${params.length + 1}`); params.push(tanggal_akhir); }
    if (tangki_id) { conds.push(`sm.tangki_id = $${params.length + 1}`); params.push(tangki_id); }
    const where = conds.length ? ' WHERE ' + conds.join(' AND ') : '';
    const { rows } = await db.query(`
      SELECT sm.id, sm.tanggal, t.kode AS tangki, ts.nama AS jenis_solar,
             sm.jenis, sm.jumlah, sm.saldo_sebelum, sm.saldo_sesudah,
             ld.spj_id AS loading_spj_id, s.nomor AS spj_nomor, c.nama AS customer, COALESCE(lc.nama, s.alamat, pm.alamat, j.nama) AS lokasi,
             tr.kode_truk AS truk_kode, tr.nomor_polisi AS truk_nopol,
             pn.nomor AS penerimaan_nomor, sup.nama AS supplier,
             pn.asal_kapal, pn.nama_pemilik_kapal, pn.sumber_penerimaan,
             kc.nama AS kapten_nama, tp.unit AS tugas_unit,
             sm.referensi_tipe, sm.referensi_id, sm.keterangan
        FROM stok_mutasi sm
        JOIN tangki t ON t.id = sm.tangki_id
        LEFT JOIN jetties j ON j.id = t.jetty_id
        LEFT JOIN jenis_solar ts ON ts.id = t.jenis_solar_id
        LEFT JOIN loading ld ON ld.id = sm.referensi_id AND sm.referensi_tipe = 'loading'
        LEFT JOIN spj s ON s.id = ld.spj_id
        LEFT JOIN permintaan pm ON pm.id = s.permintaan_id
        LEFT JOIN customers c ON c.id = s.customer_id
        LEFT JOIN lokasi_customer lc ON lc.id = COALESCE(s.lokasi_id, pm.lokasi_id)
        LEFT JOIN truk tr ON tr.id = COALESCE(ld.truk_id, s.truk_id)
        LEFT JOIN penerimaan pn ON pn.id = sm.referensi_id AND sm.referensi_tipe = 'penerimaan'
        LEFT JOIN suppliers sup ON sup.id = pn.supplier_id
        LEFT JOIN users kc ON kc.id = pn.kapten_id
        LEFT JOIN tugas_pengambilan tp ON tp.id = pn.tugas_pengambilan_id
        ${where}
       ORDER BY sm.tanggal DESC LIMIT 1000`, params);
    const masuk = rows.filter((r) => r.jenis === 'masuk').reduce((a, r) => a + Number(r.jumlah), 0);
    const keluar = rows.filter((r) => r.jenis === 'keluar').reduce((a, r) => a + Number(r.jumlah), 0);
    res.json({ ringkasan: { masuk, keluar, saldo_akhir: masuk - keluar }, data: rows, total: rows.length });
  } catch (e) { next(e); }
});

router.get('/laporan/pembelian', viewer, async (req, res, next) => {
  try {
    const { tanggal_awal, tanggal_akhir, status, q } = req.query;
    const { rows } = await db.query(`
      SELECT p.nomor, p.tanggal, sup.nama AS supplier, js.nama AS jenis_solar,
             t.kode AS tangki, p.jumlah, p.nomor_dokumen, p.status, p.confirmed_at, p.bukti_pembelian
        FROM penerimaan p
        LEFT JOIN suppliers sup ON sup.id = p.supplier_id
        LEFT JOIN jenis_solar js ON js.id = p.jenis_solar_id
        LEFT JOIN tangki t ON t.id = p.tangki_id
       WHERE ($1::date IS NULL OR p.tanggal >= $1)
         AND ($2::date IS NULL OR p.tanggal <= $2)
         AND ($3::text IS NULL OR p.status::text = $3)
         AND ($4::text IS NULL OR (p.nomor ILIKE '%' || $4 || '%' OR sup.nama ILIKE '%' || $4 || '%' OR js.nama ILIKE '%' || $4 || '%'))
       ORDER BY p.tanggal DESC LIMIT 500`, [tanggal_awal || null, tanggal_akhir || null, status || null, q || null]);
    const total = rows.filter((r) => r.status === 'tervalidasi').reduce((a, r) => a + Number(r.jumlah), 0);
    res.json({ ringkasan: { total_pembelian: total, jumlah_transaksi: rows.length }, data: rows, total: rows.length });
  } catch (e) { next(e); }
});

router.get('/laporan/penjualan', viewer, async (req, res, next) => {
  try {
    const { tanggal_awal, tanggal_akhir } = req.query;
    const { rows } = await db.query(`
      SELECT s.nomor AS spj_nomor, s.tanggal_pengiriman AS tanggal, c.nama AS customer,
             js.nama AS jenis_solar, s.jumlah_perintah,
             COALESCE(pg.jumlah_terkirim, lg.volume_terkirim, 0) AS jumlah_terkirim,
             s.status
        FROM spj s
        JOIN customers c ON c.id = s.customer_id
        LEFT JOIN jenis_solar js ON js.id = s.jenis_solar_id
        LEFT JOIN LATERAL (
          SELECT SUM(COALESCE(d.jumlah_diterima, 0)) AS jumlah_terkirim
            FROM pengiriman d WHERE d.spj_id = s.id
        ) pg ON true
        LEFT JOIN LATERAL (
          SELECT SUM(COALESCE(l.volume_aktual, 0)) AS volume_terkirim
            FROM loading l WHERE l.spj_id = s.id AND l.status = 'selesai'
        ) lg ON true
       WHERE s.status <> 'draft'
         AND ($1::date IS NULL OR s.tanggal_pengiriman >= $1)
         AND ($2::date IS NULL OR s.tanggal_pengiriman <= $2)
       ORDER BY s.tanggal_pengiriman DESC LIMIT 500`, [tanggal_awal || null, tanggal_akhir || null]);
    const totalTerkirim = rows.reduce((a, r) => a + Number(r.jumlah_terkirim || 0), 0);
    res.json({ ringkasan: { total_terkirim: totalTerkirim, jumlah_spj: rows.length }, data: rows, total: rows.length });
  } catch (e) { next(e); }
});

router.get('/laporan/penjualan-distribusi', viewer, async (req, res, next) => {
  try {
    const { tanggal_awal, tanggal_akhir, q, status } = req.query;
    const { rows } = await db.query(`
      SELECT sp.nomor AS spj_nomor, sp.tanggal_pengiriman AS tanggal, c.nama AS customer,
             js.nama AS jenis_solar,
             COALESCE(
               (SELECT string_agg(x.nomor_polisi, ', ' ORDER BY x.nomor_polisi)
                  FROM (SELECT DISTINCT tr2.nomor_polisi FROM spj_truk st JOIN truk tr2 ON tr2.id = st.truk_id WHERE st.spj_id = sp.id) x),
               tr.nomor_polisi
             ) AS truk,
             COALESCE(
               (SELECT string_agg(x.nama, ', ' ORDER BY x.nama)
                  FROM (SELECT DISTINCT sup2.nama FROM spj_truk st JOIN supir sup2 ON sup2.id = st.supir_id WHERE st.spj_id = sp.id) x),
               sup.nama
             ) AS supir,
             sp.jumlah_perintah,
             COALESCE(pg.jumlah_diterima, lg.volume_terkirim, 0) AS jumlah_diterima,
             sp.status
        FROM spj sp
        JOIN customers c ON c.id = sp.customer_id
        LEFT JOIN jenis_solar js ON js.id = sp.jenis_solar_id
        LEFT JOIN truk tr ON tr.id = sp.truk_id
        LEFT JOIN supir sup ON sup.id = sp.supir_id
        LEFT JOIN LATERAL (
          SELECT SUM(COALESCE(d.jumlah_diterima,0)) AS jumlah_diterima
            FROM pengiriman d WHERE d.spj_id = sp.id
        ) pg ON true
        LEFT JOIN LATERAL (
          SELECT SUM(COALESCE(l.volume_aktual, 0)) AS volume_terkirim
            FROM loading l WHERE l.spj_id = sp.id AND l.status = 'selesai'
        ) lg ON true
       WHERE sp.status <> 'draft'
         AND ($1::date IS NULL OR sp.tanggal_pengiriman >= $1)
         AND ($2::date IS NULL OR sp.tanggal_pengiriman <= $2)
         AND ($3::text IS NULL OR sp.status::text = $3)
         AND ($4::text IS NULL OR (
           sp.nomor ILIKE '%' || $4 || '%' OR c.nama ILIKE '%' || $4 || '%' OR
           js.nama ILIKE '%' || $4 || '%' OR tr.nomor_polisi ILIKE '%' || $4 || '%' OR sup.nama ILIKE '%' || $4 || '%'
         ))
       ORDER BY sp.tanggal_pengiriman DESC LIMIT 500`, [tanggal_awal || null, tanggal_akhir || null, status || null, q || null]);
    const selesai = rows.filter((r) => r.status === 'selesai').length;
    const berjalan = rows.filter((r) => !['selesai', 'dibatalkan'].includes(r.status)).length;
    const totalVolume = rows.reduce((a, r) => a + Number(r.jumlah_diterima || 0), 0);
    res.json({ ringkasan: { selesai, berjalan, total_volume: totalVolume, jumlah_spj: rows.length }, data: rows, total: rows.length });
  } catch (e) { next(e); }
});

router.get('/laporan/distribusi', viewer, async (req, res, next) => {
  try {
    const { tanggal_awal, tanggal_akhir } = req.query;
    const { rows } = await db.query(`
      SELECT sp.nomor AS spj_nomor, sp.tanggal_pengiriman AS tanggal, c.nama AS customer,
             js.nama AS jenis_solar,
             COALESCE(
               (SELECT string_agg(x.nomor_polisi, ', ' ORDER BY x.nomor_polisi)
                  FROM (SELECT DISTINCT tr2.nomor_polisi FROM spj_truk st JOIN truk tr2 ON tr2.id = st.truk_id WHERE st.spj_id = sp.id) x),
               tr.nomor_polisi
             ) AS truk,
             COALESCE(
               (SELECT string_agg(x.nama, ', ' ORDER BY x.nama)
                  FROM (SELECT DISTINCT sup2.nama FROM spj_truk st JOIN supir sup2 ON sup2.id = st.supir_id WHERE st.spj_id = sp.id) x),
               sup.nama
             ) AS supir,
             sp.jumlah_perintah, COALESCE(pg.jumlah_diterima,0) AS jumlah_diterima,
             sp.status
        FROM spj sp
        JOIN customers c ON c.id = sp.customer_id
        LEFT JOIN jenis_solar js ON js.id = sp.jenis_solar_id
        LEFT JOIN truk tr ON tr.id = sp.truk_id
        LEFT JOIN supir sup ON sup.id = sp.supir_id
        LEFT JOIN LATERAL (
          SELECT SUM(COALESCE(d.jumlah_diterima,0)) AS jumlah_diterima
            FROM pengiriman d WHERE d.spj_id = sp.id
        ) pg ON true
       WHERE sp.status <> 'draft'
         AND ($1::date IS NULL OR sp.tanggal_pengiriman >= $1)
         AND ($2::date IS NULL OR sp.tanggal_pengiriman <= $2)
       ORDER BY sp.tanggal_pengiriman DESC LIMIT 500`, [tanggal_awal || null, tanggal_akhir || null]);
    const selesai = rows.filter((r) => r.status === 'selesai').length;
    const berjalan = rows.filter((r) => !['selesai', 'dibatalkan'].includes(r.status)).length;
    res.json({ ringkasan: { selesai, berjalan, total_volume: rows.reduce((a, r) => a + Number(r.jumlah_diterima || 0), 0) }, data: rows, total: rows.length });
  } catch (e) { next(e); }
});

router.get('/laporan/selisih-volume', viewer, async (req, res, next) => {
  try {
    const { tanggal_awal, tanggal_akhir, jenis } = req.query;
    const a = tanggal_awal || null;
    const z = tanggal_akhir || null;
    const rows = [];

    if (!jenis || jenis === 'loading') {
      const { rows: r } = await db.query(`
        SELECT 'loading' AS jenis, l.id, l.created_at AS tanggal, sp.nomor AS spj_nomor, c.nama AS customer,
               tr.nomor_polisi AS truk, t.kode AS tangki,
               l.volume_diminta, l.volume_aktual, NULL::numeric AS jumlah_diterima,
               l.selisih_volume, l.selisih_status, l.selisih_alasan, l.selisih_bukti_url
          FROM loading l
          JOIN spj sp ON sp.id = l.spj_id
          LEFT JOIN customers c ON c.id = sp.customer_id
          LEFT JOIN truk tr ON tr.id = l.truk_id
          LEFT JOIN tangki t ON t.id = l.tangki_id
         WHERE l.status = 'selesai' AND l.selisih_volume IS NOT NULL
           AND ($1::date IS NULL OR l.created_at::date >= $1)
           AND ($2::date IS NULL OR l.created_at::date <= $2)
         ORDER BY l.created_at DESC LIMIT 500`, [a, z]);
      rows.push(...r);
    }
    if (!jenis || jenis === 'pengiriman') {
      const { rows: r } = await db.query(`
        SELECT 'pengiriman' AS jenis, d.id, COALESCE(d.waktu_tiba, d.updated_at) AS tanggal, sp.nomor AS spj_nomor, c.nama AS customer,
               tr.nomor_polisi AS truk, NULL AS tangki,
               sp.jumlah_perintah AS volume_diminta, d.volume_acuan AS volume_aktual, d.jumlah_diterima,
               d.selisih_volume, d.selisih_status, d.selisih_alasan, d.selisih_bukti_url
          FROM pengiriman d
          JOIN spj sp ON sp.id = d.spj_id
          LEFT JOIN customers c ON c.id = sp.customer_id
          LEFT JOIN LATERAL (
            SELECT truk_id FROM loading
             WHERE spj_id = d.spj_id AND (supir_id = d.supir_id OR truk_id IS NOT NULL)
             ORDER BY (supir_id = d.supir_id) DESC, completed_at DESC NULLS LAST, created_at DESC LIMIT 1
          ) ld ON true
          LEFT JOIN truk tr ON tr.id = ld.truk_id
         WHERE d.status IN ('tiba','selesai') AND d.selisih_volume IS NOT NULL
           AND ($1::date IS NULL OR COALESCE(d.waktu_tiba,d.updated_at)::date >= $1)
           AND ($2::date IS NULL OR COALESCE(d.waktu_tiba,d.updated_at)::date <= $2)
         ORDER BY COALESCE(d.waktu_tiba,d.updated_at) DESC LIMIT 500`, [a, z]);
      rows.push(...r);
    }

    rows.sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal));
    const ringkasan = {
      total_kasus: rows.length,
      perlu_penjelasan: rows.filter((r) => r.selisih_status === 'perlu_penjelasan').length,
      total_loss: rows.filter((r) => Number(r.selisih_volume) < 0).reduce((s, r) => s + Number(r.selisih_volume || 0), 0),
      total_gain: rows.filter((r) => Number(r.selisih_volume) > 0).reduce((s, r) => s + Number(r.selisih_volume || 0), 0),
    };
    res.json({ ringkasan, data: rows, total: rows.length });
  } catch (e) { next(e); }
});

router.get('/reorder/saran', viewer, async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT t.id, t.kode, t.kapasitas, t.stok_saat_ini, t.batas_minimum, t.status,
             j.nama AS jetty, js.nama AS jenis_solar,
             GREATEST(t.kapasitas - t.stok_saat_ini, 0) AS qty_saran,
             CASE
               WHEN t.stok_saat_ini = 0 THEN 'kritis'
               WHEN t.stok_saat_ini <= t.batas_minimum AND t.stok_saat_ini > 0 THEN 'perlu_pemesanan'
               ELSE 'aman'
             END AS status_reorder
        FROM tangki t
        LEFT JOIN jetties j ON j.id = t.jetty_id
        LEFT JOIN jenis_solar js ON js.id = t.jenis_solar_id
       WHERE COALESCE(t.is_active, true) = true
       ORDER BY
         CASE
           WHEN t.stok_saat_ini = 0 THEN 0
           WHEN t.stok_saat_ini <= t.batas_minimum THEN 1
           ELSE 2
         END, t.kode`);
    const ringkasan = {
      total_tangki: rows.length,
      perlu_reorder: rows.filter((r) => r.status_reorder !== 'aman').length,
      kritis: rows.filter((r) => r.status_reorder === 'kritis').length,
    };
    res.json({ data: rows, ringkasan });
  } catch (e) { next(e); }
});

router.get('/dokumen', viewer, async (req, res, next) => {
  try {
    const { jenis, ref_type, tanggal_awal, tanggal_akhir, search } = req.query;
    const a = tanggal_awal || null;
    const z = tanggal_akhir || null;
    const s = search ? `%${search}%` : null;

    const params = [a, z];
    let condIdx = 3;
    const extra = [];
    if (jenis) { extra.push(`jenis_dokumen = $${condIdx++}`); params.push(jenis); }
    if (ref_type) { extra.push(`ref_type = $${condIdx++}`); params.push(ref_type); }
    if (s) { extra.push(`(ref_nomor ILIKE $${condIdx++} OR url ILIKE $${condIdx++})`); params.push(s, s); }
    const where = extra.length ? ' AND ' + extra.join(' AND ') : '';

    const { rows } = await db.query(`
      WITH src AS (
        SELECT l.id, 'bukti_loading' AS jenis_dokumen, 'loading' AS ref_type, l.id AS ref_id,
               sp.nomor AS ref_nomor, l.bukti_url AS url, l.created_at AS tgl,
               COALESCE(ul.nama, l.jetty_user_id::text) AS uploader
          FROM loading l
          JOIN spj sp ON sp.id = l.spj_id
          LEFT JOIN users ul ON ul.id = l.jetty_user_id
         WHERE l.bukti_url IS NOT NULL
        UNION ALL
        SELECT d.id, 'bukti_surat_jalan' AS jenis_dokumen, 'pengiriman' AS ref_type, d.id AS ref_id,
               sp.nomor AS ref_nomor, d.bukti_surat_jalan AS url, d.created_at AS tgl,
               COALESCE(ud.nama, d.supir_id::text) AS uploader
          FROM pengiriman d
          JOIN spj sp ON sp.id = d.spj_id
          LEFT JOIN supir sr ON sr.id = d.supir_id
          LEFT JOIN users ud ON ud.id = sr.user_id
         WHERE d.bukti_surat_jalan IS NOT NULL
        UNION ALL
        SELECT d.id, 'bukti_tanda_terima' AS jenis_dokumen, 'pengiriman' AS ref_type, d.id AS ref_id,
               sp.nomor AS ref_nomor, d.bukti_tanda_terima AS url, d.created_at AS tgl,
               COALESCE(ud.nama, d.supir_id::text) AS uploader
          FROM pengiriman d
          JOIN spj sp ON sp.id = d.spj_id
          LEFT JOIN supir sr ON sr.id = d.supir_id
          LEFT JOIN users ud ON ud.id = sr.user_id
         WHERE d.bukti_tanda_terima IS NOT NULL
        UNION ALL
        SELECT l.id, 'bukti_selisih_loading' AS jenis_dokumen, 'loading' AS ref_type, l.id AS ref_id,
               sp.nomor AS ref_nomor, l.selisih_bukti_url AS url, COALESCE(l.completed_at, l.created_at) AS tgl,
               COALESCE(ul.nama, l.jetty_user_id::text) AS uploader
          FROM loading l
          JOIN spj sp ON sp.id = l.spj_id
          LEFT JOIN users ul ON ul.id = l.jetty_user_id
         WHERE l.selisih_bukti_url IS NOT NULL AND l.selisih_bukti_url IS DISTINCT FROM l.bukti_url
        UNION ALL
        SELECT d.id, 'bukti_selisih_pengiriman' AS jenis_dokumen, 'pengiriman' AS ref_type, d.id AS ref_id,
               sp.nomor AS ref_nomor, d.selisih_bukti_url AS url, d.updated_at AS tgl,
               COALESCE(ud.nama, d.supir_id::text) AS uploader
          FROM pengiriman d
          JOIN spj sp ON sp.id = d.spj_id
          LEFT JOIN supir sr ON sr.id = d.supir_id
          LEFT JOIN users ud ON ud.id = sr.user_id
         WHERE d.selisih_bukti_url IS NOT NULL AND d.selisih_bukti_url IS DISTINCT FROM d.bukti_tanda_terima AND d.selisih_bukti_url IS DISTINCT FROM d.bukti_surat_jalan
      )
      SELECT * FROM src
       WHERE ($1::date IS NULL OR tgl::date >= $1) AND ($2::date IS NULL OR tgl::date <= $2)${where}
      ORDER BY tgl DESC NULLS LAST LIMIT 500`, params);
    res.json({ data: rows, total: rows.length });
  } catch (e) { next(e); }
});

/**
 * GET /laporan/rekap?tipe=persediaan|pembelian|penjualan|distribusi&tanggal_awal=&tanggal_akhir=
 * Ringkasan (tanpa baris data) untuk keperluan headless / integrasi.
 */
router.get('/laporan/rekap', viewer, async (req, res, next) => {
  try {
    const { tipe, tanggal_awal, tanggal_akhir } = req.query;
    const a = tanggal_awal || null;
    const z = tanggal_akhir || null;
    if (tipe === 'persediaan') {
      const { rows } = await db.query(`
        SELECT COALESCE(SUM(sm.jumlah) FILTER (WHERE sm.jenis='masuk'),0) AS masuk,
               COALESCE(SUM(sm.jumlah) FILTER (WHERE sm.jenis='keluar'),0) AS keluar
          FROM stok_mutasi sm
         WHERE ($1::date IS NULL OR sm.tanggal::date >= $1)
           AND ($2::date IS NULL OR sm.tanggal::date <= $2)`, [a, z]);
      const { masuk, keluar } = rows[0];
      return res.json({ tipe, ringkasan: { masuk: Number(masuk), keluar: Number(keluar), saldo_akhir: Number(masuk) - Number(keluar) } });
    }
    if (tipe === 'pembelian') {
      const { rows } = await db.query(`
        SELECT COALESCE(SUM(p.jumlah) FILTER (WHERE p.status='tervalidasi'),0) AS total_pembelian,
               COUNT(*)::int AS jumlah_transaksi
          FROM penerimaan p
         WHERE ($1::date IS NULL OR p.tanggal >= $1)
           AND ($2::date IS NULL OR p.tanggal <= $2)`, [a, z]);
      return res.json({ tipe, ringkasan: { total_pembelian: Number(rows[0].total_pembelian), jumlah_transaksi: rows[0].jumlah_transaksi } });
    }
    if (tipe === 'penjualan') {
      const { rows } = await db.query(`
        SELECT COALESCE(SUM(COALESCE(pg.jumlah_diterima, lg.volume_terkirim, 0)),0) AS total_terkirim,
               COUNT(*)::int AS jumlah_spj
          FROM spj s
          LEFT JOIN LATERAL (
            SELECT SUM(COALESCE(d.jumlah_diterima,0)) AS jumlah_diterima
              FROM pengiriman d WHERE d.spj_id = s.id
          ) pg ON true
          LEFT JOIN LATERAL (
            SELECT SUM(COALESCE(l.volume_aktual, 0)) AS volume_terkirim
              FROM loading l WHERE l.spj_id = s.id AND l.status = 'selesai'
          ) lg ON true
         WHERE s.status <> 'draft'
           AND ($1::date IS NULL OR s.tanggal_pengiriman >= $1)
           AND ($2::date IS NULL OR s.tanggal_pengiriman <= $2)`, [a, z]);
      return res.json({ tipe, ringkasan: { total_terkirim: Number(rows[0].total_terkirim), jumlah_spj: rows[0].jumlah_spj } });
    }
    if (tipe === 'distribusi') {
      const { rows } = await db.query(`
        SELECT COUNT(*) FILTER (WHERE s.status='selesai')::int AS selesai,
               COUNT(*) FILTER (WHERE s.status NOT IN ('selesai','dibatalkan'))::int AS berjalan,
               COALESCE(SUM(COALESCE(pg.jumlah_diterima,0)),0) AS total_volume
          FROM spj s
          LEFT JOIN LATERAL (
            SELECT SUM(COALESCE(d.jumlah_diterima,0)) AS jumlah_diterima
              FROM pengiriman d WHERE d.spj_id = s.id
          ) pg ON true
         WHERE s.status <> 'draft'
           AND ($1::date IS NULL OR s.tanggal_pengiriman >= $1)
           AND ($2::date IS NULL OR s.tanggal_pengiriman <= $2)`, [a, z]);
      return res.json({ tipe, ringkasan: { selesai: rows[0].selesai, berjalan: rows[0].berjalan, total_volume: Number(rows[0].total_volume) } });
    }
    return res.status(400).json({ error: 'VALIDATION', message: 'tipe harus salah satu dari persediaan, pembelian, penjualan, distribusi.' });
  } catch (e) { next(e); }
});

/* ============================================================
   PETA MONITORING TRUK — pengiriman dalam perjalanan & tiba
   posisi truk = koordinat lokasi tujuan pengiriman
   ============================================================ */
router.get('/peta/truk', viewer, async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT d.id, d.status, d.waktu_berangkat, d.waktu_tiba,
             d.spj_id, s.nomor AS spj_nomor, s.tanggal_pengiriman, s.jam_mulai, s.jam_selesai,
             s.jumlah_perintah,
             tr.id AS truk_id, tr.kode_truk, tr.nomor_polisi AS truk_plat,
             sup.nama AS supir,
             c.nama AS customer, COALESCE(lc.nama, s.alamat) AS lokasi,
             lc.latitude, lc.longitude,
             js.nama AS jenis_solar
        FROM pengiriman d
        JOIN spj s ON s.id = d.spj_id
        JOIN truk tr ON tr.id = s.truk_id
        JOIN supir sup ON sup.id = d.supir_id
        LEFT JOIN customers c ON c.id = s.customer_id
        LEFT JOIN lokasi_customer lc ON lc.id = s.lokasi_id
        LEFT JOIN jenis_solar js ON js.id = s.jenis_solar_id
       WHERE d.status IN ('dalam_perjalanan','tiba')
         AND lc.latitude IS NOT NULL AND lc.longitude IS NOT NULL
       ORDER BY (d.status = 'dalam_perjalanan') DESC, d.updated_at DESC`);
    res.json({ data: rows, total: rows.length });
  } catch (e) { next(e); }
});

/* ============================================================
   MONITORING SUPIR & KERNET
   ============================================================ */
const PENANDA_LABEL = {
  belum_pilih: 'Belum pilih kernet',
  siap_cetak: 'Siap cetak',
  menunggu_bukti: 'Menunggu bukti',
  bukti_terunggah: 'Bukti terunggah',
  selesai_tanpa_bukti: 'Selesai tanpa bukti',
  selesai_tanpa_kernet: 'Selesai tanpa kernet',
  dibatalkan: 'Dibatalkan',
};
const PENANDA_PRIORITY = ['siap_cetak', 'belum_pilih', 'menunggu_bukti', 'bukti_terunggah', 'selesai_tanpa_bukti', 'selesai_tanpa_kernet', 'dibatalkan'];

function derivePenanda(row) {
  if (row.spj_status === 'dibatalkan') return 'dibatalkan';
  if (row.kernet_bukti_keberangkatan_url) return 'bukti_terunggah';
  if (row.spj_status === 'selesai') return row.kernet_id ? 'selesai_tanpa_bukti' : 'selesai_tanpa_kernet';
  if (!row.kernet_id) return 'belum_pilih';
  const berangkat = ['dalam_perjalanan', 'tiba', 'selesai'].includes(row.pengiriman_status) || ['dalam_perjalanan', 'tiba'].includes(row.spj_status);
  return berangkat ? 'menunggu_bukti' : 'siap_cetak';
}

router.get('/monitoring/supir-kernet', viewer, async (req, res, next) => {
  try {
    const isoDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
    const today = new Date();
    const defFrom = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000);
    const fmt = (d) => d.toISOString().slice(0, 10);
    const dari = isoDate(req.query.dari) || fmt(defFrom);
    const sampai = isoDate(req.query.sampai) || fmt(today);
    const search = String(req.query.search || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || '').trim();

    const { rows: rawRows } = await db.query(`
      SELECT st.id AS spj_truk_id, st.spj_id, st.truk_id, st.supir_id, st.kernet_id,
             st.kernet_usulan_id, st.kernet_dipilih_at,
             st.kernet_bukti_keberangkatan_url, st.kernet_bukti_at,
             s.nomor, s.tanggal_pengiriman, s.jam_mulai, s.status AS spj_status,
             s.is_self_pickup, s.jumlah_perintah, s.alamat,
             c.nama AS customer, COALESCE(lc.nama, s.alamat) AS tujuan,
             js.nama AS jenis_solar,
             t.nomor_polisi, t.kode_truk AS truk_kode,
             sp2.nama AS supir, sp2.telepon AS supir_telepon,
             k.nama AS kernet, k.telepon AS kernet_telepon,
             ku.nama AS kernet_usulan,
             COALESCE(d.status::text, 'belum_berangkat') AS pengiriman_status,
             d.waktu_berangkat, d.waktu_tiba
        FROM spj_truk st
        JOIN spj s ON s.id = st.spj_id
        LEFT JOIN truk t ON t.id = st.truk_id
        LEFT JOIN supir sp2 ON sp2.id = st.supir_id
        LEFT JOIN kernet k ON k.id = st.kernet_id
        LEFT JOIN kernet ku ON ku.id = st.kernet_usulan_id
        LEFT JOIN customers c ON c.id = s.customer_id
        LEFT JOIN lokasi_customer lc ON lc.id = s.lokasi_id
        LEFT JOIN jenis_solar js ON js.id = s.jenis_solar_id
        LEFT JOIN LATERAL (
          SELECT dr.status, dr.waktu_berangkat, dr.waktu_tiba
            FROM pengiriman dr
           WHERE dr.spj_id = s.id AND dr.status <> 'dibatalkan'
           ORDER BY dr.created_at DESC
           LIMIT 1
        ) d ON true
       WHERE s.tanggal_pengiriman >= $1::date
         AND s.tanggal_pengiriman <= $2::date
         AND s.status <> 'draft'
       ORDER BY s.tanggal_pengiriman DESC, s.created_at DESC, t.nomor_polisi`, [dari, sampai]);

    const rows = rawRows.map((r) => {
      const penanda = derivePenanda(r);
      return { ...r, penanda, penanda_label: PENANDA_LABEL[penanda] || penanda, berangkat: ['dalam_perjalanan', 'tiba', 'selesai'].includes(r.pengiriman_status) };
    });

    // Ringkasan (berdasarkan periode)
    const spjIds = new Set(rows.map((r) => r.spj_id));
    const ringkasan = {
      total_spj: spjIds.size,
      total_truk: rows.length,
      spj_dengan_kernet: new Set(rows.filter((r) => r.kernet_id).map((r) => r.spj_id)).size,
      spj_belum_pilih: new Set(rows.filter((r) => r.penanda === 'belum_pilih').map((r) => r.spj_id)).size,
      siap_cetak: rows.filter((r) => r.penanda === 'siap_cetak').length,
      menunggu_bukti: rows.filter((r) => r.penanda === 'menunggu_bukti').length,
      bukti_terunggah: rows.filter((r) => r.penanda === 'bukti_terunggah').length,
      selesai_tanpa_bukti: rows.filter((r) => r.penanda === 'selesai_tanpa_bukti').length,
      selesai_tanpa_kernet: rows.filter((r) => r.penanda === 'selesai_tanpa_kernet').length,
      dibatalkan: rows.filter((r) => r.penanda === 'dibatalkan').length,
    };

    // Kinerja Supir
    const supirMap = new Map();
    for (const r of rows) {
      const key = r.supir_id || `nama:${r.supir || '-'}`;
      if (!supirMap.has(key)) {
        supirMap.set(key, {
          supir_id: r.supir_id, nama: r.supir || '-', telepon: r.supir_telepon || null,
          total_tugas: 0, selesai: 0, berjalan: 0, belum_berangkat: 0, dibatalkan: 0,
          dengan_kernet: 0, bukti_terunggah: 0, tanpa_bukti: 0,
        });
      }
      const st = supirMap.get(key);
      if (r.spj_status === 'dibatalkan') { st.dibatalkan += 1; continue; }
      st.total_tugas += 1;
      if (r.spj_status === 'selesai') st.selesai += 1;
      else if (['dalam_perjalanan', 'tiba'].includes(r.spj_status) || r.berangkat) st.berjalan += 1;
      else st.belum_berangkat += 1;
      if (r.kernet_id) st.dengan_kernet += 1;
      if (r.kernet_bukti_keberangkatan_url) st.bukti_terunggah += 1;
      else if (r.spj_status === 'selesai' && r.kernet_id) st.tanpa_bukti += 1;
    }
    const { rows: supirMaster } = await db.query(
      `SELECT id, nama, telepon FROM supir WHERE is_active ORDER BY nama`
    );
    for (const sm of supirMaster) {
      if (!supirMap.has(sm.id)) {
        supirMap.set(sm.id, {
          supir_id: sm.id, nama: sm.nama, telepon: sm.telepon || null,
          total_tugas: 0, selesai: 0, berjalan: 0, belum_berangkat: 0, dibatalkan: 0,
          dengan_kernet: 0, bukti_terunggah: 0, tanpa_bukti: 0,
        });
      }
    }
    const supir = [...supirMap.values()].sort((a, b) => (b.total_tugas - a.total_tugas) || a.nama.localeCompare(b.nama));

    // Kinerja Kernet
    const kernetMap = new Map();
    for (const r of rows) {
      if (!r.kernet_id) continue;
      if (!kernetMap.has(r.kernet_id)) {
        kernetMap.set(r.kernet_id, {
          kernet_id: r.kernet_id, nama: r.kernet || '-', telepon: r.kernet_telepon || null,
          total_tugas: 0, aktif: 0, selesai: 0, dibatalkan: 0,
          bukti_terunggah: 0, belum_bukti: 0, selesai_tanpa_bukti: 0, terakhir_ditugaskan: null,
        });
      }
      const kt = kernetMap.get(r.kernet_id);
      if (r.kernet_dipilih_at && (!kt.terakhir_ditugaskan || String(r.kernet_dipilih_at) > String(kt.terakhir_ditugaskan))) {
        kt.terakhir_ditugaskan = r.kernet_dipilih_at;
      }
      if (r.spj_status === 'dibatalkan') { kt.dibatalkan += 1; continue; }
      kt.total_tugas += 1;
      if (r.spj_status === 'selesai') kt.selesai += 1; else kt.aktif += 1;
      if (r.kernet_bukti_keberangkatan_url) kt.bukti_terunggah += 1;
      else {
        kt.belum_bukti += 1;
        if (r.spj_status === 'selesai') kt.selesai_tanpa_bukti += 1;
      }
    }
    const { rows: kernetMaster } = await db.query(`
      SELECT k.id, k.nama, k.telepon, k.is_active, k.user_id, u.username, u.is_active AS akun_active
        FROM kernet k
        LEFT JOIN users u ON u.id = k.user_id
       ORDER BY k.nama`);
    const kernet = kernetMaster.map((km) => {
      const stat = kernetMap.get(km.id) || {
        total_tugas: 0, aktif: 0, selesai: 0, dibatalkan: 0,
        bukti_terunggah: 0, belum_bukti: 0, selesai_tanpa_bukti: 0, terakhir_ditugaskan: null,
      };
      return {
        kernet_id: km.id, nama: km.nama, telepon: km.telepon || null,
        aktif_master: km.is_active, punya_akun: !!km.user_id && km.akun_active === true, username: km.username || null,
        ...stat,
      };
    }).filter((k) => k.total_tugas > 0 || k.punya_akun || k.aktif_master)
      .sort((a, b) => (b.total_tugas - a.total_tugas) || a.nama.localeCompare(b.nama));

    // Pantauan per SPJ (grup truk)
    let filteredRows = rows;
    if (search) {
      filteredRows = filteredRows.filter((r) => {
        const hay = [r.nomor, r.customer, r.tujuan, r.supir, r.kernet, r.kernet_usulan, r.nomor_polisi, r.truk_kode]
          .filter(Boolean).join(' ').toLowerCase();
        return hay.includes(search);
      });
    }
    const spjMap = new Map();
    for (const r of filteredRows) {
      if (!spjMap.has(r.spj_id)) {
        spjMap.set(r.spj_id, {
          spj_id: r.spj_id, nomor: r.nomor, tanggal_pengiriman: r.tanggal_pengiriman,
          jam_mulai: r.jam_mulai, status: r.spj_status, customer: r.customer,
          tujuan: r.tujuan, jumlah_perintah: r.jumlah_perintah, jenis_solar: r.jenis_solar,
          truk: [],
        });
      }
      spjMap.get(r.spj_id).truk.push({
        spj_truk_id: r.spj_truk_id, truk_id: r.truk_id, nomor_polisi: r.nomor_polisi, kode_truk: r.truk_kode,
        supir_id: r.supir_id, supir: r.supir || '-',
        kernet_id: r.kernet_id, kernet: r.kernet || null, kernet_usulan: r.kernet_usulan || null,
        kernet_dipilih_at: r.kernet_dipilih_at, kernet_bukti_keberangkatan_url: r.kernet_bukti_keberangkatan_url,
        kernet_bukti_at: r.kernet_bukti_at, pengiriman_status: r.pengiriman_status,
        waktu_berangkat: r.waktu_berangkat, waktu_tiba: r.waktu_tiba,
        penanda: r.penanda, penanda_label: r.penanda_label,
      });
    }
    let spjList = [...spjMap.values()].map((spj) => {
      const tags = spj.truk.map((t) => t.penanda);
      let utama = tags[0] || 'belum_pilih';
      for (const p of PENANDA_PRIORITY) {
        if (tags.includes(p)) { utama = p; break; }
      }
      return {
        ...spj,
        penanda_utama: utama,
        penanda_utama_label: PENANDA_LABEL[utama] || utama,
        penanda_list: [...new Set(tags.map((t) => PENANDA_LABEL[t] || t))],
        kernet_summary: [...new Set(spj.truk.map((t) => t.kernet || t.kernet_usulan).filter(Boolean))].join(', ') || null,
        supir_summary: [...new Set(spj.truk.map((t) => t.supir).filter(Boolean))].join(', ') || null,
        truk_summary: spj.truk.map((t) => t.nomor_polisi).filter(Boolean).join(', '),
      };
    });
    if (statusFilter) {
      if (statusFilter === 'bukti') spjList = spjList.filter((s) => s.truk.some((t) => t.penanda === 'bukti_terunggah'));
      else if (statusFilter === 'aktif') spjList = spjList.filter((s) => s.truk.some((t) => ['belum_pilih', 'siap_cetak', 'menunggu_bukti'].includes(t.penanda)));
      else spjList = spjList.filter((s) => s.truk.some((t) => t.penanda === statusFilter) || s.penanda_utama === statusFilter);
    }

    const spjTotal = spjList.length;
    const perPageRaw = Number.parseInt(req.query.per_page, 10);
    const pageRaw = Number.parseInt(req.query.page, 10);
    const perPage = Number.isFinite(perPageRaw) ? Math.min(100, Math.max(10, perPageRaw)) : 25;
    const totalPages = Math.max(1, Math.ceil(spjTotal / perPage));
    const page = Number.isFinite(pageRaw) ? Math.min(totalPages, Math.max(1, pageRaw)) : 1;
    const spjPage = spjList.slice((page - 1) * perPage, page * perPage);

    res.json({
      periode: { dari, sampai },
      ringkasan,
      penanda_options: Object.entries(PENANDA_LABEL).map(([value, label]) => ({ value, label })),
      supir,
      kernet,
      spj: spjPage,
      total_spj: spjTotal,
      spj_page: page,
      spj_per_page: perPage,
      spj_total_pages: totalPages,
    });
  } catch (e) { next(e); }
});

/** Riwayat No. SPJ yang pernah diterima seorang supir / kernet (seluruh periode). */
router.get('/monitoring/supir-kernet/riwayat', viewer, async (req, res, next) => {
  try {
    const UUID_RE_S = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const tipe = String(req.query.tipe || '').trim().toLowerCase();
    const id = String(req.query.id || '').trim();
    if (!['supir', 'kernet'].includes(tipe)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Tipe harus supir atau kernet.' });
    }
    if (!UUID_RE_S.test(id)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'ID tidak valid.' });
    }
    const master = tipe === 'supir'
      ? await db.query('SELECT id, nama, telepon FROM supir WHERE id = $1', [id])
      : await db.query('SELECT id, nama, telepon FROM kernet WHERE id = $1', [id]);
    if (!master.rows[0]) {
      return res.status(404).json({ error: 'NOT_FOUND', message: tipe === 'supir' ? 'Supir tidak ditemukan.' : 'Kernet tidak ditemukan.' });
    }
    const kolom = tipe === 'supir' ? 'st.supir_id' : 'st.kernet_id';
    const perPageRaw = Number.parseInt(req.query.per_page, 10);
    const pageRaw = Number.parseInt(req.query.page, 10);
    const perPage = Number.isFinite(perPageRaw) ? Math.min(100, Math.max(5, perPageRaw)) : 10;
    const countRes = await db.query(
      `SELECT COUNT(*)::int AS total_tugas, COUNT(DISTINCT st.spj_id)::int AS total_spj
         FROM spj_truk st
         JOIN spj s ON s.id = st.spj_id
        WHERE ${kolom} = $1 AND s.status <> 'draft'`, [id]
    );
    const totalTugas = countRes.rows[0]?.total_tugas || 0;
    const totalSpj = countRes.rows[0]?.total_spj || 0;
    const totalPages = Math.max(1, Math.ceil(totalTugas / perPage));
    const page = Number.isFinite(pageRaw) ? Math.min(totalPages, Math.max(1, pageRaw)) : 1;
    const { rows } = await db.query(`
      SELECT st.id AS spj_truk_id, st.spj_id, st.truk_id, st.supir_id, st.kernet_id,
             st.kernet_usulan_id, st.kernet_dipilih_at,
             st.kernet_bukti_keberangkatan_url, st.kernet_bukti_at,
             s.nomor, s.tanggal_pengiriman, s.jam_mulai, s.status AS spj_status,
             c.nama AS customer, COALESCE(lc.nama, s.alamat) AS tujuan,
             t.nomor_polisi, t.kode_truk AS truk_kode,
             sp2.nama AS supir, sp2.telepon AS supir_telepon,
             k.nama AS kernet, k.telepon AS kernet_telepon,
             ku.nama AS kernet_usulan,
             COALESCE(d.status::text, 'belum_berangkat') AS pengiriman_status,
             d.waktu_berangkat, d.waktu_tiba
        FROM spj_truk st
        JOIN spj s ON s.id = st.spj_id
        LEFT JOIN truk t ON t.id = st.truk_id
        LEFT JOIN supir sp2 ON sp2.id = st.supir_id
        LEFT JOIN kernet k ON k.id = st.kernet_id
        LEFT JOIN kernet ku ON ku.id = st.kernet_usulan_id
        LEFT JOIN customers c ON c.id = s.customer_id
        LEFT JOIN lokasi_customer lc ON lc.id = s.lokasi_id
        LEFT JOIN LATERAL (
          SELECT dr.status, dr.waktu_berangkat, dr.waktu_tiba
            FROM pengiriman dr
           WHERE dr.spj_id = s.id AND dr.status <> 'dibatalkan'
           ORDER BY dr.created_at DESC
           LIMIT 1
        ) d ON true
       WHERE ${kolom} = $1
         AND s.status <> 'draft'
       ORDER BY s.tanggal_pengiriman DESC, s.created_at DESC, t.nomor_polisi
       LIMIT $2 OFFSET $3`, [id, perPage, (page - 1) * perPage]);
    const data = rows.map((r) => {
      const penanda = derivePenanda(r);
      return { ...r, penanda, penanda_label: PENANDA_LABEL[penanda] || penanda };
    });
    res.json({
      tipe, id,
      nama: master.rows[0].nama,
      telepon: master.rows[0].telepon || null,
      total_spj: totalSpj,
      total_tugas: totalTugas,
      page,
      per_page: perPage,
      total_pages: totalPages,
      data,
    });
  } catch (e) { next(e); }
});

module.exports = router;