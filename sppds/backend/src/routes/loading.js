const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { menuGate } = require('../middleware/permission');
const { getSettings, notifOn, notifyRole, calcSelisih } = require('../helpers');
const { notifyRoles, dayBucket, cleanupSpjNotifications } = require('../services/notifications');
const { transaksiAudit, logAudit } = require('../audit');
const { assertTransition } = require('../helpers/statusTransitions');

const router = Router();
router.use(requireAuth);
router.use(menuGate(['loading', 'antrian']));
router.use(transaksiAudit('Loading'));

const BASE_SELECT = `
  SELECT l.*, s.nomor AS spj_nomor, s.jumlah_perintah, s.tanggal_pengiriman, s.is_self_pickup, s.customer_vessel, t.kode AS tangki,
         js.nama AS jenis_solar, c.nama AS customer,
         u.nama AS jetty_user, tr.nomor_polisi AS truk_plat,
         lt.nomor_polisi AS loading_truk_plat, sup.nama AS loading_supir
    FROM loading l
    JOIN spj s ON s.id = l.spj_id
    JOIN tangki t ON t.id = l.tangki_id
    LEFT JOIN jenis_solar js ON js.id = s.jenis_solar_id
    LEFT JOIN customers c ON c.id = s.customer_id
    LEFT JOIN users u ON u.id = l.jetty_user_id
    LEFT JOIN truk tr ON tr.id = s.truk_id
    LEFT JOIN truk lt ON lt.id = l.truk_id
    LEFT JOIN supir sup ON sup.id = l.supir_id
`;

router.get('/', requireRole('admin', 'jetty', 'supir'), async (req, res, next) => {
  try {
    const { status, tanggal } = req.query;
    const conds = [];
    const params = [];
    if (status) { conds.push(`l.status = $${params.length + 1}`); params.push(status); }
    if (tanggal) { conds.push(`s.tanggal_pengiriman = $${params.length + 1}`); params.push(tanggal); }
    const where = conds.length ? ' WHERE ' + conds.join(' AND ') : '';
    const { rows } = await db.query(`${BASE_SELECT}${where} ORDER BY l.created_at DESC LIMIT 300`, params);
    res.json({ data: rows, total: rows.length });
  } catch (e) { next(e); }
});

router.get('/:id', requireRole('admin', 'jetty'), async (req, res, next) => {
  try {
    const { rows } = await db.query(`${BASE_SELECT} WHERE l.id = $1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'Loading tidak ditemukan.' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

/** POST — auto dibuat saat SPJ status menunggu_loading / oleh admin */
router.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const { spj_id, tangki_id, volume_diminta, truk_id } = req.body || {};
    let { supir_id } = req.body || {};
    if (!spj_id || !tangki_id) return res.status(400).json({ error: 'VALIDATION', message: 'spj_id dan tangki_id wajib diisi.' });
    const spj = await db.query('SELECT * FROM spj WHERE id = $1', [spj_id]);
    if (!spj.rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'SPJ tidak ditemukan.' });
    if (['dibatalkan','selesai','dalam_perjalanan','tiba'].includes(spj.rows[0].status)) {
      return res.status(409).json({ error: 'INVALID_STATE', message: `SPJ berstatus "${spj.rows[0].status}" tidak bisa dibuatkan antrian loading.` });
    }
    const selfPickup = !!spj.rows[0].is_self_pickup;
    const st = await db.query('SELECT truk_id, supir_id FROM spj_truk WHERE spj_id = $1', [spj_id]);
    const multi = st.rows.length > 1;
    if (multi && !truk_id && !selfPickup) return res.status(400).json({ error: 'VALIDATION', message: 'SPJ multi-truk: pilih truk untuk antrian loading ini.' });
    if (truk_id) {
      const m = st.rows.find((r) => r.truk_id === truk_id);
      if (!m) return res.status(409).json({ error: 'INVALID_TRUCK', message: 'Truk tidak terdaftar pada SPJ ini.' });
      supir_id = m.supir_id || supir_id || null;
      const dup = await db.query(
        `SELECT id FROM loading WHERE spj_id = $1 AND truk_id = $2 AND status IN ('menunggu','proses','selesai') LIMIT 1`,
        [spj_id, truk_id]
      );
      if (dup.rows[0]) return res.status(409).json({ error: 'DUPLICATE_LOADING', message: 'Antrian loading untuk truk ini sudah ada.' });
    } else {
      // self-pickup atau tanpa truk: cegah duplikat per SPJ (truk_id IS NULL)
      const dup = await db.query(
        `SELECT id FROM loading WHERE spj_id = $1 AND truk_id IS NULL AND status IN ('menunggu','proses','selesai') LIMIT 1`,
        [spj_id]
      );
      if (dup.rows[0]) return res.status(409).json({ error: 'DUPLICATE_LOADING', message: 'Antrian loading untuk SPJ ini sudah ada.' });
      if (!selfPickup && !supir_id) {
        supir_id = st.rows[0]?.supir_id || spj.rows[0].supir_id || null;
      }
    }
    if (!selfPickup && !supir_id) return res.status(400).json({ error: 'VALIDATION', message: 'Supir untuk antrian loading tidak ditemukan.' });
    const tangki = await db.query('SELECT id, kode, jenis_solar_id, stok_saat_ini, kapasitas, status, is_active FROM tangki WHERE id = $1', [tangki_id]);
    if (!tangki.rows[0] || !tangki.rows[0].is_active) return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki tidak ditemukan/aktif.' });
    const tk = tangki.rows[0];
    if (spj.rows[0].jenis_solar_id && tk.jenis_solar_id && String(tk.jenis_solar_id) !== String(spj.rows[0].jenis_solar_id)) {
      return res.status(409).json({ error: 'TANK_TYPE_CONFLICT', message: 'Jenis solar tangki tidak sesuai dengan jenis solar pada SPJ.' });
    }
    let volDiminta = volume_diminta ? Number(volume_diminta) : null;
    if (!volDiminta && truk_id) {
      const tr = await db.query('SELECT kapasitas FROM truk WHERE id = $1', [truk_id]);
      if (tr.rows[0]?.kapasitas) volDiminta = Number(tr.rows[0].kapasitas);
    }
    if (!volDiminta) volDiminta = Number(spj.rows[0].jumlah_perintah);
    const { rows } = await db.query(
      `INSERT INTO loading (spj_id, tangki_id, volume_diminta, volume_aktual, truk_id, supir_id, status)
       VALUES ($1,$2,$3,NULL,$4,$5,'menunggu') RETURNING *`,
      [spj_id, tangki_id, volDiminta, truk_id || null, supir_id]
    );
    await logAudit({ tipe: 'transaksi', aksi: 'tambah', target: `Loading — SPJ ${spj.rows[0].nomor || spj_id}`, req,
      refType: 'loading', refId: rows[0].id, statusTo: 'menunggu',
      meta: { spj_id, tangki_id, truk_id: truk_id || null, volume_diminta: volDiminta } });
    try {
      const settings = await getSettings();
      if (notifOn(settings, 'loading_baru')) {
        const nomorSpj = spj.rows[0].nomor || spj_id;
        const trukLabel = truk_id ? (await db.query('SELECT nomor_polisi FROM truk WHERE id = $1', [truk_id])).rows[0]?.nomor_polisi : (selfPickup ? 'Ambil sendiri' : null);
        const msg = `Antrian loading baru untuk SPJ ${nomorSpj} (Tangki ${tk.kode}, ${Number(volDiminta).toLocaleString('id-ID')} L${trukLabel ? `, ${trukLabel}` : ''}).`;
        await notifyRole(db, 'jetty', 'Antrian loading baru', msg, '/jetty/antrian', {
          type: 'loading_baru',
          refType: 'loading',
          refId: rows[0].id,
        });
      }
    } catch (_) { /* notifikasi tidak boleh menggagalkan pembuatan antrian */ }
    res.status(201).json(rows[0]);
  } catch (e) { next(e); }
});

/** Mulai loading — jetty */
router.put('/:id/mulai', requireRole('jetty', 'admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM loading WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Loading tidak ditemukan.' }); }
    const tr = assertTransition('loading', rows[0].status, 'proses');
    if (tr) {
      await client.query('ROLLBACK');
      return res.status(409).json(tr);
    }
    const updated = await client.query(
      `UPDATE loading SET status = 'proses', started_at = NOW(), jetty_user_id = $1 WHERE id = $2 RETURNING *`,
      [req.user.id, req.params.id]
    );
    await client.query(`UPDATE spj SET status = 'loading', updated_at = NOW() WHERE id = $1`, [rows[0].spj_id]);
    await client.query('COMMIT');
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `Loading — ${req.params.id}`, req,
      refType: 'loading', refId: req.params.id, statusFrom: 'menunggu', statusTo: 'proses',
      meta: { spj_id: rows[0].spj_id } });
    res.json(updated.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

/** Selesai loading — jetty. Stok keluar + mutasi + buat pengiriman 'belum_berangkat'
 *  (SPJ tetap 'loading' sampai supir konfirmasi berangkat) */
router.put('/:id/selesai', requireRole('jetty', 'admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const body = req.body || {};
    const num = (v) => { if (v === '' || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
    const volume_aktual = num(body.volume_aktual);
    const nomor_segel_atas = body.nomor_segel_atas;
    const nomor_segel_bawah = body.nomor_segel_bawah;
    const temperatur = num(body.temperatur);
    const density = num(body.density);
    const flashpoint = num(body.flashpoint);
    const water_content = num(body.water_content);
    const bukti_url = body.bukti_url || null;
    const selisih_alasan = body.selisih_alasan ? String(body.selisih_alasan).trim() : null;
    // Satu bukti serah terima / loading juga menjadi bukti selisih bila ada selisih volume.
    const selisih_bukti_url = bukti_url || body.selisih_bukti_url || null;
    const { rows } = await client.query('SELECT * FROM loading WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Loading tidak ditemukan.' }); }
    const ld = rows[0];
    const tr = assertTransition('loading', ld.status, 'selesai');
    if (tr) {
      await client.query('ROLLBACK');
      return res.status(409).json(tr);
    }
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    const isOwner = !ld.jetty_user_id || String(ld.jetty_user_id) === String(req.user.id);
    if (!isOwner && !isAdmin) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Loading ini sedang ditangani petugas lain. Hanya petugas yang memulai atau admin yang dapat menyelesaikannya.' });
    }
    // Untuk pengambilan sendiri (self-pickup), bukti serah terima wajib
    const spjRow = await client.query('SELECT is_self_pickup FROM spj WHERE id = $1', [ld.spj_id]);
    const isSelfPickup = !!spjRow.rows[0]?.is_self_pickup;
    if (isSelfPickup && !bukti_url) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Bukti serah terima wajib diupload untuk pengambilan sendiri.' });
    }
    // kunci & ambil tangki sumber agar stok tidak berubah saat proses berlangsung
    const tank = await client.query('SELECT * FROM tangki WHERE id = $1 FOR UPDATE', [ld.tangki_id]);
    if (!tank.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki sumber tidak ditemukan.' }); }
    const tk = tank.rows[0];
    const vol = Number(volume_aktual ?? ld.volume_diminta);
    if (!Number.isFinite(vol) || vol <= 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Volume aktual harus angka lebih besar dari 0.' });
    }
    if (Number(tk.stok_saat_ini) < vol) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INSUFFICIENT_STOCK', message: `Stok tangki ${tk.kode} hanya ${tk.stok_saat_ini} L.` });
    }

    const settings = await getSettings();
    const selisihInfo = calcSelisih(ld.volume_diminta, vol, settings, selisih_alasan, selisih_bukti_url);
    if (selisihInfo.perluPenjelasan) {
      const wajibAlasan = String(settings?.selisih_wajib_alasan ?? '1') !== '0';
      const wajibBukti = String(settings?.selisih_wajib_bukti ?? '0') !== '0';
      if (wajibAlasan && !String(selisih_alasan || '').trim()) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'VALIDATION', message: 'Selisih volume melebihi toleransi. Alasan selisih wajib diisi.' });
      }
      if (wajibBukti && !String(selisih_bukti_url || '').trim()) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'VALIDATION', message: 'Selisih volume melebihi toleransi. Bukti serah terima / loading wajib diupload.' });
      }
    }

    const saldoSebelum = Number(tk.stok_saat_ini);
    const saldoSesudah = saldoSebelum - vol;
    await client.query(
      `UPDATE tangki SET stok_saat_ini = $1::numeric,
         status = CASE WHEN $1::numeric <= 0 THEN 'kosong'::stok_status
                       WHEN $1::numeric < batas_minimum THEN 'rendah'::stok_status
                       WHEN $1::numeric < batas_minimum * 2 THEN 'waspada'::stok_status
                       ELSE 'normal'::stok_status END,
         jenis_solar_id = CASE WHEN $1::numeric <= 0 THEN NULL ELSE jenis_solar_id END,
         updated_at = NOW() WHERE id = $2`,
      [saldoSesudah, ld.tangki_id]
    );
    await client.query(
      `INSERT INTO stok_mutasi (tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan)
       VALUES ($1,'keluar',$2,$3,$4,'loading',$5,$6)`,
      [ld.tangki_id, vol, saldoSebelum, saldoSesudah, ld.id, `Loading SPJ untuk ${'pengiriman'} (vol ${vol} L)`]
    );
    // update spj: detail kualitas. Status sengaja TIDAK diubah ke 'dalam_perjalanan'
    // di sini — truk belum meninggalkan jetty. SPJ baru menjadi 'dalam_perjalanan'
    // ketika supir mengonfirmasi keberangkatan (PUT /api/pengiriman/:id/berangkat).
    await client.query(
      `UPDATE spj SET updated_at = NOW(),
         nomor_segel_atas = COALESCE($1, nomor_segel_atas), nomor_segel_bawah = COALESCE($2, nomor_segel_bawah),
         temperatur = COALESCE($3, temperatur), density = COALESCE($4, density),
         flashpoint = COALESCE($5, flashpoint), water_content = COALESCE($6, water_content)
       WHERE id = $7`,
      [nomor_segel_atas, nomor_segel_bawah, temperatur, density, flashpoint, water_content, ld.spj_id]
    );
    const updated = await client.query(
      `UPDATE loading SET status = 'selesai', volume_aktual = $1, completed_at = NOW(), bukti_url = COALESCE($3, bukti_url),
         selisih_volume = $4, selisih_alasan = $5, selisih_bukti_url = $6, selisih_status = $7
       WHERE id = $2 RETURNING *`,
      [vol, ld.id, bukti_url, selisihInfo.selisih, selisih_alasan, selisih_bukti_url, selisihInfo.status]
    );
    // buat pengiriman per antrian loading (satu SPJ multi-truk = banyak pengiriman, satu per loading)
    const spj = await client.query('SELECT * FROM spj WHERE id = $1', [ld.spj_id]);
    const spjSelfPickup = !!spj.rows[0]?.is_self_pickup;
    if (spjSelfPickup) {
      // Ambil sendiri: pengiriman otomatis selesai (tanpa konfirmasi supir)
      await client.query(
        `INSERT INTO pengiriman (spj_id, supir_id, status, is_self_pickup, customer_vessel, jumlah_diterima, waktu_berangkat, waktu_tiba, completed_at, bukti_surat_jalan)
         VALUES ($1, NULL, 'selesai', true, $2, $3, NOW(), NOW(), NOW(), $4)`,
        [ld.spj_id, spj.rows[0]?.customer_vessel || null, vol, bukti_url]
      );
      // SPJ selesai jika semua pengiriman selesai
      const unfinished = await client.query(`SELECT id FROM pengiriman WHERE spj_id = $1 AND status <> 'selesai'`, [ld.spj_id]);
      if (!unfinished.rows[0]) {
        await client.query(`UPDATE spj SET status = 'selesai', updated_at = NOW() WHERE id = $1`, [ld.spj_id]);
        await client.query(`UPDATE permintaan SET status = 'selesai', updated_at = NOW() WHERE id = (SELECT permintaan_id FROM spj WHERE id = $1)`, [ld.spj_id]);
        await cleanupSpjNotifications(client, ld.spj_id);
      }
    } else {
      let supirId = ld.supir_id;
      if (!supirId && ld.truk_id) {
        const st = await client.query('SELECT supir_id FROM spj_truk WHERE spj_id = $1 AND truk_id = $2', [ld.spj_id, ld.truk_id]);
        supirId = st.rows[0]?.supir_id || null;
      }
      if (!supirId) supirId = spj.rows[0] ? spj.rows[0].supir_id : null;
      if (supirId) {
        await client.query('SAVEPOINT pengiriman_ins');
        try {
          await client.query(
            `INSERT INTO pengiriman (spj_id, supir_id, truk_id, status) VALUES ($1, $2, $3, 'belum_berangkat')`,
            [ld.spj_id, supirId, ld.truk_id || null]
          );
          await client.query('RELEASE SAVEPOINT pengiriman_ins');
        } catch (_) {
          await client.query('ROLLBACK TO SAVEPOINT pengiriman_ins');
          await client.query(
            `INSERT INTO pengiriman (spj_id, supir_id, status) VALUES ($1, $2, 'belum_berangkat')`,
            [ld.spj_id, supirId]
          );
        }
      }
      if (supirId) {
        await client.query(
          `INSERT INTO notifications (user_id, judul, pesan, link)
           SELECT s.user_id, 'Loading selesai', 'Truk Anda selesai loading. Konfirmasi keberangkatan sebelum berangkat.', '/supir/tugas'
             FROM supir s WHERE s.id = $1 AND s.user_id IS NOT NULL`,
          [supirId]
        );
      }
    }
    await client.query(
      `INSERT INTO notifications (user_id, judul, pesan, link)
       SELECT user_id, 'Loading selesai', 'Truk selesai loading dan siap berangkat dari jetty.', '/admin/pengiriman'
         FROM spj WHERE id = $1 AND user_id IS NOT NULL`,
      [ld.spj_id]
    );
    // Notifikasi stok minimum bila stok turun di bawah batas
    if (saldoSesudah < Number(tk.batas_minimum) && notifOn(settings, 'stok_min')) {
      const pesanStok = `Stok Tangki ${tk.kode} sudah di bawah batas minimum (${saldoSesudah} L).`;
      await notifyRole(client, 'admin', 'Stok minimum', pesanStok, '/admin/monitoring-stok');
      await notifyRole(client, 'pimpinan', 'Stok minimum', pesanStok, '/pimpinan/reorder');
    }
    await client.query('COMMIT');
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `Loading — ${ld.id}`, req,
      refType: 'loading', refId: ld.id, statusFrom: ld.status, statusTo: 'selesai',
      meta: { spj_id: ld.spj_id, tangki_id: ld.tangki_id, volume_diminta: Number(ld.volume_diminta), volume_aktual: vol, selisih_volume: selisihInfo.selisih, selisih_status: selisihInfo.status } });
    if (selisihInfo.status === 'perlu_penjelasan') {
      try {
        await notifyRoles(db, ['admin', 'pimpinan'], {
          judul: 'Selisih volume perlu penjelasan',
          pesan: `Loading SPJ ${spj.rows[0]?.nomor || ld.spj_id} (Tangki ${tk.kode}) selisih ${selisihInfo.selisih > 0 ? '+' : ''}${selisihInfo.selisih} L. Diminta ${Number(ld.volume_diminta)} L, aktual ${vol} L.`,
          linkByRole: { admin: '/admin/loading', pimpinan: '/pimpinan/laporan?type=selisih' },
          type: 'selisih_volume',
          severity: 'warning',
          refType: 'loading',
          refId: ld.id,
          dedupeKey: `selisih:loading:${ld.id}:${dayBucket()}`,
          meta: { spj_id: ld.spj_id, selisih_volume: selisihInfo.selisih, selisih_status: selisihInfo.status },
        });
      } catch (_) { /* notifikasi tidak boleh menggagalkan transaksi */ }
    }
    res.json(updated.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});


/** Batalkan/reversal loading selesai (admin). Hanya bila pengiriman belum berangkat. */
router.put('/:id/batal', requireRole('admin', 'super_admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    const alasan = String(req.body?.alasan || '').trim();
    if (alasan.length < 5) return res.status(400).json({ error: 'VALIDATION', message: 'Alasan pembatalan/reversal wajib diisi (minimal 5 karakter).' });

    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM loading WHERE id = $1 FOR UPDATE', [req.params.id]);
    const ld = rows[0];
    if (!ld) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Loading tidak ditemukan.' }); }
    const tr = assertTransition('loading', ld.status, 'dibatalkan');
    if (tr) { await client.query('ROLLBACK'); return res.status(409).json(tr); }

    // cari pengiriman terkait yang belum berangkat (tabel pengiriman tidak memiliki kolom truk_id)
    const dr = await client.query(
      `SELECT * FROM pengiriman WHERE spj_id = $1 AND status = 'belum_berangkat'
         AND ($2::uuid IS NULL OR supir_id = $2::uuid)
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [ld.spj_id, ld.supir_id || null]
    );
    const pengiriman = dr.rows[0];
    if (!pengiriman) {
      // kalau sudah berangkat/tiba/selesai, jangan reversal
      const any = await client.query(`SELECT status FROM pengiriman WHERE spj_id = $1 AND status <> 'dibatalkan' ORDER BY created_at DESC LIMIT 1`, [ld.spj_id]);
      if (any.rows[0] && any.rows[0].status !== 'belum_berangkat') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'TRIP_STARTED', message: `Pengiriman sudah "${any.rows[0].status}". Reversal loading tidak bisa dilakukan.` });
      }
      // jika tidak ada pengiriman, tetap izinkan reversal loading (kasus edge)
    }

    const vol = Number(ld.volume_aktual || 0);
    if (vol > 0) {
      const tank = await client.query('SELECT * FROM tangki WHERE id = $1 FOR UPDATE', [ld.tangki_id]);
      if (!tank.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki tidak ditemukan.' }); }
      const tk = tank.rows[0];
      const saldoSebelum = Number(tk.stok_saat_ini || 0);
      const saldoSesudah = saldoSebelum + vol;
      if (saldoSesudah > Number(tk.kapasitas)) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'KAPASITAS_TANGKI', message: `Kapasitas tangki ${tk.kode} tidak cukup untuk reversal loading.` });
      }
      await client.query(
        `UPDATE tangki SET stok_saat_ini = $1::numeric,
           status = CASE WHEN $1::numeric <= 0 THEN 'kosong'::stok_status
                         WHEN $1::numeric <= batas_minimum THEN 'rendah'::stok_status
                         WHEN $1::numeric < batas_minimum * 2 THEN 'waspada'::stok_status
                         ELSE 'normal'::stok_status END,
           jenis_solar_id = COALESCE(jenis_solar_id, $3),
           updated_at = NOW() WHERE id = $2`,
        [saldoSesudah, tk.id, null]
      );
      await client.query(
        `INSERT INTO stok_mutasi (tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan)
         VALUES ($1,'masuk',$2,$3,$4,'reversal_loading',$5,$6)`,
        [tk.id, vol, saldoSebelum, saldoSesudah, ld.id, `Reversal loading SPJ ${ld.spj_id}: ${alasan}`]
      );
    }

    await client.query(
      `UPDATE loading SET status = 'dibatalkan', keterangan = COALESCE(keterangan,'') || $2 WHERE id = $1`,
      [ld.id, (ld.keterangan ? '\n' : '') + `[DIBATALKAN/REVERSAL] ${alasan}`]
    );
    if (pengiriman) {
      await client.query(
        `UPDATE pengiriman SET status = 'dibatalkan', keterangan = $2, updated_at = NOW() WHERE id = $1`,
        [pengiriman.id, `Dibatalkan karena reversal loading: ${alasan}`]
      );
    }

    // hitung ulang status SPJ sederhana
    const stillActive = await client.query(
      `SELECT status FROM loading WHERE spj_id = $1 AND status IN ('menunggu','proses','selesai')`, [ld.spj_id]
    );
    const hasProses = stillActive.rows.some((r) => r.status === 'proses');
    const hasMenunggu = stillActive.rows.some((r) => r.status === 'menunggu');
    const hasSelesai = stillActive.rows.some((r) => r.status === 'selesai');
    let spjStatus = 'dijadwalkan';
    if (hasProses) spjStatus = 'loading';
    else if (hasMenunggu) spjStatus = 'menunggu_loading';
    else if (hasSelesai) spjStatus = 'loading'; // masih ada loading selesai aktif
    await client.query(`UPDATE spj SET status = $2, updated_at = NOW() WHERE id = $1 AND status NOT IN ('dalam_perjalanan','tiba','selesai','dibatalkan')`, [ld.spj_id, spjStatus]);

    await client.query('COMMIT');
    await logAudit({
      tipe: 'transaksi', aksi: 'koreksi', target: `Loading - ${ld.id}`,
      detail: { loading_id: ld.id, spj_id: ld.spj_id, tangki_id: ld.tangki_id, volume_aktual: vol, alasan, pengiriman_id: pengiriman?.id || null },
      req, refType: 'loading', refId: ld.id, statusFrom: ld.status, statusTo: 'dibatalkan',
      meta: { spj_id: ld.spj_id, alasan },
    });
    res.json({ message: 'Loading dibatalkan dan stok direversal.', loading_id: ld.id, pengiriman_id: pengiriman?.id || null });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});
module.exports = router;