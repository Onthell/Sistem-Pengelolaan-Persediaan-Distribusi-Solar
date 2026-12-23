const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { nextNomorTugasPengambilan } = require('../helpers');
const { createNotification } = require('../services/notifications');
const { logAudit } = require('../audit');
const { assertTransition } = require('../helpers/statusTransitions');
const auth = requireAuth; const roleGate = requireRole;

const router = express.Router();

// Hanya admin kapten supir
router.use(auth);

// Assignees untuk form Tugas Pengambilan (kapten/supir + status busy + info unit)
router.get('/assignees', roleGate('admin', 'super_admin'), async (req, res, next) => {
  try {
    const rawDate = String(req.query.tanggal || '').slice(0, 10);
    const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
    const { rows } = await db.query(
      `SELECT
         u.id, u.nama, u.role,
         EXISTS (
           SELECT 1 FROM tugas_pengambilan tp
            WHERE tp.assigned_to_id = u.id
              AND tp.status IN ('menunggu_berangkat','berangkat','tiba_supplier','menunggu_verifikasi_admin')
              AND tp.tanggal_tugas::date = $1::date
         ) AS busy,
         CASE
           WHEN u.role = 'supir' THEN COALESCE(tr.kode_truk || ' (' || tr.nomor_polisi || ')', NULL)
           WHEN u.role = 'kapten' THEN 'SPOB Bintang Samudera 002'
           ELSE NULL
         END AS unit,
         tr.kode_truk,
         tr.nomor_polisi,
         tr.kapasitas
       FROM users u
       LEFT JOIN LATERAL (
         SELECT tr2.kode_truk, tr2.nomor_polisi, tr2.kapasitas
           FROM truk tr2
           JOIN supir sp ON sp.id = tr2.supir_tetap_id
          WHERE tr2.is_active = true
            AND (sp.user_id = u.id OR LOWER(sp.nama) = LOWER(u.nama))
          ORDER BY CASE WHEN sp.user_id = u.id THEN 0 ELSE 1 END
          LIMIT 1
       ) tr ON u.role = 'supir'
       WHERE u.is_active = true AND u.role IN ('kapten','supir')
       ORDER BY u.role, u.nama`,
      [tanggal]
    );
    res.json({ data: rows, tanggal });
  } catch (e) { next(e); }
});

// List tugas pengambilan
router.get('/', async (req, res, next) => {
  try {
    const { role, id: userId } = req.user;
    const { status, tanggal_awal, tanggal_akhir } = req.query;
    const params = [];
    let where = '1=1';

    if (role === 'kapten' || role === 'supir') {
      params.push(userId);
      where += ` AND tp.assigned_to_id = $${params.length}`;
    } else if (role !== 'admin' && role !== 'pimpinan' && role !== 'super_admin') {
      return res.status(403).json({ error: 'FORBIDDEN' });
    }

    if (status) {
      params.push(status);
      where += ` AND tp.status = $${params.length}`;
    }
    if (tanggal_awal) {
      params.push(tanggal_awal);
      where += ` AND tp.tanggal_tugas >= $${params.length}`;
    }
    if (tanggal_akhir) {
      params.push(tanggal_akhir);
      where += ` AND tp.tanggal_tugas <= $${params.length}`;
    }

    const { rows } = await db.query(
      `SELECT tp.*,
              s.nama AS supplier_nama,
              js.nama AS jenis_solar_nama,
              COALESCE((SELECT string_agg(t2.kode, ', ' ORDER BY t2.kode) FROM tugas_pengambilan_tangki tt JOIN tangki t2 ON t2.id = tt.tangki_id WHERE tt.tugas_id = tp.id), t.kode) AS tangki_nama,
              COALESCE((SELECT json_agg(json_build_object('tangki_id', tt.tangki_id, 'kode', t2.kode, 'jumlah_rencana', tt.jumlah_rencana) ORDER BY t2.kode) FROM tugas_pengambilan_tangki tt JOIN tangki t2 ON t2.id = tt.tangki_id WHERE tt.tugas_id = tp.id),
                       CASE WHEN tp.tangki_tujuan_id IS NOT NULL THEN json_build_array(json_build_object('tangki_id', t.id, 'kode', t.kode, 'jumlah_rencana', tp.jumlah_rencana)) END) AS tangki_detail,
              u.nama AS assigned_nama, u.username AS assigned_username
         FROM tugas_pengambilan tp
         LEFT JOIN suppliers s ON s.id = tp.supplier_id
         LEFT JOIN jenis_solar js ON js.id = tp.jenis_solar_id
         LEFT JOIN tangki t ON t.id = tp.tangki_tujuan_id
         LEFT JOIN users u ON u.id = tp.assigned_to_id
        WHERE ${where}
        ORDER BY tp.tanggal_tugas DESC, tp.created_at DESC`,
      params
    );
    res.json({ data: rows });
  } catch (e) { next(e); }
});

// Detail
router.get('/:id', async (req, res, next) => {
  try {
    const { role, id: userId } = req.user;
    const { rows } = await db.query(
      `SELECT tp.*,
              s.nama AS supplier_nama,
              js.nama AS jenis_solar_nama,
              COALESCE((SELECT string_agg(t2.kode, ', ' ORDER BY t2.kode) FROM tugas_pengambilan_tangki tt JOIN tangki t2 ON t2.id = tt.tangki_id WHERE tt.tugas_id = tp.id), t.kode) AS tangki_nama,
              COALESCE((SELECT json_agg(json_build_object('tangki_id', tt.tangki_id, 'kode', t2.kode, 'jumlah_rencana', tt.jumlah_rencana) ORDER BY t2.kode) FROM tugas_pengambilan_tangki tt JOIN tangki t2 ON t2.id = tt.tangki_id WHERE tt.tugas_id = tp.id),
                       CASE WHEN tp.tangki_tujuan_id IS NOT NULL THEN json_build_array(json_build_object('tangki_id', t.id, 'kode', t.kode, 'jumlah_rencana', tp.jumlah_rencana)) END) AS tangki_detail,
              u.nama AS assigned_nama, u.username AS assigned_username
         FROM tugas_pengambilan tp
         LEFT JOIN suppliers s ON s.id = tp.supplier_id
         LEFT JOIN jenis_solar js ON js.id = tp.jenis_solar_id
         LEFT JOIN tangki t ON t.id = tp.tangki_tujuan_id
         LEFT JOIN users u ON u.id = tp.assigned_to_id
        WHERE tp.id = $1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND' });
    if ((role === 'kapten' || role === 'supir') && rows[0].assigned_to_id !== userId) {
      return res.status(403).json({ error: 'Bukan tugas Anda' });
    }
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// Buat tugas (admin)
router.post('/', roleGate('admin', 'super_admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    const { assigned_to_id, supplier_id, jenis_solar_id, tangki_tujuan_id, jumlah_rencana, tangki: tangkiInput, tanggal_tugas, keterangan, langsung_verifikasi, jumlah_verifikasi, unit, bukti_pengambilan_url, estimasi_hari, estimasi_jam } = req.body;
    let tangkiList = Array.isArray(tangkiInput) ? tangkiInput.map((t) => ({ tangki_id: t.tangki_id || t.tangki_tujuan_id, jumlah_rencana: Number(t.jumlah_rencana) })) : [];
    if (!tangkiList.length && tangki_tujuan_id) {
      tangkiList = [{ tangki_id: tangki_tujuan_id, jumlah_rencana: Number(jumlah_rencana) }];
    }
    if (!assigned_to_id || !supplier_id || !jenis_solar_id || !tangkiList.length) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Data wajib belum lengkap' });
    }
    for (const t of tangkiList) {
      if (!t.tangki_id || !Number.isFinite(t.jumlah_rencana) || t.jumlah_rencana <= 0) {
        return res.status(400).json({ error: 'VALIDATION', message: 'Setiap tangki wajib memiliki jumlah > 0' });
      }
    }
    const tangkiIds = tangkiList.map((t) => String(t.tangki_id));
    const dupTangki = tangkiIds.find((id, i) => tangkiIds.indexOf(id) !== i);
    if (dupTangki) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Tangki tujuan tidak boleh duplikat. Pilih tangki yang berbeda untuk setiap baris.' });
    }
    const totalRencana = tangkiList.reduce((a, t) => a + t.jumlah_rencana, 0);
    if (!Number.isFinite(totalRencana) || totalRencana <= 0) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah rencana tidak valid' });
    }
    const estHari = Number(estimasi_hari);
    const estJam = Number(estimasi_jam);
    if (!Number.isInteger(estHari) || !Number.isInteger(estJam) || estHari < 0 || estJam < 0 || estJam > 23 || (estHari === 0 && estJam === 0)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Estimasi durasi wajib diisi (hari >= 0, jam 0-23, dan total durasi > 0).' });
    }
    const { rows: au } = await client.query('SELECT role FROM users WHERE id = $1 AND is_active', [assigned_to_id]);
    if (!au[0] || (au[0].role !== 'kapten' && au[0].role !== 'supir')) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Hanya bisa ditugaskan ke Kapten atau Supir' });
    }
    // Blokir keras: kapasitas truk tetap supir harus cukup untuk total rencana
    if (au[0].role === 'supir') {
      const { rows: trRows } = await client.query(
        `SELECT tr.kode_truk, tr.nomor_polisi, tr.kapasitas
           FROM truk tr
           JOIN supir sp ON sp.id = tr.supir_tetap_id
          WHERE (sp.user_id = $1 OR LOWER(sp.nama) = LOWER((SELECT nama FROM users WHERE id = $1)))
            AND tr.is_active = true
          ORDER BY CASE WHEN sp.user_id = $1 THEN 0 ELSE 1 END
          LIMIT 1`,
        [assigned_to_id]
      );
      const truk = trRows[0];
      if (truk && truk.kapasitas != null) {
        const cap = Number(truk.kapasitas);
        if (Number.isFinite(cap) && cap > 0 && totalRencana > cap) {
          return res.status(409).json({
            error: 'KAPASITAS_TRUK',
            message: `Kapasitas truk tidak mencukupi. ${truk.kode_truk || 'Truk'} (${truk.nomor_polisi || '-'}, ${cap.toLocaleString('id-ID')} L) tidak dapat mengangkut ${totalRencana.toLocaleString('id-ID')} L. Pecah tugas atau pilih unit lain.`
          });
        }
      }
    }
    // Cek kapasitas tiap tangki tujuan terhadap jumlah rencananya
    for (const t of tangkiList) {
      const tank = await client.query('SELECT kode, kapasitas, stok_saat_ini FROM tangki WHERE id = $1', [t.tangki_id]);
      if (tank.rows[0]) {
        const sisa = Number(tank.rows[0].kapasitas) - Number(tank.rows[0].stok_saat_ini);
        if (t.jumlah_rencana > sisa) {
          return res.status(409).json({ error: 'KAPASITAS_TANGKI', message: `Kapasitas tangki tidak mencukupi. Tangki ${tank.rows[0].kode} hanya tersedia ${sisa} L.` });
        }
      }
    }
    await client.query('BEGIN');
    // Cegah double-booking pada tanggal yang sama: satu Kapten/Supir tidak boleh
    // punya tugas aktif di tanggal tugas yang sama. Tanggal berbeda tetap boleh.
    const taskDate = (typeof tanggal_tugas === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tanggal_tugas))
      ? tanggal_tugas
      : new Date().toISOString().slice(0, 10);
    const { rows: busyRows } = await client.query(
      `SELECT id, nomor, status, tanggal_tugas FROM tugas_pengambilan
        WHERE assigned_to_id = $1
          AND status IN ('menunggu_berangkat','berangkat','tiba_supplier','menunggu_verifikasi_admin')
          AND tanggal_tugas::date = $2::date
        FOR UPDATE`,
      [assigned_to_id, taskDate]
    );
    if (busyRows.length) {
      await client.query('ROLLBACK');
      const b = busyRows[0];
      return res.status(409).json({
        error: 'DOUBLE_BOOKING',
        message: `Kapten/Supir ini sedang melaksanakan tugas aktif (${b.nomor}, status: ${b.status}). Selesaikan/batalkan dulu sebelum ditugaskan lagi.`
      });
    }
    // Auto-fill unit berdasarkan petugas: supir -> truk tetapnya, kapten -> SPOB default
    let unitVal = (unit && String(unit).trim()) ? String(unit).trim() : null;
    if (!unitVal) {
      const uinfo = await client.query('SELECT role FROM users WHERE id = $1', [assigned_to_id]);
      const r = uinfo.rows[0]?.role;
      if (r === 'supir') {
        const sp = await client.query("SELECT id FROM supir WHERE LOWER(nama) = LOWER((SELECT nama FROM users WHERE id = $1)) LIMIT 1", [assigned_to_id]);
        if (sp.rows[0]) {
          const tr = await client.query('SELECT kode_truk, nomor_polisi FROM truk WHERE supir_tetap_id = $1 LIMIT 1', [sp.rows[0].id]);
          if (tr.rows[0]) unitVal = `${tr.rows[0].kode_truk || ''} (${tr.rows[0].nomor_polisi || ''})`.trim();
        }
      } else if (r === 'kapten') {
        unitVal = 'SPOB Bintang Samudera 002';
      }
    }
    const nomor = await nextNomorTugasPengambilan(client);
    const { rows } = await client.query(
      `INSERT INTO tugas_pengambilan 
       (nomor, assigned_to_id, assigned_role, supplier_id, jenis_solar_id, tangki_tujuan_id, jumlah_rencana, tanggal_tugas, status, created_by, unit, estimasi_hari, estimasi_jam)
       VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8,CURRENT_DATE),'menunggu_berangkat',$9,$10,$11,$12)
       RETURNING *`,
      [nomor, assigned_to_id, au[0].role, supplier_id, jenis_solar_id, tangkiList[0].tangki_id, totalRencana, taskDate, req.user.id, unitVal, estHari, estJam]
    );
    const tugas = rows[0];
    for (const tk of tangkiList) {
      await client.query(
        `INSERT INTO tugas_pengambilan_tangki (tugas_id, tangki_id, jumlah_rencana) VALUES ($1,$2,$3)`,
        [tugas.id, tk.tangki_id, tk.jumlah_rencana]
      );
    }

    // Langsung verifikasi: buat penerimaan sekaligus (tanpa pengambilan lapangan)
    if (langsung_verifikasi) {
      const jumlahFinal = jumlah_verifikasi !== undefined && jumlah_verifikasi !== null ? Number(jumlah_verifikasi) : totalRencana;
      if (!jumlahFinal || jumlahFinal <= 0) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah tidak valid' }); }
      // Alokasi jumlahFinal ke tiap tangki berdasarkan proporsi jumlah_rencana
      const weights = tangkiList.map((t) => t.jumlah_rencana);
      const wsum = weights.reduce((a, b) => a + b, 0) || 1;
      const alloc = weights.map((w) => Math.round((jumlahFinal * w / wsum) * 100) / 100);
      const diff = Math.round((jumlahFinal - alloc.reduce((a, b) => a + b, 0)) * 100) / 100;
      if (alloc.length) alloc[alloc.length - 1] = Math.round((alloc[alloc.length - 1] + diff) * 100) / 100;
      // Cek kapasitas tiap tangki
      for (let i = 0; i < tangkiList.length; i++) {
        const tankLv = await client.query('SELECT kode, kapasitas, stok_saat_ini FROM tangki WHERE id = $1', [tangkiList[i].tangki_id]);
        if (tankLv.rows[0]) {
          const sisaLv = Number(tankLv.rows[0].kapasitas) - Number(tankLv.rows[0].stok_saat_ini);
          if (alloc[i] > sisaLv) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'KAPASITAS_TANGKI', message: `Kapasitas tangki tidak mencukupi. Tangki ${tankLv.rows[0].kode} hanya tersedia ${sisaLv} L.` }); }
        }
      }

      const { rows: stRows } = await client.query("SELECT key, value FROM settings WHERE key IN ('prefix_pn')");
      const prefixPn = (stRows.find(r=>r.key==='prefix_pn')?.value || 'PN').trim() || 'PN';


    const now = new Date();
      const yy = String(now.getFullYear()).slice(-2);
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const ym = yy + mm;
      let seq = 1;
      const { rows: last } = await client.query(`SELECT nomor FROM penerimaan WHERE nomor ~ ('^' || $1 || '-' || $2 || '-') ORDER BY nomor DESC LIMIT 1`, [prefixPn, ym]);
      if (last[0]) { const m = String(last[0].nomor).match(/(\d+)$/); if (m) seq = Number(m[1]) + 1; }
      const buktiFinal = (bukti_pengambilan_url && String(bukti_pengambilan_url).trim()) ? String(bukti_pengambilan_url).trim() : '';
      if (!buktiFinal) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'VALIDATION', message: 'Bukti pengambilan wajib diupload untuk langsung verifikasi.' }); }

      const pnRows = [];
      for (let i = 0; i < tangkiList.length; i++) {
        const nomorPn = `${prefixPn}-${ym}-${String(seq + i).padStart(3, '0')}`;
        const kaptenId = au[0].role === 'kapten' ? assigned_to_id : null;
        const { rows: pn } = await client.query(
          `INSERT INTO penerimaan 
           (nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, bukti_pembelian, user_id, kapten_id, status, keterangan, tugas_pengambilan_id, sumber_penerimaan)
           VALUES ($1, $11::date, $2, $3, $4, $5, $6, $7, $10, 'menunggu', $8, $9, 'supplier_resmi')
           RETURNING *`,
          [nomorPn, supplier_id, jenis_solar_id, tangkiList[i].tangki_id, alloc[i], buktiFinal, req.user.id, keterangan || `Dari tugas pengambilan ${tugas.nomor} (langsung verifikasi)`, tugas.id, kaptenId, taskDate]
        );
        pnRows.push(pn[0]);
      }

      // Validasi langsung: stok masuk + mutasi + status tervalidasi
      for (const p of pnRows) {
        const tank = await client.query('SELECT * FROM tangki WHERE id = $1 FOR UPDATE', [p.tangki_id]);
        if (!tank.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki tidak ditemukan.' }); }
        const tk = tank.rows[0];
        if (tk.stok_saat_ini > 0 && tk.jenis_solar_id && tk.jenis_solar_id !== p.jenis_solar_id) {
          await client.query('ROLLBACK'); return res.status(409).json({ error: 'TANK_TYPE_CONFLICT', message: `Tangki ${tk.kode} sudah berisi jenis lain.` });
        }
        const saldoSebelum = Number(tk.stok_saat_ini) || 0;
        const saldoSesudah = saldoSebelum + Number(p.jumlah);
        if (saldoSesudah > Number(tk.kapasitas)) {
          await client.query('ROLLBACK'); return res.status(409).json({ error: 'KAPASITAS_TANGKI', message: `Kapasitas tangki ${tk.kode} tidak mencukupi.` });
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
        await client.query(
          `UPDATE penerimaan SET status = 'tervalidasi', confirmed_at = NOW() WHERE id = $1`,
          [p.id]
        );
        p.status = 'tervalidasi';
      }

      await client.query(
        `UPDATE tugas_pengambilan 
         SET status='diverifikasi', diverifikasi_by=$2, diverifikasi_at=NOW(), jumlah_aktual=$3, alasan_verifikasi=$4, updated_at=NOW(), bukti_pengambilan_url=$5
         WHERE id=$1`,
        [tugas.id, req.user.id, jumlahFinal, 'Langsung verifikasi oleh admin', buktiFinal]
      );

      await client.query('COMMIT');
      try {
        const link = au[0].role === 'supir' ? '/supir/tugas-pengambilan' : '/kapten/tugas-pengambilan';
        await createNotification(db, {
          userId: assigned_to_id,
          judul: 'Tugas pengambilan baru',
          pesan: `Tugas ${nomor} telah dibuat dan langsung diverifikasi oleh admin.`,
          link,
          type: 'tugas_pengambilan',
          refType: 'tugas_pengambilan',
          refId: tugas.id,
        });
      } catch (_) { /* notifikasi tidak boleh menggagalkan pembuatan tugas */ }
      return res.status(201).json({ tugas: { ...tugas, status: 'diverifikasi' }, penerimaan: pnRows, langsung_verifikasi: true });
    }

    await client.query('COMMIT');
    try {
      const link = au[0].role === 'supir' ? '/supir/tugas-pengambilan' : '/kapten/tugas-pengambilan';
      const tgl = tanggal_tugas || new Date().toISOString().slice(0, 10);
      await createNotification(db, {
        userId: assigned_to_id,
        judul: 'Tugas pengambilan baru',
        pesan: `Anda mendapat tugas pengambilan ${nomor} untuk tanggal ${tgl}.`,
        link,
        type: 'tugas_pengambilan',
        refType: 'tugas_pengambilan',
        refId: tugas.id,
      });
    } catch (_) { /* notifikasi tidak boleh menggagalkan pembuatan tugas */ }
    res.status(201).json(tugas);
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    next(e);
  } finally {
    client.release();
  }
});

// Batal (admin)
router.put('/:id/batal', roleGate('admin', 'super_admin'), async (req, res, next) => {
  try {
    const { alasan } = req.body;
    if (!alasan || String(alasan).trim().length < 3) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Alasan pembatalan wajib diisi' });
    }
    const { rows } = await db.query(
      `UPDATE tugas_pengambilan SET status='dibatalkan', keterangan_batal=$2, updated_at=NOW()
       WHERE id=$1 AND status IN ('menunggu_berangkat','berangkat','tiba_supplier') AND status <> 'diverifikasi'
       RETURNING *`,
      [req.params.id, alasan.trim()]
    );
    if (!rows[0]) return res.status(400).json({ error: 'INVALID_STATE', message: 'Tidak bisa dibatalkan pada status ini' });
    const t = rows[0];
    if (t.assigned_to_id) {
      try {
        const link = t.assigned_role === 'supir' ? '/supir/tugas-pengambilan' : '/kapten/tugas-pengambilan';
        await createNotification(db, {
          userId: t.assigned_to_id,
          judul: 'Tugas pengambilan dibatalkan',
          pesan: `Tugas ${t.nomor || ''} dibatalkan. Alasan: ${alasan.trim()}`.trim(),
          link,
          type: 'tugas_pengambilan',
          refType: 'tugas_pengambilan',
          refId: t.id,
        });
      } catch (_) { /* notifikasi tidak boleh menggagalkan pembatalan */ }
    }
    res.json(t);
  } catch (e) { next(e); }
});

// Berangkat
router.put('/:id/berangkat', async (req, res, next) => {
  try {
    const { role, id: userId } = req.user;
    if (role !== 'kapten' && role !== 'supir') return res.status(403).json({ error: 'FORBIDDEN' });
    const cur = await db.query('SELECT * FROM tugas_pengambilan WHERE id=$1', [req.params.id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'NOT_FOUND' });
    if (cur.rows[0].assigned_to_id !== userId) return res.status(403).json({ error: 'FORBIDDEN', message: 'Bukan tugas Anda' });
    const tr = assertTransition('tugas_pengambilan', cur.rows[0].status, 'berangkat');
    if (tr) return res.status(409).json(tr);
    const { rows } = await db.query(
      `UPDATE tugas_pengambilan SET status='berangkat', berangkat_at=NOW(), updated_at=NOW()
       WHERE id=$1 AND assigned_to_id=$2 AND status='menunggu_berangkat'
       RETURNING *`,
      [req.params.id, userId]
    );
    if (!rows[0]) return res.status(400).json({ error: 'INVALID_STATE' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// Tiba
router.put('/:id/tiba', async (req, res, next) => {
  try {
    const { role, id: userId } = req.user;
    if (role !== 'kapten' && role !== 'supir') return res.status(403).json({ error: 'FORBIDDEN' });
    const cur = await db.query('SELECT * FROM tugas_pengambilan WHERE id=$1', [req.params.id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'NOT_FOUND' });
    if (cur.rows[0].assigned_to_id !== userId) return res.status(403).json({ error: 'FORBIDDEN', message: 'Bukan tugas Anda' });
    const tr = assertTransition('tugas_pengambilan', cur.rows[0].status, 'tiba_supplier');
    if (tr) return res.status(409).json(tr);
    const { rows } = await db.query(
      `UPDATE tugas_pengambilan SET status='tiba_supplier', tiba_supplier_at=NOW(), updated_at=NOW()
       WHERE id=$1 AND assigned_to_id=$2 AND status='berangkat'
       RETURNING *`,
      [req.params.id, userId]
    );
    if (!rows[0]) return res.status(400).json({ error: 'INVALID_STATE' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// Upload bukti + jumlah aktual
router.put('/:id/upload-bukti', async (req, res, next) => {
  try {
    const { role, id: userId } = req.user;
    if (role !== 'kapten' && role !== 'supir') return res.status(403).json({ error: 'FORBIDDEN' });
    const { bukti_pengambilan_url, jumlah_aktual, catatan_lapangan } = req.body;
    if (!bukti_pengambilan_url) return res.status(400).json({ error: 'VALIDATION', message: 'Bukti wajib diupload' });
    const jml = Number(jumlah_aktual);
    if (!jml || jml <= 0) return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah aktual harus > 0' });
    const cur = await db.query('SELECT * FROM tugas_pengambilan WHERE id=$1', [req.params.id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'NOT_FOUND' });
    if (cur.rows[0].assigned_to_id !== userId) return res.status(403).json({ error: 'FORBIDDEN', message: 'Bukan tugas Anda' });
    const tr = assertTransition('tugas_pengambilan', cur.rows[0].status, 'menunggu_verifikasi_admin');
    if (tr) return res.status(409).json(tr);
    const { rows } = await db.query(
      `UPDATE tugas_pengambilan 
       SET status='menunggu_verifikasi_admin', bukti_pengambilan_url=$3, jumlah_aktual=$4, catatan_lapangan=$5, updated_at=NOW()
       WHERE id=$1 AND assigned_to_id=$2 AND status='tiba_supplier'
       RETURNING *`,
      [req.params.id, userId, bukti_pengambilan_url, jml, catatan_lapangan || null]
    );
    if (!rows[0]) return res.status(400).json({ error: 'INVALID_STATE' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// Verifikasi oleh admin -> buat penerimaan
router.put('/:id/verifikasi', roleGate('admin', 'super_admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    const { jumlah_verifikasi, alasan_verifikasi } = req.body;
    await client.query('BEGIN');
    const { rows: trows } = await client.query(
      `SELECT * FROM tugas_pengambilan WHERE id=$1 FOR UPDATE`,
      [req.params.id]
    );
    const t = trows[0];
    if (!t) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND' }); }
    const tr = assertTransition('tugas_pengambilan', t.status, 'diverifikasi');
    if (tr) { await client.query('ROLLBACK'); return res.status(409).json(tr); }
    if (!t.bukti_pengambilan_url) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'VALIDATION', message: 'Bukti wajib ada' }); }

    const jumlahFinal = jumlah_verifikasi !== undefined && jumlah_verifikasi !== null ? Number(jumlah_verifikasi) : Number(t.jumlah_aktual);
    if (!jumlahFinal || jumlahFinal <= 0) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'VALIDATION', message: 'Jumlah tidak valid' }); }

    // Ambil daftar tangki (multi) dari pivot, fallback ke tangki_tujuan_id tunggal
    const { rows: pivot } = await client.query(
      `SELECT tt.tangki_id, tt.jumlah_rencana, tg.kode, tg.kapasitas, tg.stok_saat_ini
         FROM tugas_pengambilan_tangki tt JOIN tangki tg ON tg.id = tt.tangki_id
        WHERE tt.tugas_id = $1`,
      [t.id]
    );
    let tanks = pivot;
    if (!tanks.length && t.tangki_tujuan_id) {
      const { rows: tr } = await client.query('SELECT id AS tangki_id, kode, kapasitas, stok_saat_ini FROM tangki WHERE id = $1', [t.tangki_tujuan_id]);
      if (tr[0]) tanks = [{ tangki_id: t.tangki_tujuan_id, jumlah_rencana: t.jumlah_rencana, kode: tr[0].kode, kapasitas: tr[0].kapasitas, stok_saat_ini: tr[0].stok_saat_ini }];
    }
    if (!tanks.length) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'VALIDATION', message: 'Tangki tujuan tidak ditemukan' }); }

    const weights = tanks.map((x) => Number(x.jumlah_rencana) || 1);
    const wsum = weights.reduce((a, b) => a + b, 0) || tanks.length;
    const alloc = weights.map((w) => Math.round((jumlahFinal * w / wsum) * 100) / 100);
    const diff = Math.round((jumlahFinal - alloc.reduce((a, b) => a + b, 0)) * 100) / 100;
    if (alloc.length) alloc[alloc.length - 1] = Math.round((alloc[alloc.length - 1] + diff) * 100) / 100;

    for (let i = 0; i < tanks.length; i++) {
      const sisa = Number(tanks[i].kapasitas) - Number(tanks[i].stok_saat_ini);
      if (alloc[i] > sisa) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'KAPASITAS_TANGKI', message: `Kapasitas tangki tidak mencukupi. Tangki ${tanks[i].kode} hanya tersedia ${sisa} L.` }); }
    }

    const { rows: stRows } = await client.query("SELECT value FROM settings WHERE key = 'prefix_pn'");
    const prefixPn = (stRows[0]?.value || 'PN').trim() || 'PN';

    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const ym = yy + mm;
    let seq = 1;
    const { rows: last } = await client.query(`SELECT nomor FROM penerimaan WHERE nomor ~ ('^' || $1 || '-' || $2 || '-') ORDER BY nomor DESC LIMIT 1`, [prefixPn, ym]);
    if (last[0]) { const m = last[0].nomor.match(/(\d+)$/); if (m) seq = Number(m[1]) + 1; }
    const pnRows = [];
    for (let i = 0; i < tanks.length; i++) {
      const nomorPn = `${prefixPn}-${ym}-${String(seq + i).padStart(3, '0')}`;
      const kaptenId2 = t.assigned_role === 'kapten' ? t.assigned_to_id : null;
      const tanggalPn = t.tanggal_tugas ? new Date(t.tanggal_tugas).toISOString().slice(0,10) : new Date().toISOString().slice(0,10);
      const { rows: pn } = await client.query(
        `INSERT INTO penerimaan 
         (nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, bukti_pembelian, user_id, kapten_id, status, keterangan, tugas_pengambilan_id, sumber_penerimaan)
         VALUES ($1, $11::date, $2, $3, $4, $5, $6, $7, $10, 'menunggu', $8, $9, 'supplier_resmi')
         RETURNING *`,
        [nomorPn, t.supplier_id, t.jenis_solar_id, tanks[i].tangki_id, alloc[i], t.bukti_pengambilan_url, req.user.id, `Dari tugas pengambilan ${t.nomor}`, t.id, kaptenId2, tanggalPn]
      );
      pnRows.push(pn[0]);
    }

    // Gabungkan validasi: langsung stok masuk + mutasi + status tervalidasi
    // (tanpa perlu validasi ulang di Solar Masuk).
    for (const p of pnRows) {
      const tank = await client.query('SELECT * FROM tangki WHERE id = $1 FOR UPDATE', [p.tangki_id]);
      if (!tank.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki tidak ditemukan.' }); }
      const tk = tank.rows[0];
      if (tk.stok_saat_ini > 0 && tk.jenis_solar_id && tk.jenis_solar_id !== p.jenis_solar_id) {
        await client.query('ROLLBACK'); return res.status(409).json({ error: 'TANK_TYPE_CONFLICT', message: `Tangki ${tk.kode} sudah berisi jenis lain, tidak boleh dicampur.` });
      }
      const saldoSebelum = Number(tk.stok_saat_ini) || 0;
      const saldoSesudah = saldoSebelum + Number(p.jumlah);
      if (saldoSesudah > Number(tk.kapasitas)) {
        await client.query('ROLLBACK'); return res.status(409).json({ error: 'KAPASITAS_TANGKI', message: `Kapasitas tangki ${tk.kode} tidak mencukupi (sisa ${Number(tk.kapasitas) - saldoSebelum} L).` });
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
      await client.query(
        `UPDATE penerimaan SET status = 'tervalidasi', confirmed_at = NOW(), keterangan = COALESCE($1, keterangan) WHERE id = $2`,
        [alasan_verifikasi || null, p.id]
      );
      p.status = 'tervalidasi';
    }

    await client.query(
      `UPDATE tugas_pengambilan 
       SET status='diverifikasi', diverifikasi_by=$2, diverifikasi_at=NOW(), jumlah_aktual=$3, alasan_verifikasi=$4, updated_at=NOW()
       WHERE id=$1`,
      [t.id, req.user.id, jumlahFinal, alasan_verifikasi || null]
    );

    await client.query('COMMIT');
    res.json({ tugas: { ...t, status: 'diverifikasi' }, penerimaan: pnRows });
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    next(e);
  } finally {
    client.release();
  }
});


// Reversal tugas yang sudah diverifikasi: batalkan semua penerimaan tervalidasi terkait + kembalikan stok.
router.put('/:id/batal-verifikasi', roleGate('admin', 'super_admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    const alasan = String(req.body?.alasan || '').trim();
    if (alasan.length < 5) return res.status(400).json({ error: 'VALIDATION', message: 'Alasan pembatalan/reversal wajib diisi (minimal 5 karakter).' });

    await client.query('BEGIN');
    const { rows: trows } = await client.query('SELECT * FROM tugas_pengambilan WHERE id = $1 FOR UPDATE', [req.params.id]);
    const t = trows[0];
    if (!t) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tugas pengambilan tidak ditemukan.' }); }
    const tr = assertTransition('tugas_pengambilan', t.status, 'dibatalkan');
    if (tr) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INVALID_STATE', message: `Hanya tugas berstatus "diverifikasi" yang bisa dibatalkan dengan reversal. Status saat ini: "${t.status}".` });
    }

    const { rows: pns } = await client.query(
      `SELECT * FROM penerimaan WHERE tugas_pengambilan_id = $1 ORDER BY created_at FOR UPDATE`,
      [t.id]
    );
    if (!pns.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INVALID_STATE', message: 'Tidak ada penerimaan terkait tugas ini untuk direversal.' });
    }
    for (const p of pns) {
      if (p.status !== 'tervalidasi') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'INVALID_STATE', message: `Penerimaan ${p.nomor || p.id} berstatus "${p.status}", bukan tervalidasi. Reversal dibatalkan.` });
      }
    }

    // cek stok cukup untuk semua reversal dulu
    for (const p of pns) {
      const tank = await client.query('SELECT * FROM tangki WHERE id = $1 FOR UPDATE', [p.tangki_id]);
      if (!tank.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki tidak ditemukan.' }); }
      const saldo = Number(tank.rows[0].stok_saat_ini || 0);
      const jml = Number(p.jumlah || 0);
      if (saldo - jml < 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'INSUFFICIENT_STOCK', message: `Stok tangki ${tank.rows[0].kode} tidak cukup untuk reversal penerimaan ${p.nomor || ''} (${jml} L). Stok saat ini ${saldo} L.` });
      }
    }

    for (const p of pns) {
      const tank = await client.query('SELECT * FROM tangki WHERE id = $1 FOR UPDATE', [p.tangki_id]);
      const tk = tank.rows[0];
      const saldoSebelum = Number(tk.stok_saat_ini || 0);
      const jumlah = Number(p.jumlah || 0);
      const saldoSesudah = saldoSebelum - jumlah;
      await client.query(
        `UPDATE tangki SET stok_saat_ini = $1::numeric,
           status = CASE WHEN $1::numeric <= 0 THEN 'kosong'::stok_status
                         WHEN $1::numeric <= batas_minimum THEN 'rendah'::stok_status
                         WHEN $1::numeric < batas_minimum * 2 THEN 'waspada'::stok_status
                         ELSE 'normal'::stok_status END,
           jenis_solar_id = CASE WHEN $1::numeric <= 0 THEN NULL ELSE jenis_solar_id END,
           updated_at = NOW() WHERE id = $2`,
        [saldoSesudah, tk.id]
      );
      await client.query(
        `INSERT INTO stok_mutasi (tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan)
         VALUES ($1,'keluar',$2,$3,$4,'reversal_penerimaan',$5,$6)`,
        [tk.id, jumlah, saldoSebelum, saldoSesudah, p.id, `Reversal tugas ${t.nomor || ''} / penerimaan ${p.nomor || ''}: ${alasan}`.trim()]
      );
      await client.query(
        `UPDATE penerimaan SET status = 'dibatalkan', keterangan = $2, updated_at = NOW() WHERE id = $1`,
        [p.id, `Dibatalkan/reversal tugas ${t.nomor || ''}: ${alasan}`]
      );
    }

    const upd = await client.query(
      `UPDATE tugas_pengambilan SET status='dibatalkan', keterangan_batal=$2, updated_at=NOW() WHERE id=$1 RETURNING *`,
      [t.id, `Reversal verifikasi: ${alasan}`]
    );

    await client.query('COMMIT');
    if (t.assigned_to_id) {
      try {
        const link = t.assigned_role === 'supir' ? '/supir/tugas-pengambilan' : '/kapten/tugas-pengambilan';
        await createNotification(db, {
          userId: t.assigned_to_id,
          judul: 'Tugas pengambilan dibatalkan (reversal)',
          pesan: `Tugas ${t.nomor || ''} dibatalkan oleh admin (reversal verifikasi). Alasan: ${alasan}`,
          link,
          type: 'tugas_pengambilan',
          refType: 'tugas_pengambilan',
          refId: t.id,
        });
      } catch (_) { /* ignore */ }
    }
    await logAudit({
      tipe: 'transaksi', aksi: 'koreksi', target: `Tugas Pengambilan - ${t.nomor || t.id}`,
      detail: { nomor: t.nomor, alasan, reversed_penerimaan: pns.length, penerimaan_ids: pns.map((p) => p.id) },
      req, refType: 'tugas_pengambilan', refId: t.id, statusFrom: t.status, statusTo: 'dibatalkan',
      meta: { nomor: t.nomor, alasan },
    });
    res.json({ message: 'Tugas diverifikasi dibatalkan dan stok direversal.', tugas: upd.rows[0], reversed_penerimaan: pns.length });
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    next(e);
  } finally { client.release(); }
});
module.exports = router;
