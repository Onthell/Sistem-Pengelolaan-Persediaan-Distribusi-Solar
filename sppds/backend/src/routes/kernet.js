const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { menuGate } = require('../middleware/permission');
const { transaksiAudit, logAudit } = require('../audit');
const { createNotification } = require('../services/notifications');

const router = Router();
router.use(requireAuth);
router.use(requireRole('kernet'));
router.use(menuGate(['tugas', 'riwayat']));
router.use(transaksiAudit('Kernet'));

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getKernetId(userId) {
  const { rows } = await db.query('SELECT id, nama FROM kernet WHERE user_id = $1 LIMIT 1', [userId]);
  return rows[0] || null;
}

const TASK_SELECT = `
  SELECT st.id AS spj_truk_id, st.spj_id, st.truk_id, st.supir_id, st.kernet_id,
         st.kernet_usulan_id, st.kernet_dipilih_at,
         st.kernet_bukti_keberangkatan_url, st.kernet_bukti_at,
         s.nomor AS spj_nomor, s.status AS spj_status,
         s.tanggal_pengiriman, s.jam_mulai, s.estimasi_hari, s.estimasi_jam,
         s.jumlah_perintah, s.keterangan, s.alamat, s.is_self_pickup,
         c.nama AS customer,
         COALESCE(lc.nama, s.alamat) AS tujuan,
         js.nama AS jenis_solar, js.kode AS jenis_solar_kode,
         t.nomor_polisi AS truk_plat, t.kode_truk, t.kapasitas AS truk_kapasitas,
         sp2.nama AS supir,
         COALESCE(d.status::text, 'belum_berangkat') AS pengiriman_status,
         d.waktu_berangkat
    FROM spj_truk st
    JOIN spj s ON s.id = st.spj_id
    LEFT JOIN truk t ON t.id = st.truk_id
    LEFT JOIN supir sp2 ON sp2.id = st.supir_id
    LEFT JOIN customers c ON c.id = s.customer_id
    LEFT JOIN lokasi_customer lc ON lc.id = s.lokasi_id
    LEFT JOIN jenis_solar js ON js.id = s.jenis_solar_id
    LEFT JOIN LATERAL (
      SELECT dr.status, dr.waktu_berangkat
        FROM pengiriman dr
       WHERE dr.spj_id = s.id AND dr.status <> 'dibatalkan'
       ORDER BY dr.created_at DESC
       LIMIT 1
    ) d ON true
`;

/** GET /api/kernet/tugas — tugas aktif kernet yang login. */
router.get('/tugas', async (req, res, next) => {
  try {
    const k = await getKernetId(req.user.id);
    if (!k) return res.json({ data: [], total: 0, profil_kernet: false });
    const { rows } = await db.query(
      `${TASK_SELECT}
        WHERE st.kernet_id = $1
          AND s.status <> 'dibatalkan'
          AND (s.status <> 'selesai' OR st.kernet_bukti_keberangkatan_url IS NULL)
        ORDER BY (s.status = 'selesai') ASC, s.tanggal_pengiriman ASC, s.created_at DESC`,
      [k.id]
    );
    res.json({ data: rows, total: rows.length, profil_kernet: true });
  } catch (e) { next(e); }
});

/** GET /api/kernet/riwayat — tugas selesai / dibatalkan. */
router.get('/riwayat', async (req, res, next) => {
  try {
    const k = await getKernetId(req.user.id);
    if (!k) return res.json({ data: [], total: 0, profil_kernet: false });
    const { rows } = await db.query(
      `${TASK_SELECT}
        WHERE st.kernet_id = $1 AND s.status IN ('selesai','dibatalkan')
        ORDER BY s.tanggal_pengiriman DESC, s.created_at DESC
        LIMIT 200`,
      [k.id]
    );
    res.json({ data: rows, total: rows.length, profil_kernet: true });
  } catch (e) { next(e); }
});

/** PUT /api/kernet/tugas/:id/bukti-keberangkatan — unggah bukti surat tugas bertanda tangan.
 *  :id adalah spj_truk_id. Body: { url } (atau bukti_url). */
router.put('/tugas/:id/bukti-keberangkatan', async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    if (!UUID_RE.test(String(req.params.id || ''))) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'ID tugas tidak valid.' });
    }
    const k = await client.query('SELECT id, nama FROM kernet WHERE user_id = $1 LIMIT 1', [req.user.id]);
    if (!k.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Data kernet untuk akun ini belum tersedia.' });
    }
    const { rows } = await client.query(
      `SELECT st.id AS spj_truk_id, st.spj_id, st.truk_id, st.supir_id, st.kernet_id,
              st.kernet_bukti_keberangkatan_url, st.kernet_bukti_at,
              s.nomor AS spj_nomor, s.status AS spj_status, s.permintaan_id,
              t.nomor_polisi
         FROM spj_truk st
         JOIN spj s ON s.id = st.spj_id
         LEFT JOIN truk t ON t.id = st.truk_id
        WHERE st.id = $1
        FOR UPDATE OF st`, [req.params.id]
    );
    if (!rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tugas tidak ditemukan.' }); }
    const row = rows[0];
    if (row.kernet_id !== k.rows[0].id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Tugas ini bukan milik Anda.' });
    }
    if (row.spj_status === 'dibatalkan') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INVALID_STATE', message: 'SPJ sudah dibatalkan.' });
    }
    const raw = req.body?.url ?? req.body?.bukti_url ?? req.body?.kernet_bukti_keberangkatan_url;
    const url = typeof raw === 'string' ? raw.trim() : '';
    if (!url || url.length > 500 || !(/^\/uploads\/[A-Za-z0-9._\-\/]+$/.test(url) || /^https?:\/\//i.test(url))) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'File bukti keberangkatan wajib diunggah terlebih dahulu.' });
    }
    const upd = await client.query(
      `UPDATE spj_truk SET kernet_bukti_keberangkatan_url = $2, kernet_bukti_at = NOW()
        WHERE id = $1
        RETURNING id AS spj_truk_id, kernet_bukti_keberangkatan_url, kernet_bukti_at`,
      [row.spj_truk_id, url]
    );
    // Notifikasi admin & supir truk terkait
    await createNotification(client, {
      role: 'admin',
      judul: 'Bukti keberangkatan kernet diunggah',
      pesan: `Kernet ${k.rows[0].nama} mengunggah bukti keberangkatan untuk SPJ ${row.spj_nomor} (truk ${row.nomor_polisi || '-'}).`,
      link: '/admin/monitoring-supir-kernet',
    });
    if (row.supir_id) {
      await client.query(
        `INSERT INTO notifications (user_id, judul, pesan, link)
         SELECT user_id, 'Bukti keberangkatan kernet diunggah',
                'Bukti keberangkatan kernet untuk SPJ ' || $2 || ' telah diunggah.', '/supir/dashboard?spj=' || $3::text
           FROM supir WHERE id = $1 AND user_id IS NOT NULL`,
        [row.supir_id, row.spj_nomor, row.spj_id]
      );
    }
    await client.query('COMMIT');
    await logAudit({
      tipe: 'transaksi', aksi: 'ubah', target: `Bukti keberangkatan kernet SPJ ${row.spj_nomor}`,
      req, refType: 'spj_truk', refId: row.spj_truk_id,
      detail: { spj_id: row.spj_id, spj_truk_id: row.spj_truk_id, url, sebelumnya: row.kernet_bukti_keberangkatan_url || null },
    });
    res.json({ ok: true, ...upd.rows[0] });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

module.exports = router;
