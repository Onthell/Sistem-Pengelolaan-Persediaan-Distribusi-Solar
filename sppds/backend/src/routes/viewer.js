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
              (SELECT k.status FROM spj k JOIN spj_truk st ON st.spj_id = k.id WHERE st.truk_id = t.id AND k.status <> 'draft' ORDER BY k.created_at DESC, k.id DESC LIMIT 1) AS spj_kini,
              COALESCE(
                (SELECT sup.nama FROM spj k JOIN spj_truk st ON st.spj_id = k.id JOIN supir sup ON sup.id = st.supir_id
                  WHERE st.truk_id = t.id AND k.status <> 'draft' ORDER BY k.created_at DESC, k.id DESC LIMIT 1),
                (SELECT sup.nama FROM supir sup WHERE sup.id = t.supir_tetap_id)
              ) AS supir
        FROM truk t
       WHERE t.is_active
       ORDER BY t.kode_truk NULLS LAST, t.nomor_polisi`);
    res.json({ data: rows });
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

module.exports = router;