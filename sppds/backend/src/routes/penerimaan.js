const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { menuGate } = require('../middleware/permission');
const { nextNomor, getSettings, notifOn, notifyRole } = require('../helpers');
const { createNotification } = require('../services/notifications');
const { transaksiAudit, logAudit } = require('../audit');
const { assertTransition } = require('../helpers/statusTransitions');

const router = Router();
router.use(requireAuth);
router.use(menuGate(['solar-masuk', 'tugas', 'riwayat', 'penerimaan-langsung']));
router.use(transaksiAudit('Penerimaan'));

const BASE_SELECT = `
  SELECT p.*,
         s.nama AS supplier,
         js.nama AS jenis_solar,
         t.kode AS tangki,
         j.nama AS jetty,
         u.nama AS created_by,
         COALESCE(k.nama, tk.nama) AS kapten_name,
         COALESCE(k.role, tk.role) AS kapten_role,
         jt.nama AS petugas_jetty_name,
         va.nama AS diverifikasi_oleh_nama
    FROM penerimaan p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    LEFT JOIN jenis_solar js ON js.id = p.jenis_solar_id
    LEFT JOIN tangki t ON t.id = p.tangki_id
    LEFT JOIN jetties j ON j.id = t.jetty_id
    LEFT JOIN users u ON u.id = p.user_id
    LEFT JOIN users k ON k.id = p.kapten_id
    LEFT JOIN users jt ON jt.id = p.dicatat_oleh_jetty_id
    LEFT JOIN users va ON va.id = p.diverifikasi_oleh_admin_id
    LEFT JOIN tugas_pengambilan tp ON tp.id = p.tugas_pengambilan_id
    LEFT JOIN users tk ON tk.id = tp.assigned_to_id
`;

/** List penerimaan â admin & pimpinan semua; kapten hanya tugasnya */
router.get('/', async (req, res, next) => {
  try {
    const { status, tanggal_awal, tanggal_akhir } = req.query;
    const conds = [];
    const params = [];
    if (req.user.role === 'kapten') {
      conds.push('p.kapten_id = $' + (params.length + 1));
      params.push(req.user.id);
    }
    if (req.user.role === 'jetty') {
      conds.push("p.sumber_penerimaan = 'sumber_tidak_resmi'");
    }
    if (status) { conds.push('p.status = $' + (params.length + 1)); params.push(status); }
    if (tanggal_awal) { conds.push('p.tanggal >= $' + (params.length + 1)); params.push(tanggal_awal); }
    if (tanggal_akhir) { conds.push('p.tanggal <= $' + (params.length + 1)); params.push(tanggal_akhir); }
    const where = conds.length ? ' WHERE ' + conds.join(' AND ') : '';
    const { rows } = await db.query(`${BASE_SELECT}${where} ORDER BY p.tanggal DESC, p.created_at DESC`, params);
    res.json({ data: rows, total: rows.length });
  } catch (e) { next(e); }
});

/** GET /penerimaan/menunggu-validasi-jetty - admin */
router.get('/menunggu-validasi-jetty', requireRole('admin', 'super_admin'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `${BASE_SELECT} WHERE p.status = 'menunggu_validasi_admin' AND p.sumber_penerimaan = 'sumber_tidak_resmi' ORDER BY p.created_at ASC`
    );
    res.json({ data: rows, total: rows.length });
  } catch (e) { next(e); }
});

/** Opsi kapten untuk form Catat Penerimaan (tanpa membuka /api/master/users yang sensitif) */
router.get('/kapten-options', requireRole('admin', 'super_admin'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, nama, role FROM users WHERE is_active = true AND role = 'kapten' ORDER BY nama`
    );
    res.json({ data: rows });
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await db.query(`${BASE_SELECT} WHERE p.id = $1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Penerimaan tidak ditemukan.' });
    if (req.user.role === 'kapten' && rows[0].kapten_id !== req.user.id) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Bukan tugas Anda.' });
    }
    res.json(rows[0]);
  } catch (e) { next(e); }
});

/** POST â admin membuat penerimaan, status menunggu */
router.post('/', requireRole('admin', 'super_admin'), async (req, res, next) => {
  try {
    const { tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, keterangan, kapten_id } = req.body || {};
    if (!tanggal || !supplier_id || !jenis_solar_id || !tangki_id || !jumlah) {
      return res.status(400).json({ error: 'VALIDATION', message: 'tanggal, supplier, jenis solar, tangki, dan jumlah wajib diisi.' });
    }
    if (typeof tanggal !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Tanggal harus berformat YYYY-MM-DD.' });
    }
    const jml = Number(jumlah);
    if (!Number.isFinite(jml) || jml <= 0) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah harus angka lebih besar dari 0.' });
    }
    // Cek kapasitas tangki: stok sekarang + jumlah tidak boleh melebihi kapasitas
    const tank = await db.query('SELECT kode, kapasitas, stok_saat_ini, jenis_solar_id FROM tangki WHERE id = $1', [tangki_id]);
    if (tank.rows[0] && Number(tank.rows[0].stok_saat_ini) > 0 && tank.rows[0].jenis_solar_id && String(tank.rows[0].jenis_solar_id) !== String(jenis_solar_id)) {
      return res.status(409).json({ error: 'TANK_TYPE_CONFLICT', message: `Tangki ${tank.rows[0].kode} sudah berisi jenis solar lain, tidak boleh dicampur.` });
    }
    if (tank.rows[0]) {
      const sisa = Number(tank.rows[0].kapasitas) - Number(tank.rows[0].stok_saat_ini);
      if (jml > sisa) {
        return res.status(409).json({
          error: 'KAPASITAS_TANGKI',
          message: `Kapasitas tangki tidak mencukupi. Tangki ${tank.rows[0].kode} hanya tersedia ${sisa} L.`,
        });
      }
    }
    // PN-YYMM-NNN (konsisten dengan PNL/TPN/SPJ); prefix bisa diubah di Pengaturan
    const s = await getSettings();
    const nomor = await nextNomor(`${s.prefix_pn || 'PN'}-`, 'penerimaan', tanggal.slice(2, 4) + tanggal.slice(5, 7));
    const roleConfig = { admin: null, kapten: req.user.id };
    const assignedKaptenId = kapten_id ?? roleConfig[req.user.role] ?? null;
    const { rows } = await db.query(
      `INSERT INTO penerimaan (nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, keterangan, user_id, kapten_id, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'menunggu') RETURNING *`,
      [nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jml, nomor_dokumen, keterangan, req.user.id, assignedKaptenId]
    );
    if (assignedKaptenId) {
      try {
        await createNotification(db, {
          userId: assignedKaptenId,
          judul: 'Tugas penerimaan baru',
          pesan: `Anda mendapat tugas penerimaan ${nomor}. Silakan konfirmasi setelah solar diterima.`,
          link: '/kapten/tugas',
          type: 'penerimaan',
          refType: 'penerimaan',
          refId: rows[0].id,
        });
      } catch (_) { /* notifikasi tidak boleh menggagalkan pembuatan penerimaan */ }
    }
    res.status(201).json(rows[0]);
  } catch (e) { next(e); }
});

/** PUT /:id â admin mengubah penerimaan sebelum divalidasi (status menunggu/dikonfirmasi) */
router.put('/:id', requireRole('admin', 'super_admin'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM penerimaan WHERE id = $1', [req.params.id]);
    const p = rows[0];
    if (!p) return res.status(404).json({ error: 'NOT_FOUND', message: 'Penerimaan tidak ditemukan.' });
    if (!['menunggu', 'dikonfirmasi'].includes(p.status)) {
      return res.status(409).json({ error: 'INVALID_STATE', message: `Penerimaan berstatus "${p.status}" sudah tidak bisa diubah.` });
    }
    const b = req.body || {};
    // node-pg mengembalikan kolom `date` sebagai objek Date (tengah malam waktu lokal)
    // â normalkan ke YYYY-MM-DD pakai bagian waktu lokal, bukan UTC, agar tanggal tidak bergeser
    let tanggal = b.tanggal;
    if (tanggal === undefined || tanggal === null || tanggal === '') {
      const d = p.tanggal instanceof Date ? p.tanggal : new Date(p.tanggal);
      tanggal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    const jumlahRaw = b.jumlah ?? p.jumlah;
    const tangki_id = b.tangki_id ?? p.tangki_id;
    if (typeof tanggal !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Tanggal harus berformat YYYY-MM-DD.' });
    }
    const jml = Number(jumlahRaw);
    if (!Number.isFinite(jml) || jml <= 0) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah harus angka lebih besar dari 0.' });
    }
    // Cek kapasitas tangki terhadap jumlah BARU (kecuali validasi nanti yang mengunci FOR UPDATE)
    const tank = await db.query('SELECT kode, kapasitas, stok_saat_ini, jenis_solar_id FROM tangki WHERE id = $1', [tangki_id]);
    if (tank.rows[0] && Number(tank.rows[0].stok_saat_ini) > 0 && tank.rows[0].jenis_solar_id && String(tank.rows[0].jenis_solar_id) !== String(b.jenis_solar_id ?? p.jenis_solar_id)) {
      return res.status(409).json({ error: 'TANK_TYPE_CONFLICT', message: `Tangki ${tank.rows[0].kode} sudah berisi jenis solar lain, tidak boleh dicampur.` });
    }
    if (tank.rows[0]) {
      const sisa = Number(tank.rows[0].kapasitas) - Number(tank.rows[0].stok_saat_ini);
      if (jml > sisa) {
        return res.status(409).json({ error: 'KAPASITAS_TANGKI', message: `Kapasitas tangki tidak mencukupi. Tangki ${tank.rows[0].kode} hanya tersedia ${sisa} L.` });
      }
    }
    const updated = await db.query(
      `UPDATE penerimaan SET tanggal=$1, supplier_id=$2, jenis_solar_id=$3, tangki_id=$4, jumlah=$5, nomor_dokumen=$6, keterangan=$7, kapten_id=$8
        WHERE id=$9 RETURNING *`,
      [tanggal, b.supplier_id ?? p.supplier_id, b.jenis_solar_id ?? p.jenis_solar_id, tangki_id, jml,
       b.nomor_dokumen ?? p.nomor_dokumen, b.keterangan ?? p.keterangan, b.kapten_id ?? p.kapten_id, p.id]
    );
    res.json(updated.rows[0]);
  } catch (e) { next(e); }
});

/** Konfirmasi kapten: status dikonfirmasi */
router.put('/:id/konfirmasi', requireRole('admin', 'kapten'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM penerimaan WHERE id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Penerimaan tidak ditemukan.' });
    if (req.user.role === 'kapten' && rows[0].kapten_id !== req.user.id) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Bukan tugas Anda.' });
    }
    const tr = assertTransition('penerimaan', rows[0].status, 'dikonfirmasi');
    if (tr) return res.status(409).json(tr);
    const bukti = req.body?.bukti || req.body?.bukti_pembelian || rows[0].bukti_pembelian;
    if (!bukti) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Bukti penerimaan/pembelian wajib diupload saat konfirmasi.' });
    }
    const updated = await db.query(
      `UPDATE penerimaan SET status = $1, keterangan = COALESCE($2, keterangan), bukti_pembelian = COALESCE($3, bukti_pembelian) WHERE id = $4 RETURNING *`,
      ['dikonfirmasi', req.body?.keterangan || null, bukti, req.params.id]
    );
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `Penerimaan � ${updated.rows[0].nomor || req.params.id}`, req,
      refType: 'penerimaan', refId: req.params.id, statusFrom: rows[0].status, statusTo: 'dikonfirmasi',
      meta: { nomor: updated.rows[0].nomor, bukti_pembelian: updated.rows[0].bukti_pembelian || null } });
    res.json(updated.rows[0]);
  } catch (e) { next(e); }
});

/** Validasi admin: stok masuk + mutasi + update status tangki (transaction) */
router.put('/:id/validasi', requireRole('admin', 'super_admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM penerimaan WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Penerimaan tidak ditemukan.' }); }
    const p = rows[0];
    if (!['dikonfirmasi', 'menunggu'].includes(p.status)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INVALID_STATE', message: `Status "${p.status}" tidak bisa divalidasi.` });
    }

    const tank = await client.query('SELECT * FROM tangki WHERE id = $1 FOR UPDATE', [p.tangki_id]);
    if (!tank.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki tidak ditemukan.' }); }
    const tk = tank.rows[0];

    // rule: jika tangki berisi jenis lain & stok > 0 -> tolak
    if (tk.stok_saat_ini > 0 && tk.jenis_solar_id && tk.jenis_solar_id !== p.jenis_solar_id) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'TANK_TYPE_CONFLICT', message: `Tangki ${tk.kode} sudah berisi ${'jenis lain'}, tidak boleh dicampur.` });
    }

    const saldoSebelum = Number(tk.stok_saat_ini) || 0;
    const saldoSesudah = saldoSebelum + Number(p.jumlah);

    // rule: stok setelah validasi tidak boleh melebihi kapasitas tangki
    if (saldoSesudah > Number(tk.kapasitas)) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'KAPASITAS_TANGKI',
        message: `Kapasitas tangki tidak mencukupi. Tangki ${tk.kode} hanya tersedia ${Number(tk.kapasitas) - saldoSebelum} L.`,
      });
    }

    await client.query(
      `UPDATE tangki SET stok_saat_ini = $1::numeric, jenis_solar_id = $2,
         status = CASE WHEN $1::numeric <= batas_minimum THEN 'rendah'::stok_status
                       WHEN $1::numeric < batas_minimum * 2 THEN 'waspada'::stok_status
                       ELSE 'normal'::stok_status END,
         updated_at = NOW() WHERE id = $3`,
      [saldoSesudah, p.jenis_solar_id, p.tangki_id]
    );
    await client.query(
      `INSERT INTO stok_mutasi (tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan)
       VALUES ($1,'masuk',$2,$3,$4,'penerimaan',$5,$6)`,
      [p.tangki_id, p.jumlah, saldoSebelum, saldoSesudah, p.id, `Penerimaan ${p.nomor}`]
    );
    const updated = await client.query(
      `UPDATE penerimaan SET status = 'tervalidasi', confirmed_at = NOW(), keterangan = COALESCE($1, keterangan) WHERE id = $2 RETURNING *`,
      [req.body?.keterangan, p.id]
    );
    // notification ke kapten â dilewati bila tidak ada akun tujuan,
    // agar INSERT notifikasi tidak pernah membatalkan transaksi stok
    await client.query(
      `INSERT INTO notifications (user_id, judul, pesan, link)
       SELECT $1::uuid, 'Penerimaan tervalidasi', 'Penerimaan ' || $2 || ' sudah divalidasi dan stok bertambah.', '/kapten/riwayat'
        WHERE $1::uuid IS NOT NULL`,
      [p.kapten_id || p.user_id, p.nomor]
    );
    // Notifikasi stok minimum (bila stok turun di bawah batas minimum)
    const settings = await getSettings();
    if (saldoSesudah < Number(tk.batas_minimum) && notifOn(settings, 'stok_min')) {
      const pesanStok = `Stok Tangki ${tk.kode} sudah di bawah batas minimum (${saldoSesudah} L).`;
      await notifyRole(client, 'admin', 'Stok minimum', pesanStok, '/admin/monitoring-stok');
      await notifyRole(client, 'pimpinan', 'Stok minimum', pesanStok, '/pimpinan/reorder');
    }
    await client.query('COMMIT');
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `Penerimaan — ${p.nomor || p.id}`, req,
      refType: 'penerimaan', refId: p.id, statusFrom: p.status, statusTo: 'tervalidasi',
      meta: { nomor: p.nomor, tangki_id: p.tangki_id, jumlah: Number(p.jumlah), saldo_sesudah: saldoSesudah } });
    res.json(updated.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

/** POST /penerimaan/langsung - Jalur B: petugas jetty mencatat langsung, admin yang validasi */
router.post('/langsung', requireRole('jetty'), async (req, res, next) => {
  try {
    const { tanggal, asal_kapal, nama_pemilik_kapal, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, keterangan } = req.body || {};
    if (!asal_kapal || !jenis_solar_id || !tangki_id || !jumlah) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Asal kapal, jenis solar, tangki tujuan, dan jumlah wajib diisi.' });
    }
    const tgl = tanggal || new Date().toISOString().slice(0, 10);
    if (typeof tgl !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(tgl)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Tanggal harus berformat YYYY-MM-DD.' });
    }
    const jml = Number(jumlah);
    if (!Number.isFinite(jml) || jml <= 0) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah harus angka lebih besar dari 0.' });
    }

    const tank = await db.query('SELECT kode, kapasitas, stok_saat_ini, jenis_solar_id FROM tangki WHERE id = $1', [tangki_id]);
    if (tank.rows[0] && Number(tank.rows[0].stok_saat_ini) > 0 && tank.rows[0].jenis_solar_id && String(tank.rows[0].jenis_solar_id) !== String(jenis_solar_id)) {
      return res.status(409).json({ error: 'TANK_TYPE_CONFLICT', message: `Tangki ${tank.rows[0].kode} sudah berisi jenis solar lain, tidak boleh dicampur.` });
    }
    if (tank.rows[0]) {
      const sisa = Number(tank.rows[0].kapasitas) - Number(tank.rows[0].stok_saat_ini);
      if (jml > sisa) {
        return res.status(409).json({
          error: 'KAPASITAS_TANGKI',
          message: `Kapasitas tangki tidak mencukupi. Tangki ${tank.rows[0].kode} hanya tersedia ${sisa} L.`,
        });
      }
    }

    const s = await getSettings();
    const nomor = await nextNomor('PNL-', 'penerimaan', tgl.slice(2, 4) + tgl.slice(5, 7));
    const { rows } = await db.query(
      `INSERT INTO penerimaan 
       (nomor, tanggal, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, keterangan, user_id, status, sumber_penerimaan, asal_kapal, nama_pemilik_kapal, dicatat_oleh_jetty_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'menunggu_validasi_admin','sumber_tidak_resmi',$9,$10,$11)
       RETURNING *`,
      [nomor, tgl, jenis_solar_id, tangki_id, jml, nomor_dokumen || null, keterangan || null, req.user.id, asal_kapal, nama_pemilik_kapal || null, req.user.id]
    );
    res.status(201).json(rows[0]);
  } catch (e) { next(e); }
});

/** PUT /penerimaan/:id/validasi-langsung - admin */
router.put('/:id/validasi-langsung', requireRole('admin', 'super_admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query("SELECT * FROM penerimaan WHERE id = $1 FOR UPDATE", [req.params.id]);
    if (!rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND' }); }
    const p = rows[0];
    if (p.status !== 'menunggu_validasi_admin' || p.sumber_penerimaan !== 'sumber_tidak_resmi') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INVALID_STATE' });
    }

    const tank = await client.query('SELECT * FROM tangki WHERE id = $1 FOR UPDATE', [p.tangki_id]);
    if (!tank.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki tidak ditemukan.' }); }
    const tk = tank.rows[0];

    if (tk.stok_saat_ini > 0 && tk.jenis_solar_id && tk.jenis_solar_id !== p.jenis_solar_id) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'TANK_TYPE_CONFLICT', message: `Tangki ${tk.kode} sudah berisi jenis lain, tidak boleh dicampur.` });
    }

    const saldoSebelum = Number(tk.stok_saat_ini) || 0;
    const saldoSesudah = saldoSebelum + Number(p.jumlah);
    if (saldoSesudah > Number(tk.kapasitas)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'KAPASITAS_TANGKI', message: `Kapasitas tangki tidak mencukupi. Tangki ${tk.kode} hanya tersedia ${Number(tk.kapasitas) - saldoSebelum} L.` });
    }

    await client.query(
      `UPDATE tangki SET stok_saat_ini = $1::numeric, jenis_solar_id = $2,
         status = CASE WHEN $1::numeric <= batas_minimum THEN 'rendah'::stok_status
                       WHEN $1::numeric < batas_minimum * 2 THEN 'waspada'::stok_status
                       ELSE 'normal'::stok_status END,
         updated_at = NOW() WHERE id = $3`,
      [saldoSesudah, p.jenis_solar_id, p.tangki_id]
    );
    await client.query(
      `INSERT INTO stok_mutasi (tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan)
       VALUES ($1,'masuk',$2,$3,$4,'penerimaan',$5,$6)`,
      [p.tangki_id, p.jumlah, saldoSebelum, saldoSesudah, p.id, `Penerimaan langsung ${p.nomor} - ${p.asal_kapal || ''}`]
    );
    const updated = await client.query(
      `UPDATE penerimaan SET status = 'tervalidasi', confirmed_at = NOW(), diverifikasi_oleh_admin_id = $1, diverifikasi_at = NOW(), keterangan = COALESCE($2, keterangan) WHERE id = $3 RETURNING *`,
      [req.user.id, req.body?.keterangan, p.id]
    );
    await client.query('COMMIT');
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `Penerimaan — ${p.nomor || p.id}`, req,
      refType: 'penerimaan', refId: p.id, statusFrom: p.status, statusTo: 'tervalidasi',
      meta: { nomor: p.nomor, tangki_id: p.tangki_id, jumlah: Number(p.jumlah), saldo_sesudah: saldoSesudah, jalur: 'langsung' } });
    if (p.dicatat_oleh_jetty_id) {
      try {
        await createNotification(db, {
          userId: p.dicatat_oleh_jetty_id,
          judul: 'Penerimaan langsung divalidasi',
          pesan: `Penerimaan ${p.nomor || ''} telah divalidasi admin. Stok tangki bertambah sebesar ${Number(p.jumlah).toLocaleString('id-ID')} L.`.trim(),
          link: '/jetty/penerimaan-langsung',
          type: 'penerimaan',
          refType: 'penerimaan',
          refId: p.id,
        });
      } catch (_) { /* notifikasi tidak boleh menggagalkan respons */ }
    }
    res.json(updated.rows[0]);
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    next(e);
  } finally { client.release(); }
});

/** PUT /penerimaan/:id/tolak-langsung - admin */
router.put('/:id/tolak-langsung', requireRole('admin', 'super_admin'), async (req, res, next) => {
  try {
    const { alasan } = req.body || {};
    if (!alasan || String(alasan).trim().length < 3) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Alasan penolakan wajib diisi' });
    }
    const updated = await db.query(
      `UPDATE penerimaan SET status = 'ditolak', keterangan = $1 WHERE id = $2 AND status = 'menunggu_validasi_admin' AND sumber_penerimaan = 'sumber_tidak_resmi' RETURNING *`,
      [alasan.trim(), req.params.id]
    );
    if (!updated.rows[0]) return res.status(409).json({ error: 'INVALID_STATE' });
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `Penerimaan — ${updated.rows[0].nomor || req.params.id}`, req,
      refType: 'penerimaan', refId: req.params.id, statusFrom: 'menunggu_validasi_admin', statusTo: 'ditolak',
      meta: { nomor: updated.rows[0].nomor, alasan: alasan.trim(), jalur: 'langsung' } });
    if (updated.rows[0].dicatat_oleh_jetty_id) {
      try {
        await createNotification(db, {
          userId: updated.rows[0].dicatat_oleh_jetty_id,
          judul: 'Penerimaan langsung ditolak',
          pesan: `Penerimaan ${updated.rows[0].nomor || ''} ditolak admin. Alasan: ${alasan.trim()}`.trim(),
          link: '/jetty/penerimaan-langsung',
          type: 'penerimaan',
          refType: 'penerimaan',
          refId: updated.rows[0].id,
        });
      } catch (_) { /* notifikasi tidak boleh menggagalkan respons */ }
    }
    res.json(updated.rows[0]);
  } catch (e) { next(e); }
});

/** PUT /penerimaan/:id/batal-langsung - jetty pencatat membatalkan sebelum divalidasi admin */
router.put('/:id/batal-langsung', requireRole('jetty'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      "SELECT * FROM penerimaan WHERE id = $1 AND sumber_penerimaan = 'sumber_tidak_resmi'",
      [req.params.id]
    );
    const p = rows[0];
    if (!p) return res.status(404).json({ error: 'NOT_FOUND', message: 'Penerimaan tidak ditemukan.' });
    const tr = assertTransition('penerimaan', p.status, 'dibatalkan');
    if (tr) return res.status(409).json({ error: 'INVALID_STATE', message: 'Hanya penerimaan yang masih menunggu validasi admin yang bisa dibatalkan.' });
    if (String(p.dicatat_oleh_jetty_id) !== String(req.user.id)) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Anda hanya dapat membatalkan penerimaan yang Anda catat sendiri.' });
    }
    const alasan = req.body?.alasan ? String(req.body.alasan).trim() : null;
    const keterangan = alasan ? `Dibatalkan oleh pencatat: ${alasan}` : 'Dibatalkan oleh pencatat.';
    const updated = await db.query(
      `UPDATE penerimaan SET status = 'dibatalkan', keterangan = $1, updated_at = NOW()
        WHERE id = $2 AND status = 'menunggu_validasi_admin' AND dicatat_oleh_jetty_id = $3
        RETURNING *`,
      [keterangan, p.id, req.user.id]
    );
    if (!updated.rows[0]) return res.status(409).json({ error: 'INVALID_STATE', message: 'Penerimaan tidak bisa dibatalkan.' });
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `Penerimaan — ${p.nomor || p.id}`, req,
      refType: 'penerimaan', refId: p.id, statusFrom: 'menunggu_validasi_admin', statusTo: 'dibatalkan',
      meta: { nomor: p.nomor, jalur: 'langsung', alasan: alasan || null } });
    res.json(updated.rows[0]);
  } catch (e) { next(e); }
});

/** Upload bukti pembelian (set bukti_pembelian url) */
router.put('/:id/bukti', requireRole('admin', 'kapten'), async (req, res, next) => {
  try {
    const { bukti } = req.body || {};
    if (!bukti) return res.status(400).json({ error: 'VALIDATION', message: 'URL bukti wajib diisi.' });
    const { rows } = await db.query('SELECT id, status FROM penerimaan WHERE id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Penerimaan tidak ditemukan.' });
    if (['valid', 'tervalidasi', 'ditolak', 'dibatalkan'].includes(rows[0].status)) {
      return res.status(400).json({ error: 'STATUS_LOCKED', message: 'Bukti tidak dapat diubah karena penerimaan sudah berstatus final.' });
    }
    const updated = await db.query('UPDATE penerimaan SET bukti_pembelian = $1 WHERE id = $2 RETURNING *', [bukti, req.params.id]);
    res.json(updated.rows[0]);
  } catch (e) { next(e); }
});

// Tolak penerimaan resmi (status menunggu/dikonfirmasi)  sebelum divalidasi
router.put('/:id/tolak', requireRole('admin', 'super_admin'), async (req, res, next) => {
  try {
    const { alasan } = req.body || {};
    const { rows } = await db.query(
      `UPDATE penerimaan SET status = 'ditolak', keterangan = COALESCE($1, keterangan)
        WHERE id = $2 AND status IN ('menunggu','dikonfirmasi') RETURNING *`,
      [alasan || null, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Penerimaan tidak ditemukan atau sudah divalidasi.' });
    const p = rows[0];
    if (p.kapten_id) {
      try {
        await createNotification(db, {
          userId: p.kapten_id,
          judul: 'Penerimaan ditolak',
          pesan: `Penerimaan ${p.nomor || ''} ditolak admin.${alasan ? ` Alasan: ${alasan}` : ''}`.trim(),
          link: '/kapten/riwayat',
          type: 'penerimaan',
          refType: 'penerimaan',
          refId: p.id,
        });
      } catch (_) { /* notifikasi tidak boleh menggagalkan penolakan */ }
    }
    res.json(p);
  } catch (e) { next(e); }
});


/** Batalkan/reversal penerimaan yang sudah tervalidasi (admin). Stok dikembalikan via mutasi koreksi. */
router.put('/:id/batal-validasi', requireRole('admin', 'super_admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    const alasan = String(req.body?.alasan || '').trim();
    if (alasan.length < 5) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Alasan pembatalan/koreksi wajib diisi (minimal 5 karakter).' });
    }
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM penerimaan WHERE id = $1 FOR UPDATE', [req.params.id]);
    const p = rows[0];
    if (!p) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Penerimaan tidak ditemukan.' }); }
    const tr = assertTransition('penerimaan', p.status, 'dibatalkan');
    if (tr) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INVALID_STATE', message: `Hanya penerimaan berstatus "tervalidasi" yang bisa dibatalkan dengan reversal stok. Status saat ini: "${p.status}".` });
    }
    if (p.tugas_pengambilan_id) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'LINKED_TASK', message: 'Penerimaan ini terkait tugas pengambilan yang sudah diverifikasi. Gunakan koreksi stok manual bila diperlukan.' });
    }

    const tank = await client.query('SELECT * FROM tangki WHERE id = $1 FOR UPDATE', [p.tangki_id]);
    if (!tank.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki tidak ditemukan.' }); }
    const tk = tank.rows[0];
    const saldoSebelum = Number(tk.stok_saat_ini || 0);
    const jumlah = Number(p.jumlah || 0);
    const saldoSesudah = saldoSebelum - jumlah;
    if (saldoSesudah < 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INSUFFICIENT_STOCK', message: `Stok tangki ${tk.kode} saat ini (${saldoSebelum} L) tidak cukup untuk membalik penerimaan ${jumlah} L. Gunakan koreksi stok manual.` });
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

    await client.query(
      `INSERT INTO stok_mutasi (tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan)
       VALUES ($1,'keluar',$2,$3,$4,'reversal_penerimaan',$5,$6)`,
      [tk.id, jumlah, saldoSebelum, saldoSesudah, p.id, `Reversal pembatalan penerimaan ${p.nomor || ''}: ${alasan}`.trim()]
    );

    const updated = await client.query(
      `UPDATE penerimaan SET status = 'dibatalkan', keterangan = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [p.id, `Dibatalkan/reversal: ${alasan}`]
    );

    await client.query('COMMIT');
    await logAudit({
      tipe: 'transaksi', aksi: 'koreksi', target: `Penerimaan - ${p.nomor || p.id}`,
      detail: { nomor: p.nomor, tangki_id: p.tangki_id, jumlah, saldo_sebelum: saldoSebelum, saldo_sesudah: saldoSesudah, alasan },
      req, refType: 'penerimaan', refId: p.id, statusFrom: p.status, statusTo: 'dibatalkan',
      meta: { nomor: p.nomor, jumlah, alasan },
    });
    res.json({ message: 'Penerimaan tervalidasi dibatalkan dan stok dikembalikan.', data: updated.rows[0] });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});
module.exports = router;