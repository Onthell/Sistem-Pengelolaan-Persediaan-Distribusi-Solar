const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { menuGate } = require('../middleware/permission');
const { transaksiAudit, logAudit } = require('../audit');

const router = Router();
router.use(requireAuth);
router.use(menuGate(['persediaan', 'monitoring-stok', 'mutasi-stok']));
router.use(transaksiAudit('Persediaan'));

router.get('/monitoring-stok', requireRole('admin', 'pimpinan', 'jetty'), async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT t.*, ts.nama AS jenis_solar, j.nama AS jetty,
             ROUND((t.stok_saat_ini / NULLIF(t.kapasitas,0)) * 100, 1) AS percentage
        FROM tangki t
        LEFT JOIN jenis_solar ts ON ts.id = t.jenis_solar_id
        LEFT JOIN jetties j ON j.id = t.jetty_id
       WHERE t.is_active ORDER BY t.kode`);
    const total_stok = rows.reduce((a,r)=>a+Number(r.stok_saat_ini||0),0);
    const total_kapasitas = rows.reduce((a,r)=>a+Number(r.kapasitas||0),0);
    const summary = {
      total_stok,
      total_kapasitas,
      pct: total_kapasitas ? Math.round((total_stok/total_kapasitas)*1000)/10 : 0,
      tangki_normal: rows.filter(r=>r.status==='normal').length,
      tangki_waspada: rows.filter(r=>r.status==='waspada').length,
      tangki_rendah: rows.filter(r=>r.status==='rendah').length,
      tangki_kosong: rows.filter(r=>r.status==='kosong').length,
    };
    res.json({ data: rows, tanks: rows, summary });
  } catch (e) { next(e); }
});

router.get('/mutasi-stok', requireRole('admin', 'pimpinan'), async (req, res, next) => {
  try {
    const { jenis, tanggal_awal, tanggal_akhir, tangki_id, limit } = req.query;
    const conds = [];
    const params = [];
    if (jenis) { conds.push(`m.jenis = $${params.length + 1}`); params.push(jenis); }
    if (tanggal_awal) { conds.push(`m.tanggal >= $${params.length + 1}`); params.push(tanggal_awal); }
    if (tanggal_akhir) { conds.push(`m.tanggal <= $${params.length + 1}`); params.push(tanggal_akhir); }
    if (tangki_id) { conds.push(`m.tangki_id = $${params.length + 1}`); params.push(tangki_id); }
    const where = conds.length ? ' WHERE ' + conds.join(' AND ') : '';
    const lim = Math.min(Math.max(parseInt(limit || '200', 10) || 200, 1), 500);
    const { rows } = await db.query(`
      SELECT m.*,
             t.kode AS tangki, js.nama AS jenis_solar,
             ld.spj_id AS loading_spj_id,
             s.nomor AS spj_nomor, c.nama AS customer, COALESCE(lc.nama, s.alamat, pm.alamat, j.nama) AS lokasi, j.nama AS jetty,
             tr.kode_truk AS truk_kode, tr.nomor_polisi AS truk_nopol,
             pn.nomor AS penerimaan_nomor, sup.nama AS supplier,
             pn.asal_kapal, pn.nama_pemilik_kapal, pn.sumber_penerimaan,
             kc.nama AS kapten_nama, pn.tugas_pengambilan_id, tp.unit AS tugas_unit
        FROM stok_mutasi m
        LEFT JOIN tangki t ON t.id = m.tangki_id
        LEFT JOIN jetties j ON j.id = t.jetty_id
        LEFT JOIN jenis_solar js ON js.id = t.jenis_solar_id
        LEFT JOIN loading ld ON ld.id = m.referensi_id AND m.referensi_tipe = 'loading'
        LEFT JOIN spj s ON s.id = ld.spj_id
        LEFT JOIN permintaan pm ON pm.id = s.permintaan_id
        LEFT JOIN customers c ON c.id = s.customer_id
        LEFT JOIN lokasi_customer lc ON lc.id = COALESCE(s.lokasi_id, pm.lokasi_id)
        LEFT JOIN truk tr ON tr.id = COALESCE(ld.truk_id, s.truk_id)
        LEFT JOIN penerimaan pn ON pn.id = m.referensi_id AND m.referensi_tipe = 'penerimaan'
        LEFT JOIN suppliers sup ON sup.id = pn.supplier_id
        LEFT JOIN users kc ON kc.id = pn.kapten_id
        LEFT JOIN tugas_pengambilan tp ON tp.id = pn.tugas_pengambilan_id
        ${where}
      ORDER BY m.created_at DESC
      LIMIT ${lim}
    `, params);
    res.json({ data: rows });
  } catch (e) { next(e); }
});


/** Koreksi stok manual (admin). Membuat mutasi koreksi, tidak menghapus mutasi lama. */
router.post('/koreksi-stok', requireRole('admin', 'super_admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    const { tangki_id, jenis, jumlah, alasan } = req.body || {};
    const jml = Number(jumlah);
    if (!tangki_id) return res.status(400).json({ error: 'VALIDATION', message: 'Tangki wajib dipilih.' });
    if (!['masuk', 'keluar'].includes(jenis)) return res.status(400).json({ error: 'VALIDATION', message: 'Jenis koreksi harus masuk atau keluar.' });
    if (!Number.isFinite(jml) || jml <= 0) return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah koreksi harus lebih besar dari 0.' });
    const alasanText = String(alasan || '').trim();
    if (alasanText.length < 5) return res.status(400).json({ error: 'VALIDATION', message: 'Alasan koreksi wajib diisi (minimal 5 karakter).' });

    await client.query('BEGIN');
    const t = await client.query('SELECT * FROM tangki WHERE id = $1 FOR UPDATE', [tangki_id]);
    if (!t.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki tidak ditemukan.' }); }
    const tk = t.rows[0];
    const saldoSebelum = Number(tk.stok_saat_ini || 0);
    const saldoSesudah = jenis === 'masuk' ? saldoSebelum + jml : saldoSebelum - jml;
    if (saldoSesudah < 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INSUFFICIENT_STOCK', message: `Stok tangki ${tk.kode} tidak cukup untuk koreksi keluar. Stok saat ini ${saldoSebelum} L.` });
    }
    if (saldoSesudah > Number(tk.kapasitas)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'KAPASITAS_TANGKI', message: `Koreksi masuk melebihi kapasitas tangki ${tk.kode}.` });
    }

    await client.query(
      `UPDATE tangki SET stok_saat_ini = $1::numeric,
         status = CASE WHEN $1::numeric <= 0 THEN 'kosong'::stok_status
                       WHEN $1::numeric < batas_minimum THEN 'rendah'::stok_status
                       WHEN $1::numeric < batas_minimum * 2 THEN 'waspada'::stok_status
                       ELSE 'normal'::stok_status END,
         jenis_solar_id = CASE WHEN $1::numeric <= 0 THEN NULL ELSE jenis_solar_id END,
         updated_at = NOW() WHERE id = $2`,
      [saldoSesudah, tk.id]
    );

    const { rows } = await client.query(
      `INSERT INTO stok_mutasi (tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan)
       VALUES ($1,$2,$3,$4,$5,'koreksi_stok',$6,$7) RETURNING *`,
      [tk.id, jenis, jml, saldoSebelum, saldoSesudah, req.user.id, `Koreksi stok (${jenis}) oleh admin: ${alasanText}`]
    );

    await client.query('COMMIT');
    await logAudit({
      tipe: 'transaksi', aksi: 'koreksi', target: `Stok Tangki - ${tk.kode}`,
      detail: { tangki_id: tk.id, tangki: tk.kode, jenis, jumlah: jml, saldo_sebelum: saldoSebelum, saldo_sesudah: saldoSesudah, alasan: alasanText },
      req, refType: 'tangki', refId: tk.id, statusFrom: String(saldoSebelum), statusTo: String(saldoSesudah),
      meta: { jenis, jumlah: jml, alasan: alasanText },
    });
    res.status(201).json({ message: 'Koreksi stok berhasil dicatat.', mutasi: rows[0], tangki: { id: tk.id, kode: tk.kode, stok_saat_ini: saldoSesudah } });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});
module.exports = router;
