const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { menuGate } = require('../middleware/permission');
const { transaksiAudit } = require('../audit');
const { getSettings } = require('../helpers');

const router = Router();
router.use(requireAuth);
router.use(menuGate(['dashboard']));
router.use(transaksiAudit('Dashboard'));

router.get('/admin', requireRole('admin', 'super_admin', 'pimpinan'), async (req, res, next) => {
  try {
    const kpi = {};
    const { rows: r1 } = await db.query(`SELECT COUNT(*)::int AS c FROM permintaan WHERE status NOT IN ('selesai','dibatalkan')`);
    kpi.permintaan_aktif = r1[0].c;
    const { rows: r2 } = await db.query(`SELECT COUNT(*)::int AS c FROM spj WHERE status NOT IN ('draft','dibatalkan','selesai')`);
    kpi.spj_aktif = r2[0].c;
    const { rows: r3 } = await db.query(`
      SELECT COALESCE(SUM(jumlah_diterima), 0)::numeric AS kuantiti_diterima,
             COALESCE(SUM(selisih_volume), 0)::numeric AS selisih_kuantiti
        FROM pengiriman
       WHERE waktu_tiba IS NOT NULL AND waktu_tiba::date = CURRENT_DATE`);
    kpi.kuantiti_diterima_hari_ini = Number(r3[0].kuantiti_diterima);
    kpi.selisih_kuantiti_hari_ini = Number(r3[0].selisih_kuantiti);
    const { rows: r4 } = await db.query(`SELECT COUNT(*)::int AS c FROM penerimaan WHERE status IN ('menunggu','menunggu_validasi_admin','dikonfirmasi')`);
    kpi.penerimaan_menunggu = r4[0].c;

    const { rows: st } = await db.query(`SELECT COALESCE(SUM(stok_saat_ini),0) AS total FROM tangki WHERE is_active`);
    const stok = { total_stok: Number(st[0].total) };

    const { rows: tankSummary } = await db.query(`
      SELECT t.kode, t.stok_saat_ini, t.kapasitas, t.batas_minimum, t.status,
             js.nama AS jenis_solar,
             ROUND((t.stok_saat_ini / NULLIF(t.kapasitas,0)) * 100, 1) AS percentage
        FROM tangki t
        LEFT JOIN jenis_solar js ON js.id = t.jenis_solar_id
       WHERE COALESCE(t.is_active, true) = true
       ORDER BY t.kode`);

    const { rows: pengirimanBerjalan } = await db.query(`
      SELECT d.id, s.nomor AS spj_nomor, tr.nomor_polisi AS truk, sup.nama AS supir, c.nama AS customer, COALESCE(lc.nama, s.alamat) AS tujuan
        FROM pengiriman d
        JOIN spj s ON s.id = d.spj_id
        LEFT JOIN customers c ON c.id = s.customer_id
        LEFT JOIN lokasi_customer lc ON lc.id = s.lokasi_id
        LEFT JOIN truk tr ON tr.id = s.truk_id
        LEFT JOIN supir sup ON sup.id = d.supir_id
       WHERE d.status IN ('belum_berangkat','dalam_perjalanan','tiba')
       ORDER BY d.created_at DESC LIMIT 20`);

    const { rows: permintaanTerbaru } = await db.query(`
      SELECT p.id, p.nomor, c.nama AS customer, p.jumlah, p.status
        FROM permintaan p
        LEFT JOIN customers c ON c.id = p.customer_id
       ORDER BY p.created_at DESC LIMIT 5`);

    const aktivitasTerbaru = [];

    res.json({ kpi, stok, tankSummary, pengirimanBerjalan, permintaanTerbaru, aktivitasTerbaru });
  } catch (e) { next(e); }
});

router.get('/chart', requireRole('admin', 'super_admin', 'pimpinan'), async (req, res, next) => {
  try {
    const range = req.query.range || 'day';
    let trunc = 'day';
    let interval = '6 days';   // 7 hari
    if (range === 'week') { trunc = 'week'; interval = '7 weeks'; }   // 8 minggu
    if (range === 'month') { trunc = 'month'; interval = '5 months'; } // 6 bulan
    const stepInterval = range === 'day' ? '1 day' : range === 'week' ? '1 week' : '1 month';
    const { rows } = await db.query(`
      WITH buckets AS (
        SELECT generate_series(
          date_trunc($1, NOW() - ($2)::interval),
          date_trunc($1, NOW()),
          ($3)::interval
        ) AS d
      ),
      agg AS (
        SELECT date_trunc($1, m.created_at) AS d,
          COALESCE(SUM(CASE WHEN m.jenis='masuk' THEN m.jumlah ELSE 0 END),0) AS masuk,
          COALESCE(SUM(CASE WHEN m.jenis='keluar' THEN m.jumlah ELSE 0 END),0) AS keluar
        FROM stok_mutasi m
        JOIN tangki t ON t.id = m.tangki_id
        WHERE COALESCE(t.is_active, true) = true
          AND m.created_at >= NOW() - ($2)::interval
        GROUP BY 1
      )
      SELECT to_char(b.d, 'YYYY-MM-DD') AS d,
        COALESCE(a.masuk,0) AS masuk,
        COALESCE(a.keluar,0) AS keluar
      FROM buckets b
      LEFT JOIN agg a ON a.d = b.d
      ORDER BY b.d
    `, [trunc, interval, stepInterval]);
    const labels = rows.map((r) => r.d);
    const masuk = rows.map((r) => Number(r.masuk));
    const keluar = rows.map((r) => Number(r.keluar));
    res.json({ labels, series: { masuk, keluar } });
  } catch (e) { next(e); }
});

router.get('/jetty', requireRole('jetty', 'admin', 'super_admin'), async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT l.id, s.nomor AS spj_nomor, c.nama AS customer, t.kode AS tangki,
             l.volume_diminta, l.status, s.tanggal_pengiriman
        FROM loading l
        JOIN spj s ON s.id = l.spj_id
        JOIN tangki t ON t.id = l.tangki_id
        LEFT JOIN customers c ON c.id = s.customer_id
       WHERE l.status IN ('menunggu', 'proses')
          OR (l.status = 'selesai' AND l.completed_at::date = CURRENT_DATE)
       ORDER BY l.created_at DESC
       LIMIT 100`);
    res.json({ antrian: rows });
  } catch (e) { next(e); }
});

router.get('/pimpinan', requireRole('pimpinan', 'admin', 'super_admin'), async (req, res, next) => {
  try {
    const kpi = {};
    const actionItems = [];

    const settings = await getSettings();
    const spjLateThreshold = (Number(settings.alert_spj_late_hours) || 24) * 3600;
    const loadingWaitThreshold = (Number(settings.alert_loading_wait_hours) || 2) * 3600;
    const pengirimanDepartThreshold = (Number(settings.alert_pengiriman_depart_hours) || 24) * 3600;
    const tugasTaskThreshold = (Number(settings.alert_task_pending_hours) || 4) * 3600;

    const { rows: r1 } = await db.query(`SELECT COUNT(*)::int AS c FROM permintaan WHERE status = 'baru'`);
    kpi.permintaan_baru = r1[0].c;
    const { rows: r2 } = await db.query(`SELECT COUNT(*)::int AS c FROM spj WHERE status = 'selesai' AND tanggal_pengiriman >= (CURRENT_DATE - INTERVAL '7 days')`);
    kpi.spj_7hari = r2[0].c;
    const { rows: r3 } = await db.query(`
      SELECT COALESCE(SUM(jumlah_diterima), 0)::numeric AS kuantiti_diterima,
             COALESCE(SUM(selisih_volume), 0)::numeric AS selisih_kuantiti
        FROM pengiriman
       WHERE waktu_tiba IS NOT NULL AND waktu_tiba::date = CURRENT_DATE`);
    kpi.kuantiti_diterima_hari_ini = Number(r3[0].kuantiti_diterima);
    kpi.selisih_kuantiti_hari_ini = Number(r3[0].selisih_kuantiti);

    // SPJ terlambat — dihitung dari tanggal_pengiriman + jam_mulai (bukan tengah malam)
    const { rows: spjLate } = await db.query(`SELECT COUNT(*)::int AS c FROM spj WHERE status IN ('dijadwalkan','menunggu_loading','loading') AND tanggal_pengiriman IS NOT NULL AND (tanggal_pengiriman + COALESCE(jam_mulai, TIME '00:00')) < NOW() - ($1::text || ' seconds')::interval`, [spjLateThreshold]);
    kpi.spj_terlambat = spjLate[0].c;
    if (spjLate[0].c > 0) {
      const { rows: r } = await db.query(`SELECT s.id, s.nomor, s.tanggal_pengiriman, s.jam_mulai, c.nama AS customer, s.status FROM spj s JOIN customers c ON c.id = s.customer_id WHERE s.status IN ('dijadwalkan','menunggu_loading','loading') AND s.tanggal_pengiriman IS NOT NULL AND (s.tanggal_pengiriman + COALESCE(s.jam_mulai, TIME '00:00')) < NOW() - ($1::text || ' seconds')::interval ORDER BY s.created_at DESC LIMIT 12`, [spjLateThreshold]);
      r.forEach(item => {
        actionItems.push({
          jenis: 'spj_terlambat', severity: 'critical',
          judul: `SPJ ${item.nomor} terlambat`,
          deskripsi: `Status: ${item.status}, Tanggal: ${new Date(item.tanggal_pengiriman).toLocaleDateString('id-ID')}`,
          waktu: new Date(item.tanggal_pengiriman).toLocaleString('id-ID'),
          link: `/pimpinan/monitoring-distribusi`,
        });
      });
    }

    // Loading menunggu
    const { rows: loadingMenungguCount } = await db.query(`SELECT COUNT(*)::int AS c FROM loading WHERE status = 'menunggu' AND EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - created_at)) > $1`, [loadingWaitThreshold]);
    kpi.loading_menunggu = loadingMenungguCount[0].c;
    if (loadingMenungguCount[0].c > 0) {
      const { rows: r } = await db.query(`SELECT l.id, l.created_at, spj.nomor FROM loading l JOIN spj spj ON spj.id = l.spj_id WHERE l.status = 'menunggu' AND EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - l.created_at)) > $1 ORDER BY l.created_at DESC LIMIT 12`, [loadingWaitThreshold]);
      r.forEach(item => {
        actionItems.push({
          jenis: 'loading_menunggu', severity: 'warning',
          judul: `Loading ${item.nomor} menunggu`,
          deskripsi: `Dibuat: ${new Date(item.created_at).toLocaleString('id-ID')}`,
          waktu: new Date(item.created_at).toLocaleString('id-ID'),
          link: `/pimpinan/monitoring-distribusi`,
        });
      });
    }

    // Pengiriman perlu aksi
    const { rows: pengirimanPerluAksiCount } = await db.query(`SELECT COUNT(*)::int AS c FROM pengiriman WHERE status IN ('belum_berangkat','dalam_perjalanan','tiba') AND EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - created_at)) > $1`, [pengirimanDepartThreshold]);
    kpi.pengiriman_perlu_aksi = pengirimanPerluAksiCount[0].c;
    if (pengirimanPerluAksiCount[0].c > 0) {
      const { rows: r } = await db.query(`SELECT d.id, d.created_at, d.status, spj.nomor FROM pengiriman d JOIN spj spj ON spj.id = d.spj_id WHERE d.status IN ('belum_berangkat','dalam_perjalanan','tiba') AND EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - d.created_at)) > $1 ORDER BY d.created_at DESC LIMIT 12`, [pengirimanDepartThreshold]);
      r.forEach(item => {
        actionItems.push({
          jenis: 'pengiriman_perlu_aksi', severity: 'warning',
          judul: `Pengiriman ${item.nomor} perlu aksi`,
          deskripsi: `Status: ${item.status}, Dibuat: ${new Date(item.created_at).toLocaleString('id-ID')}`,
          waktu: new Date(item.created_at).toLocaleString('id-ID'),
          link: `/pimpinan/monitoring-distribusi`,
        });
      });
    }

    // Selisih perlu penjelasan
    const { rows: selisihPerluPenjelasanCount } = await db.query(`SELECT COUNT(*)::int AS c FROM loading WHERE selisih_status = 'perlu_penjelasan' UNION ALL SELECT COUNT(*)::int AS c FROM pengiriman WHERE selisih_status = 'perlu_penjelasan'`);
    kpi.selisih_perlu_penjelasan = selisihPerluPenjelasanCount.reduce((acc, cur) => acc + cur.c, 0);
    if (kpi.selisih_perlu_penjelasan > 0) {
      const { rows: r } = await db.query(`SELECT l.id, l.created_at, l.selisih_volume, spj.nomor FROM loading l JOIN spj spj ON spj.id = l.spj_id WHERE l.selisih_status = 'perlu_penjelasan' ORDER BY l.created_at DESC LIMIT 6`);
      r.forEach(item => {
        actionItems.push({
          jenis: 'selisih_penjelasan', severity: 'warning',
          judul: `Selisih ${item.nomor} perlu penjelasan`,
          deskripsi: `Selisih: ${Number(item.selisih_volume || 0).toLocaleString('id-ID')} L, Dibuat: ${new Date(item.created_at).toLocaleString('id-ID')}`,
          waktu: new Date(item.created_at).toLocaleString('id-ID'),
          link: `/pimpinan/laporan?type=selisih&ref_id=${item.id}`,
        });
      });
    }

    // Tugas penerimaan menunggu
    const { rows: tugasMenungguCount } = await db.query(`SELECT COUNT(*)::int AS c FROM spj WHERE status IN ('draft','menunggu_loading') AND EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - created_at)) > $1`, [tugasTaskThreshold]);
    kpi.tugas_menunggu = tugasMenungguCount[0].c;
    if (tugasMenungguCount[0].c > 0) {
      const { rows: r } = await db.query(`SELECT s.id, s.nomor, s.status, s.tanggal_pengiriman FROM spj s WHERE s.status IN ('draft','menunggu_loading') AND EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - created_at)) > $1 ORDER BY s.created_at DESC LIMIT 6`, [tugasTaskThreshold]);
      r.forEach(item => {
        actionItems.push({
          jenis: 'tugas_penerimaan_menunggu', severity: 'info',
          judul: `Tugas ${item.nomor} menunggu`,
          deskripsi: `Status: ${item.status}, Tanggal: ${new Date(item.tanggal_pengiriman).toLocaleString('id-ID')}`,
          waktu: new Date(item.tanggal_pengiriman).toLocaleString('id-ID'),
          link: `/pimpinan/monitoring-distribusi`,
        });
      });
    }

    // Sort dan batasi aksi
    actionItems.sort((a, b) => {
      const order = { critical: 0, warning: 1, info: 2 };
      return (order[a.severity] || 2) - (order[b.severity] || 2);
    });
    actionItems.length = Math.min(actionItems.length, 12);

    const { rows: st } = await db.query(`SELECT COALESCE(SUM(stok_saat_ini),0) AS total FROM tangki WHERE is_active`);
    const { rows: kt } = await db.query(`SELECT COUNT(*)::int AS c FROM tangki WHERE is_active AND status IN ('rendah','kosong')`);
    const stok = { total_stok: Number(st[0].total), tangki_kritis: kt[0].c };
    kpi.stok_kritis = kt[0].c;

    const { rows: tankSummary } = await db.query(`
      SELECT t.kode, t.stok_saat_ini, t.kapasitas, t.batas_minimum, t.status,
             js.nama AS jenis_solar,
             ROUND((t.stok_saat_ini / NULLIF(t.kapasitas,0)) * 100, 1) AS percentage
        FROM tangki t
        LEFT JOIN jenis_solar js ON js.id = t.jenis_solar_id
       WHERE COALESCE(t.is_active, true) = true
       ORDER BY t.kode`);

    const { rows: spjTerbaru } = await db.query(`
      SELECT s.id, s.nomor, c.nama AS customer, s.jumlah_perintah, s.tanggal_pengiriman, s.status
        FROM spj s
        LEFT JOIN customers c ON c.id = s.customer_id
       ORDER BY s.created_at DESC
       LIMIT 6`);

    res.json({ kpi, stok, tankSummary, spjTerbaru, actionItems });
  } catch (e) { next(e); }
});

router.get('/supir', requireRole('supir', 'admin', 'super_admin'), async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT s.id, s.nomor, c.nama AS customer, COALESCE(lc.nama, s.alamat) AS tujuan,
             COALESCE(tr2.nomor_polisi, tr.nomor_polisi) AS truk,
             s.jumlah_perintah, s.tanggal_pengiriman, s.status
        FROM spj s
        LEFT JOIN customers c ON c.id = s.customer_id
        LEFT JOIN lokasi_customer lc ON lc.id = s.lokasi_id
        LEFT JOIN truk tr ON tr.id = s.truk_id
        LEFT JOIN LATERAL (
          SELECT tt.nomor_polisi
            FROM spj_truk st
            JOIN supir sp2 ON sp2.id = st.supir_id
            JOIN truk tt ON tt.id = st.truk_id
           WHERE st.spj_id = s.id AND sp2.user_id = $1
           ORDER BY st.created_at DESC
           LIMIT 1
        ) tr2 ON true
       WHERE (
         EXISTS (SELECT 1 FROM supir sp WHERE sp.id = s.supir_id AND sp.user_id = $1)
         OR EXISTS (SELECT 1 FROM spj_truk st JOIN supir sp2 ON sp2.id = st.supir_id WHERE st.spj_id = s.id AND sp2.user_id = $1)
         OR EXISTS (
              SELECT 1 FROM pengiriman d
                JOIN supir sp3 ON sp3.id = d.supir_id
               WHERE d.spj_id = s.id AND sp3.user_id = $1
            )
       )
       ORDER BY s.created_at DESC
       LIMIT 100`, [req.user.id]);
    res.json({ spj: rows });
  } catch (e) { next(e); }
});

router.get('/kernet', requireRole('kernet', 'admin', 'super_admin'), async (req, res, next) => {
  try {
    const kr = await db.query('SELECT id, nama FROM kernet WHERE user_id = $1 LIMIT 1', [req.user.id]);
    if (!kr.rows[0]) return res.json({ tugas: [], ringkasan: { aktif: 0, belum_bukti: 0, selesai: 0 }, profil_kernet: false });
    const kid = kr.rows[0].id;
    const { rows: tugas } = await db.query(`
      SELECT st.id AS spj_truk_id, st.spj_id, st.kernet_bukti_keberangkatan_url, st.kernet_bukti_at,
             s.id AS id_spj, s.nomor AS spj_nomor, s.status AS spj_status, s.tanggal_pengiriman,
             s.jam_mulai, s.status AS status_singkat,
             c.nama AS customer, COALESCE(lc.nama, s.alamat) AS tujuan,
             t.nomor_polisi AS truk_plat, t.kode_truk, sp2.nama AS supir
        FROM spj_truk st
        JOIN spj s ON s.id = st.spj_id
        LEFT JOIN truk t ON t.id = st.truk_id
        LEFT JOIN supir sp2 ON sp2.id = st.supir_id
        LEFT JOIN customers c ON c.id = s.customer_id
        LEFT JOIN lokasi_customer lc ON lc.id = s.lokasi_id
       WHERE st.kernet_id = $1
         AND s.status <> 'dibatalkan'
         AND (s.status <> 'selesai' OR st.kernet_bukti_keberangkatan_url IS NULL)
       ORDER BY (s.status = 'selesai') ASC, s.tanggal_pengiriman ASC, s.created_at DESC
       LIMIT 100`, [kid]);
    const { rows: cnt } = await db.query(`
      SELECT
        COUNT(*) FILTER (WHERE s.status NOT IN ('selesai','dibatalkan') OR (s.status = 'selesai' AND st.kernet_bukti_keberangkatan_url IS NULL))::int AS aktif,
        COUNT(*) FILTER (WHERE (s.status NOT IN ('selesai','dibatalkan') OR s.status = 'selesai') AND st.kernet_bukti_keberangkatan_url IS NULL)::int AS belum_bukti,
        COUNT(*) FILTER (WHERE s.status = 'selesai')::int AS selesai
        FROM spj_truk st JOIN spj s ON s.id = st.spj_id
       WHERE st.kernet_id = $1`, [kid]);
    res.json({ tugas, ringkasan: cnt[0] || { aktif: 0, belum_bukti: 0, selesai: 0 }, profil_kernet: true });
  } catch (e) { next(e); }
});

router.get('/kapten', requireRole('kapten', 'admin', 'super_admin'), async (req, res, next) => {
  try {
    const { rows: tugas } = await db.query(`
      SELECT p.id, p.nomor, s.nama AS supplier, js.nama AS jenis_solar,
             t.kode AS tangki, p.jumlah, p.status, p.tanggal
        FROM penerimaan p
        LEFT JOIN suppliers s ON s.id = p.supplier_id
        LEFT JOIN jenis_solar js ON js.id = p.jenis_solar_id
        LEFT JOIN tangki t ON t.id = p.tangki_id
       WHERE p.kapten_id = $1
         AND p.status IN ('menunggu','dikonfirmasi','menunggu_validasi_admin')
       ORDER BY p.created_at DESC`, [req.user.id]);
    const { rows: riwayat } = await db.query(`
      SELECT p.id, p.nomor, s.nama AS supplier, p.jumlah, p.status, p.tanggal
        FROM penerimaan p
        LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.kapten_id = $1
         AND p.status IN ('tervalidasi','ditolak')
       ORDER BY p.updated_at DESC
       LIMIT 20`, [req.user.id]);
    res.json({ tugas, riwayat });
  } catch (e) { next(e); }
});

module.exports = router;
