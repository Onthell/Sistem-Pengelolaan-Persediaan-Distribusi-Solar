const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { menuGate } = require('../middleware/permission');
const { nextNomor, getSettings, notifOn, notifyRole } = require('../helpers');
const { transaksiAudit, logAudit } = require('../audit');
const { assertTransition } = require('../helpers/statusTransitions');
const { cleanupSpjNotifications, createNotification } = require('../services/notifications');

const router = Router();
router.use(requireAuth);
router.use(menuGate(['spj', 'tugas', 'jadwal']));
router.use(transaksiAudit('SPJ'));

const DEFAULT_BUFFER_JAM = 2;
/** Jeda (jam) setelah estimasi selesai sebelum supir/kernet boleh ditugaskan lagi. */
function bufferJamFromSettings(settings) {
  const raw = settings?.jadwal_buffer_supir_kernet_jam;
  if (raw == null || raw === '') return DEFAULT_BUFFER_JAM;
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_BUFFER_JAM;
  return Math.min(24, Math.max(0, Math.floor(n)));
}

/** Cari SPJ aktif yang bentrok untuk supir/kernet tertentu (termasuk buffer setelah estimasi selesai).
 *  excludeId dipakai saat edit agar SPJ yang sedang diubah tidak dianggap bentrok dengan dirinya sendiri. */
async function findPersonOverlap(executor, kind, personId, tanggal, jamMulai, estHari, estJam, buffer, excludeId = null) {
  const col = kind === 'kernet' ? 'kernet_id' : 'supir_id';
  const { rows } = await executor.query(
    `SELECT sp.nomor,
            (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time)) AS mulai,
            (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time)
              + make_interval(days => COALESCE(sp.estimasi_hari,0)::int, hours => COALESCE(sp.estimasi_jam,1)::int)) AS selesai
       FROM spj sp
      WHERE sp.status NOT IN ('selesai','dibatalkan')
        AND (sp.${col} = $1 OR EXISTS (SELECT 1 FROM spj_truk st WHERE st.spj_id = sp.id AND st.${col} = $1))
        AND ($7::uuid IS NULL OR sp.id <> $7::uuid)
        AND ($2::date + $3::time) < (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time)
              + make_interval(days => COALESCE(sp.estimasi_hari,0)::int, hours => COALESCE(sp.estimasi_jam,1)::int)
              + make_interval(hours => $6::int))
        AND (($2::date + $3::time) + make_interval(days => $4::int, hours => $5::int) + make_interval(hours => $6::int))
            > (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time))
      ORDER BY sp.tanggal_pengiriman, sp.jam_mulai NULLS FIRST LIMIT 1`,
    [personId, tanggal, jamMulai || '00:00', estHari, estJam, buffer, excludeId]
  );
  return rows[0] || null;
}

/** Cari SPJ aktif yang bentrok untuk truk tertentu (overlap estimasi waktu, tanpa buffer). */
async function findTruckOverlap(executor, trukId, tanggal, jamMulai, estHari, estJam, excludeId = null) {
  const { rows } = await executor.query(
    `SELECT sp.nomor FROM spj sp JOIN spj_truk st ON st.spj_id = sp.id
      WHERE st.truk_id = $1 AND sp.status NOT IN ('selesai','dibatalkan')
        AND ($6::uuid IS NULL OR sp.id <> $6::uuid)
        AND (
          ($2::date + $3::time) < (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time) + make_interval(days => COALESCE(sp.estimasi_hari,0)::int, hours => COALESCE(sp.estimasi_jam,1)::int))
          AND
          (($2::date + $3::time) + make_interval(days => $4::int, hours => $5::int)) > (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time))
        )
      ORDER BY sp.tanggal_pengiriman, sp.jam_mulai NULLS FIRST LIMIT 1`,
    [trukId, tanggal, jamMulai || '00:00', estHari, estJam, excludeId]
  );
  return rows[0] || null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BASE_SELECT = `
  SELECT s.*,
         c.nama AS customer,
         COALESCE(lc.nama, s.alamat) AS lokasi,
         js.nama AS jenis_solar,
         js.kode AS jenis_solar_kode,
         COALESCE((SELECT string_agg(t2.nomor_polisi, ', ' ORDER BY t2.nomor_polisi) FROM spj_truk st2 JOIN truk t2 ON t2.id = st2.truk_id WHERE st2.spj_id = s.id), '') AS truk_plat,
         COALESCE((SELECT json_agg(json_build_object(
             'id', st2.id,
             'truk_id', st2.truk_id,
             'nomor_polisi', t2.nomor_polisi,
             'kode_truk', t2.kode_truk,
             'kapasitas', t2.kapasitas,
             'supir_id', st2.supir_id,
             'supir_nama', (SELECT nama FROM supir sx WHERE sx.id = st2.supir_id),
             'kernet_id', st2.kernet_id,
             'kernet_nama', (SELECT nama FROM kernet kk WHERE kk.id = st2.kernet_id),
             'kernet_usulan_id', st2.kernet_usulan_id,
             'kernet_usulan_nama', (SELECT nama FROM kernet ku WHERE ku.id = st2.kernet_usulan_id),
             'kernet_dipilih_at', st2.kernet_dipilih_at,
             'kernet_bukti_keberangkatan_url', st2.kernet_bukti_keberangkatan_url,
             'kernet_bukti_at', st2.kernet_bukti_at
           ) ORDER BY t2.nomor_polisi) FROM spj_truk st2 JOIN truk t2 ON t2.id = st2.truk_id WHERE st2.spj_id = s.id), '[]') AS truk_list,
         CASE WHEN s.is_self_pickup THEN 'Ambil sendiri' ELSE COALESCE((SELECT string_agg(sup2.nama, ', ' ORDER BY sup2.nama) FROM spj_truk st3 JOIN supir sup2 ON sup2.id = st3.supir_id WHERE st3.spj_id = s.id), sup.nama) END AS supir,
         k.nama AS kernet,
         COALESCE((SELECT string_agg(DISTINCT ku2.nama, ', ') FROM spj_truk st4 JOIN kernet ku2 ON ku2.id = st4.kernet_usulan_id WHERE st4.spj_id = s.id), '') AS kernet_usulan,
         p.nomor AS permintaan_nomor,
         u.nama AS created_by,
         (SELECT COUNT(*)::int FROM loading l WHERE l.spj_id = s.id AND l.status='menunggu') AS loading_menunggu,
         (SELECT COUNT(*)::int FROM loading l WHERE l.spj_id = s.id AND l.status='proses') AS loading_proses,
         (SELECT COUNT(*)::int FROM loading l WHERE l.spj_id = s.id AND l.status='selesai') AS loading_selesai,
         (SELECT COALESCE(SUM(l.volume_aktual),0) FROM loading l WHERE l.spj_id = s.id AND l.status='selesai') AS jumlah_terkirim
    FROM spj s
    LEFT JOIN customers c ON c.id = s.customer_id
    LEFT JOIN lokasi_customer lc ON lc.id = s.lokasi_id
    LEFT JOIN jenis_solar js ON js.id = s.jenis_solar_id
    LEFT JOIN supir sup ON sup.id = s.supir_id
    LEFT JOIN kernet k ON k.id = s.kernet_id
    LEFT JOIN permintaan p ON p.id = s.permintaan_id
    LEFT JOIN users u ON u.id = s.user_id
`;

router.get('/', requireRole('admin', 'pimpinan', 'supir'), async (req, res, next) => {
  try {
    const { status, tanggal } = req.query;
    const conds = [];
    const params = [];
    // supir hanya melihat SPJ yang supirnya = akun login (via supir.user_id)
    if (req.user.role === 'supir') {
      conds.push(`(s.supir_id = (SELECT id FROM supir WHERE user_id = $${params.length + 1}) OR EXISTS (SELECT 1 FROM spj_truk stx JOIN supir sx ON sx.id = stx.supir_id WHERE stx.spj_id = s.id AND sx.user_id = $${params.length + 1}))`);
      params.push(req.user.id);
    }
    if (status) { conds.push(`s.status = $${params.length + 1}`); params.push(status); }
    if (tanggal) { conds.push(`s.tanggal_pengiriman = $${params.length + 1}`); params.push(tanggal); }
    const where = conds.length ? ' WHERE ' + conds.join(' AND ') : '';
    const { rows } = await db.query(`${BASE_SELECT}${where} ORDER BY s.nomor DESC, s.tanggal_pengiriman DESC LIMIT 300`, params);
    res.json({ data: rows, total: rows.length });
  } catch (e) { next(e); }
});

/** Permintaan yang eligible untuk dibuatkan SPJ (stok cukup/diproses & belum punya SPJ non-draft) */
router.get('/permintaan-eligible', requireRole('admin'), async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT p.id, p.nomor, p.jumlah, p.status, p.tanggal_dibutuhkan,
             c.nama AS customer,
             js.nama AS jenis_solar,
         js.kode AS jenis_solar_kode,
             COALESCE(lc.nama, p.alamat) AS lokasi
        FROM permintaan p
        JOIN customers c ON c.id = p.customer_id
        JOIN jenis_solar js ON js.id = p.jenis_solar_id
        LEFT JOIN lokasi_customer lc ON lc.id = p.lokasi_id
       WHERE p.status IN ('stok_cukup','diproses')
         AND NOT EXISTS (
           SELECT 1 FROM spj s
            WHERE s.permintaan_id = p.id
              AND s.status NOT IN ('dibatalkan','draft')
         )
       ORDER BY p.created_at DESC
       LIMIT 100`);
    res.json({ data: rows });
  } catch (e) { next(e); }
});

/** Truk tersedia pada tanggal (tidak overlap jadwal). exclude_spj_id dipakai saat edit SPJ. */
router.get('/truk-tersedia/tanggal/:tanggal', requireRole('admin'), async (req, res, next) => {
  try {
    const excludeId = UUID_RE.test(String(req.query.exclude_spj_id || '')) ? String(req.query.exclude_spj_id) : null;
    const { rows } = await db.query(`
      SELECT t.*, s.nama AS supir_tetap, k.nama AS kernet_tetap
        FROM truk t
        LEFT JOIN supir s ON s.id = t.supir_tetap_id
        LEFT JOIN kernet k ON k.id = t.kernet_tetap_id
       WHERE t.is_active AND t.status = 'tersedia'
         AND NOT EXISTS (
           SELECT 1 FROM spj_truk st2
             JOIN spj sp ON sp.id = st2.spj_id
             WHERE st2.truk_id = t.id
               AND sp.status NOT IN ('selesai','dibatalkan')
               AND ($2::uuid IS NULL OR sp.id <> $2::uuid)
               AND ($1::date::timestamp) < (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time) + make_interval(days => COALESCE(sp.estimasi_hari,0)::int, hours => COALESCE(sp.estimasi_jam,1)::int))
               AND ($1::date::timestamp + interval '1 day') > (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time))
         )
       ORDER BY t.nomor_polisi`, [req.params.tanggal, excludeId]);
    res.json({ data: rows, total: rows.length });
  } catch (e) { next(e); }
});

/** Supir & kernet tersedia. Bila tanggal/jam/estimasi dikirim, sertakan info bentrok jadwal
 *  (termasuk jeda/buffer setelah estimasi selesai SPJ lain). */
function parseScheduleQuery(query) {
  const { tanggal, jam_mulai, estimasi_hari, estimasi_jam } = query || {};
  if (!tanggal || !/^\d{4}-\d{2}-\d{2}$/.test(String(tanggal))) return null;
  const jam = /^\d{2}:\d{2}(:\d{2})?$/.test(String(jam_mulai || '')) ? String(jam_mulai) : '00:00';
  let estHari = parseInt(estimasi_hari, 10);
  let estJam = parseInt(estimasi_jam, 10);
  if (!Number.isFinite(estHari) || estHari < 0) estHari = 0;
  if (!Number.isFinite(estJam) || estJam < 0) estJam = 1;
  estHari = Math.min(365, estHari);
  estJam = Math.min(23, estJam);
  const excludeRaw = String(query.exclude_spj_id || '');
  const excludeId = UUID_RE.test(excludeRaw) ? excludeRaw : null;
  return { tanggal: String(tanggal), jamMulai: jam, estHari, estJam, excludeId };
}

const PERSON_AVAIL_SQL = {
  supir: `
    SELECT s.*, u.nama AS user_nama,
           b.nomor AS bentrok_spj, b.mulai AS bentrok_mulai,
           CASE WHEN b.nomor IS NULL THEN NULL ELSE b.selesai + make_interval(hours => $5::int) END AS bentrok_sampai
      FROM supir s
      LEFT JOIN users u ON u.id = s.user_id
      LEFT JOIN LATERAL (
        SELECT sp.nomor,
               (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time))::timestamp AS mulai,
               (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time)
                 + make_interval(days => COALESCE(sp.estimasi_hari,0)::int, hours => COALESCE(sp.estimasi_jam,1)::int))::timestamp AS selesai
          FROM spj sp
         WHERE sp.status NOT IN ('selesai','dibatalkan')
           AND (sp.supir_id = s.id OR EXISTS (SELECT 1 FROM spj_truk st WHERE st.spj_id = sp.id AND st.supir_id = s.id))
           AND ($6::uuid IS NULL OR sp.id <> $6::uuid)
           AND ($1::date + $2::time) < (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time)
                 + make_interval(days => COALESCE(sp.estimasi_hari,0)::int, hours => COALESCE(sp.estimasi_jam,1)::int)
                 + make_interval(hours => $5::int))
           AND (($1::date + $2::time) + make_interval(days => $3::int, hours => $4::int) + make_interval(hours => $5::int))
               > (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time))
         ORDER BY sp.tanggal_pengiriman, sp.jam_mulai NULLS FIRST LIMIT 1
      ) b ON true
     WHERE s.is_active ORDER BY s.nama`,
  kernet: `
    SELECT k.*, u.username AS akun_username, u.nama AS user_nama,
           b.nomor AS bentrok_spj, b.mulai AS bentrok_mulai,
           CASE WHEN b.nomor IS NULL THEN NULL ELSE b.selesai + make_interval(hours => $5::int) END AS bentrok_sampai
      FROM kernet k
      JOIN users u ON u.id = k.user_id AND u.is_active
      LEFT JOIN LATERAL (
        SELECT sp.nomor,
               (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time))::timestamp AS mulai,
               (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time)
                 + make_interval(days => COALESCE(sp.estimasi_hari,0)::int, hours => COALESCE(sp.estimasi_jam,1)::int))::timestamp AS selesai
          FROM spj sp
         WHERE sp.status NOT IN ('selesai','dibatalkan')
           AND (sp.kernet_id = k.id OR EXISTS (SELECT 1 FROM spj_truk st WHERE st.spj_id = sp.id AND st.kernet_id = k.id))
           AND ($6::uuid IS NULL OR sp.id <> $6::uuid)
           AND ($1::date + $2::time) < (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time)
                 + make_interval(days => COALESCE(sp.estimasi_hari,0)::int, hours => COALESCE(sp.estimasi_jam,1)::int)
                 + make_interval(hours => $5::int))
           AND (($1::date + $2::time) + make_interval(days => $3::int, hours => $4::int) + make_interval(hours => $5::int))
               > (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time))
         ORDER BY sp.tanggal_pengiriman, sp.jam_mulai NULLS FIRST LIMIT 1
      ) b ON true
     WHERE k.is_active ORDER BY k.nama`,
};

router.get('/supir-tersedia', requireRole('admin'), async (req, res, next) => {
  try {
    const sch = parseScheduleQuery(req.query);
    if (!sch) {
      const { rows } = await db.query(`
        SELECT s.*, u.nama AS user_nama
          FROM supir s LEFT JOIN users u ON u.id = s.user_id
         WHERE s.is_active ORDER BY s.nama`);
      return res.json({ data: rows, total: rows.length });
    }
    const buffer = bufferJamFromSettings(await getSettings());
    const { rows } = await db.query(PERSON_AVAIL_SQL.supir, [sch.tanggal, sch.jamMulai, sch.estHari, sch.estJam, buffer, sch.excludeId]);
    res.json({ data: rows, total: rows.length, buffer_jam: buffer });
  } catch (e) { next(e); }
});
router.get('/kernet-tersedia', requireRole('admin'), async (req, res, next) => {
  try {
    const sch = parseScheduleQuery(req.query);
    if (!sch) {
      const { rows } = await db.query(`
        SELECT k.*, u.username AS akun_username, u.nama AS user_nama
          FROM kernet k
          JOIN users u ON u.id = k.user_id AND u.is_active
         WHERE k.is_active ORDER BY k.nama`);
      return res.json({ data: rows, total: rows.length });
    }
    const buffer = bufferJamFromSettings(await getSettings());
    const { rows } = await db.query(PERSON_AVAIL_SQL.kernet, [sch.tanggal, sch.jamMulai, sch.estHari, sch.estJam, buffer, sch.excludeId]);
    res.json({ data: rows, total: rows.length, buffer_jam: buffer });
  } catch (e) { next(e); }
});

router.get('/:id', requireRole('admin', 'pimpinan', 'supir'), async (req, res, next) => {
  try {
    const params = [req.params.id];
    let own = '';
    if (req.user.role === 'supir') {
      own = ` AND (s.supir_id = (SELECT id FROM supir WHERE user_id = $${params.length + 1}) OR EXISTS (SELECT 1 FROM spj_truk stx JOIN supir sx ON sx.id = stx.supir_id WHERE stx.spj_id = s.id AND sx.user_id = $${params.length + 1}))`;
      params.push(req.user.id);
    }
    const { rows } = await db.query(`${BASE_SELECT} WHERE s.id = $1${own}`, params);
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'SPJ tidak ditemukan.' });
    const l = await db.query('SELECT * FROM loading WHERE spj_id = $1', [req.params.id]);
    const d = await db.query('SELECT * FROM pengiriman WHERE spj_id = $1', [req.params.id]);
    res.json({ ...rows[0], loading: l.rows[0] || null, pengiriman: d.rows[0] || null });
  } catch (e) { next(e); }
});

function hhmm(v) {
  if (!v) return '00:00';
  if (typeof v === 'string') return v.slice(0, 5);
  const d = new Date(v);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Status apakah supir masih boleh memilih/mengganti kernet (belum berangkat). */
async function kernetPickState(executor, s) {
  if (['dalam_perjalanan', 'tiba', 'selesai', 'dibatalkan'].includes(s.status)) {
    return { boleh: false, alasan: s.status === 'dibatalkan' ? 'SPJ sudah dibatalkan.' : 'SPJ sudah berangkat / selesai.' };
  }
  const d = await executor.query(
    `SELECT status FROM pengiriman
      WHERE spj_id = $1 AND status NOT IN ('belum_berangkat','dibatalkan')
      LIMIT 1`, [s.id]
  );
  if (d.rows[0]) return { boleh: false, alasan: `Pengiriman sudah berstatus "${d.rows[0].status}"; kernet tidak dapat diubah.` };
  return { boleh: true, alasan: null };
}

/** GET /:id/kernet-options — data truk SPJ + daftar kernet yang bisa dipilih supir. */
router.get('/:id/kernet-options', requireRole('admin', 'pimpinan', 'supir'), async (req, res, next) => {
  try {
    const params = [req.params.id];
    let own = '';
    if (req.user.role === 'supir') {
      own = ` AND (s.supir_id = (SELECT id FROM supir WHERE user_id = $${params.length + 1}) OR EXISTS (SELECT 1 FROM spj_truk stx JOIN supir sx ON sx.id = stx.supir_id WHERE stx.spj_id = s.id AND sx.user_id = $${params.length + 1}))`;
      params.push(req.user.id);
    }
    const sp = await db.query(`SELECT s.* FROM spj s WHERE s.id = $1${own}`, params);
    if (!sp.rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'SPJ tidak ditemukan.' });
    const s = sp.rows[0];
    const state = await kernetPickState(db, s);
    const { rows: truk } = await db.query(
      `SELECT st.id, st.spj_id, st.truk_id, st.supir_id, st.kernet_id, st.kernet_usulan_id,
              st.kernet_dipilih_at, st.kernet_dipilih_oleh, st.kernet_bukti_keberangkatan_url, st.kernet_bukti_at,
              t.nomor_polisi, t.kode_truk, t.kapasitas,
              sp2.nama AS supir_nama,
              k.nama AS kernet_nama, ku.nama AS kernet_usulan_nama
         FROM spj_truk st
         JOIN truk t ON t.id = st.truk_id
         LEFT JOIN supir sp2 ON sp2.id = st.supir_id
         LEFT JOIN kernet k ON k.id = st.kernet_id
         LEFT JOIN kernet ku ON ku.id = st.kernet_usulan_id
        WHERE st.spj_id = $1
        ORDER BY t.nomor_polisi`, [s.id]
    );
    const settings = await getSettings();
    const buffer = bufferJamFromSettings(settings);
    const estHari = Number(s.estimasi_hari) || 0;
    const estJam = Number(s.estimasi_jam) || 1;
    const { rows: kernetTersedia } = await db.query(
      `SELECT k.id, k.nama, k.telepon, u.username AS akun_username
         FROM kernet k
         JOIN users u ON u.id = k.user_id AND u.is_active
        WHERE k.is_active
          AND NOT EXISTS (
            SELECT 1 FROM spj_truk stx
             WHERE stx.spj_id = $1 AND stx.kernet_id = k.id
               AND ($7::uuid IS NULL OR stx.id <> $7::uuid)
          )
          AND NOT EXISTS (
            SELECT 1 FROM spj sp
             WHERE sp.status NOT IN ('selesai','dibatalkan')
               AND sp.id <> $1
               AND (sp.kernet_id = k.id OR EXISTS (SELECT 1 FROM spj_truk st WHERE st.spj_id = sp.id AND st.kernet_id = k.id))
               AND ($2::date + $3::time) < (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time)
                     + make_interval(days => COALESCE(sp.estimasi_hari,0)::int, hours => COALESCE(sp.estimasi_jam,1)::int)
                     + make_interval(hours => $6::int))
               AND (($2::date + $3::time) + make_interval(days => $4::int, hours => $5::int) + make_interval(hours => $6::int))
                   > (sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, '00:00'::time))
          )
        ORDER BY k.nama`,
      [s.id, s.tanggal_pengiriman, hhmm(s.jam_mulai), estHari, estJam, buffer, req.query.truk_id && UUID_RE.test(String(req.query.truk_id)) ? String(req.query.truk_id) : null]
    );
    res.json({
      spj_id: s.id,
      nomor: s.nomor,
      status: s.status,
      tanggal_pengiriman: s.tanggal_pengiriman,
      jam_mulai: s.jam_mulai,
      estimasi_hari: s.estimasi_hari,
      estimasi_jam: s.estimasi_jam,
      boleh_pilih: state.boleh,
      alasan: state.alasan,
      buffer_jam: buffer,
      truk,
      kernet_tersedia: kernetTersedia,
    });
  } catch (e) { next(e); }
});

/** PUT /:id/kernet-pilihan — supir memilih/mengganti/mengosongkan kernet per truk.
 *  Tanpa approval: pilihan langsung final. Hanya selama belum berangkat. */
router.put('/:id/kernet-pilihan', requireRole('supir', 'admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const sp = await client.query('SELECT * FROM spj WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!sp.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'SPJ tidak ditemukan.' }); }
    const s = sp.rows[0];
    if (s.status === 'dibatalkan') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INVALID_STATE', message: 'SPJ sudah dibatalkan.' });
    }
    if (req.user.role === 'supir') {
      const own = await client.query(
        `SELECT 1 FROM spj s
          WHERE s.id = $1 AND (
            s.supir_id = (SELECT id FROM supir WHERE user_id = $2)
            OR EXISTS (SELECT 1 FROM spj_truk stx JOIN supir sx ON sx.id = stx.supir_id WHERE stx.spj_id = s.id AND sx.user_id = $2)
          )`, [s.id, req.user.id]
      );
      if (!own.rows[0]) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'FORBIDDEN', message: 'SPJ ini bukan milik Anda.' }); }
    }
    const state = await kernetPickState(client, s);
    if (!state.boleh) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INVALID_STATE', message: state.alasan });
    }
    const body = req.body || {};
    const trukKey = UUID_RE.test(String(body.spj_truk_id || '')) ? String(body.spj_truk_id)
      : UUID_RE.test(String(body.truk_id || '')) ? String(body.truk_id) : null;
    if (!trukKey) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'VALIDATION', message: 'Truk tidak valid.' }); }
    const tr = await client.query(
      `SELECT st.*, t.nomor_polisi FROM spj_truk st JOIN truk t ON t.id = st.truk_id
        WHERE st.spj_id = $1 AND (st.id::text = $2 OR st.truk_id::text = $2)
        FOR UPDATE OF st`, [s.id, trukKey]
    );
    if (!tr.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Truk pada SPJ tidak ditemukan.' }); }
    const row = tr.rows[0];
    const rawKernet = body.kernet_id;
    const newKernetId = rawKernet && UUID_RE.test(String(rawKernet)) ? String(rawKernet) : null;
    if (rawKernet && !newKernetId) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Kernet tidak valid.' });
    }
    const oldKernetId = row.kernet_id || null;
    if (newKernetId === oldKernetId) {
      await client.query('COMMIT');
      return res.json({ ok: true, unchanged: true, spj_truk_id: row.id, kernet_id: oldKernetId });
    }
    let newKernet = null;
    if (newKernetId) {
      const kr = await client.query(
        `SELECT k.id, k.nama, k.user_id, u.username
           FROM kernet k JOIN users u ON u.id = k.user_id AND u.is_active
          WHERE k.id = $1 AND k.is_active`, [newKernetId]
      );
      if (!kr.rows[0]) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'VALIDATION', message: 'Kernet tidak aktif atau belum memiliki akun login.' });
      }
      newKernet = kr.rows[0];
      const usedOther = await client.query(
        `SELECT t.nomor_polisi FROM spj_truk stx JOIN truk t ON t.id = stx.truk_id
          WHERE stx.spj_id = $1 AND stx.kernet_id = $2 AND stx.id <> $3 LIMIT 1`,
        [s.id, newKernetId, row.id]
      );
      if (usedOther.rows[0]) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'KERNET_USED', message: `Kernet ${newKernet.nama} sudah dipilih pada truk ${usedOther.rows[0].nomor_polisi} di SPJ ini.` });
      }
      const settings = await getSettings();
      const buffer = bufferJamFromSettings(settings);
      const bentrok = await findPersonOverlap(
        client, 'kernet', newKernetId, s.tanggal_pengiriman, hhmm(s.jam_mulai),
        Number(s.estimasi_hari) || 0, Number(s.estimasi_jam) || 1, buffer, s.id
      );
      if (bentrok) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'KERNET_SCHEDULE_OVERLAP', message: `Kernet ${newKernet.nama} bentrok dengan SPJ ${bentrok.nomor} (termasuk jeda ${buffer} jam setelah estimasi selesai).` });
      }
    }
    const upd = await client.query(
      `UPDATE spj_truk
          SET kernet_id = $2,
              kernet_dipilih_oleh = CASE WHEN $2::uuid IS NULL THEN NULL ELSE $3::uuid END,
              kernet_dipilih_at = CASE WHEN $2::uuid IS NULL THEN NULL ELSE NOW() END,
              kernet_bukti_keberangkatan_url = NULL,
              kernet_bukti_at = NULL
        WHERE id = $1
        RETURNING id, spj_id, truk_id, kernet_id, kernet_dipilih_oleh, kernet_dipilih_at,
                  kernet_bukti_keberangkatan_url, kernet_bukti_at`,
      [row.id, newKernetId, req.user.id]
    );
    await client.query(
      `UPDATE spj SET kernet_id = (
          SELECT kernet_id FROM spj_truk WHERE spj_id = $1 ORDER BY created_at ASC, id ASC LIMIT 1
        ), updated_at = NOW() WHERE id = $1`, [s.id]
    );
    // Notifikasi kernet lama (bila diganti/dikosongkan)
    if (oldKernetId) {
      await client.query(
        `INSERT INTO notifications (user_id, judul, pesan, link)
         SELECT k.user_id,
                $3,
                CASE WHEN $2::uuid IS NULL
                     THEN 'Penugasan Anda sebagai kernet pada SPJ ' || $4 || ' (truk ' || $5 || ') dikosongkan oleh supir.'
                     ELSE 'Penugasan Anda sebagai kernet pada SPJ ' || $4 || ' (truk ' || $5 || ') diganti oleh supir.' END,
                '/kernet/tugas'
           FROM kernet k WHERE k.id = $1 AND k.user_id IS NOT NULL`,
        [oldKernetId, newKernetId, newKernetId ? 'Penugasan kernet diganti' : 'Penugasan kernet dikosongkan', s.nomor, row.nomor_polisi]
      );
    }
    // Notifikasi kernet baru + admin (siap cetak)
    if (newKernet) {
      const supRows = await client.query(
        `SELECT COALESCE(sp2.nama, 'Supir') AS nama FROM spj_truk st LEFT JOIN supir sp2 ON sp2.id = st.supir_id WHERE st.id = $1`,
        [row.id]
      );
      const supirNama = supRows.rows[0]?.nama || 'Supir';
      await createNotification(client, {
        userId: newKernet.user_id,
        judul: 'Anda ditugaskan sebagai kernet',
        pesan: `Supir ${supirNama} memilih Anda sebagai kernet pendamping SPJ ${s.nomor} (truk ${row.nomor_polisi}). Tunggu surat tugas dicetak Admin Kantor, lalu unggah bukti keberangkatan.`,
        link: '/kernet/tugas',
      });
      await createNotification(client, {
        role: 'admin',
        judul: 'SPJ siap cetak surat tugas kernet',
        pesan: `Kernet ${newKernet.nama} telah dipilih untuk SPJ ${s.nomor} (truk ${row.nomor_polisi}, supir ${supirNama}). Silakan cetak Surat Tugas Kernet.`,
        link: '/admin/monitoring-supir-kernet',
      });
    }
    await client.query('COMMIT');
    await logAudit({
      tipe: 'transaksi', aksi: 'ubah', target: `SPJ ${s.nomor} — kernet truk ${row.nomor_polisi}`, req,
      refType: 'spj', refId: s.id,
      detail: { spj_truk_id: row.id, truk_id: row.truk_id, kernet_lama: oldKernetId, kernet_baru: newKernetId, oleh: req.user.username || req.user.nama },
    });
    res.json({ ok: true, ...upd.rows[0] });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

/** POST — buat SPJ dari permintaan. Validasi: belum punya SPJ, truk tidak overlap, kapasitas cukup.
 *  kernet bersifat OPSIONAL (boleh kosong). */
router.post('/', requireRole('admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { permintaan_id, truk_id, truk_ids, supir_id, supir_ids, kernet_id, kernet_ids, tanggal_pengiriman, jam_mulai, keterangan, is_self_pickup, customer_vessel, estimasi_hari, estimasi_jam, penanggung_jawab } = req.body || {};
    const selfPickup = !!is_self_pickup;
    if (!permintaan_id || !tanggal_pengiriman) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'permintaan dan tanggal pengiriman wajib diisi.' });
    }
    const estHari = Number(estimasi_hari);
    const estJam = Number(estimasi_jam);
    if (!Number.isInteger(estHari) || !Number.isInteger(estJam) || estHari < 0 || estJam < 0 || estJam > 23 || (estHari === 0 && estJam === 0)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Estimasi durasi wajib diisi (hari >= 0, jam 0-23, dan total durasi > 0).' });
    }
    // Normalisasi daftar truk (array). Dukung format lama truk_id tunggal untuk backward compat.
    const trukList = Array.isArray(truk_ids) && truk_ids.length
      ? truk_ids.map((id, i) => ({ truk_id: id, supir_id: Array.isArray(supir_ids) ? supir_ids[i] : supir_id, kernet_id: Array.isArray(kernet_ids) ? kernet_ids[i] : kernet_id }))
      : truk_id ? [{ truk_id, supir_id, kernet_id }] : [];
    if (!selfPickup && !trukList.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Minimal satu truk wajib dipilih.' });
    }
    if (!selfPickup) {
      for (const x of trukList) {
        if (!x.truk_id || !x.supir_id) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'VALIDATION', message: 'Setiap truk wajib memiliki supir.' });
        }
      }
      const trukIds = trukList.map((x) => x.truk_id);
      if (new Set(trukIds).size !== trukIds.length) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'VALIDATION', message: 'Truk yang sama tidak boleh dipilih dua kali dalam SPJ yang sama.' });
      }
      const supirIds = trukList.map((x) => x.supir_id);
      if (new Set(supirIds).size !== supirIds.length) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'VALIDATION', message: 'Supir yang sama tidak boleh dipilih lebih dari satu kali dalam SPJ yang sama.' });
      }
    }
    // 1. ambil permintaan
    const p = await client.query('SELECT * FROM permintaan WHERE id = $1 FOR UPDATE', [permintaan_id]);
    if (!p.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Permintaan tidak ditemukan.' }); }
    const perm = p.rows[0];
    // 2. cek sudah punya SPJ non-draft
    const existing = await client.query(
      `SELECT id, nomor FROM spj WHERE permintaan_id = $1 AND status <> 'dibatalkan' AND status <> 'draft'`, [permintaan_id]
    );
    if (existing.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'HAS_SPJ', message: `Permintaan ini sudah memiliki SPJ ${existing.rows[0].nomor}.` });
    }
    // 3. validasi kapasitas + overlap tiap truk & orang (supir/kernet)
    let totalKap = 0;
    const trukData = [];
    const s2 = await getSettings();
    const bufferJam = bufferJamFromSettings(s2);
    for (const x of trukList) {
      const truk = await client.query('SELECT * FROM truk WHERE id = $1', [x.truk_id]);
      if (!truk.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Truk tidak ditemukan.' }); }
      trukData.push(truk.rows[0]);
      totalKap += Number(truk.rows[0].kapasitas);
      const startNew = jam_mulai || '00:00';
      const overlap = await findTruckOverlap(client, x.truk_id, tanggal_pengiriman, startNew, estHari, estJam, null);
      if (overlap) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'SCHEDULE_OVERLAP', message: `Jadwal truk ${truk.rows[0].nomor_polisi} bentrok dengan SPJ ${overlap.nomor} (overlap estimasi waktu).` });
      }
      if (!selfPickup) {
        if (x.supir_id) {
          const bentrok = await findPersonOverlap(client, 'supir', x.supir_id, tanggal_pengiriman, startNew, estHari, estJam, bufferJam, null);
          if (bentrok) {
            const sp = await client.query('SELECT nama FROM supir WHERE id = $1', [x.supir_id]);
            await client.query('ROLLBACK');
            return res.status(409).json({ error: 'SUPIR_SCHEDULE_OVERLAP', message: `Supir ${sp.rows[0]?.nama || 'tersebut'} bentrok dengan SPJ ${bentrok.nomor} (termasuk jeda ${bufferJam} jam setelah estimasi selesai).` });
          }
        }
        // Kernet pada form admin hanya USULAN (rekomendasi); tidak memblokir jadwal.
        // Penugasan final dilakukan supir saat mengecek SPJ.
        if (x.kernet_id) {
          const kr = await client.query(
            `SELECT k.id FROM kernet k JOIN users u ON u.id = k.user_id AND u.is_active
              WHERE k.id = $1 AND k.is_active`, [x.kernet_id]
          );
          if (!kr.rows[0]) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'VALIDATION', message: 'Kernet usulan tidak valid atau belum memiliki akun aktif.' });
          }
        }
      }
    }
    if (!selfPickup && Number(perm.jumlah) > 0 && totalKap < Number(perm.jumlah)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'TRUCK_CAPACITY', message: `Total kapasitas truk (${totalKap} L) kurang dari jumlah permintaan (${parseFloat(perm.jumlah).toFixed(0)} L).` });
    }

    const nomor = await nextNomor(`${s2.prefix_spj || 'SPJ'}-`, 'spj', ttmm(tanggal_pengiriman));
    const first = trukList[0] || {};
    const { rows } = await client.query(
      `INSERT INTO spj (nomor, tanggal, permintaan_id, customer_id, lokasi_id, alamat, jenis_solar_id, jumlah_perintah,
                        truk_id, supir_id, kernet_id, tanggal_pengiriman, jam_mulai, jam_selesai, keterangan, user_id, status,
                        is_self_pickup, customer_vessel, estimasi_hari, estimasi_jam, penanggung_jawab)
        VALUES ($1,NOW()::date,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'dijadwalkan',$16,$17,$18,$19,$20) RETURNING *`,
      [nomor, permintaan_id, perm.customer_id, perm.lokasi_id, perm.alamat || null, perm.jenis_solar_id, perm.jumlah,
       first.truk_id || null, first.supir_id || null, null, tanggal_pengiriman, jam_mulai || null, null, keterangan, req.user.id,
       selfPickup, selfPickup ? (customer_vessel || null) : null, estHari, estJam, (penanggung_jawab ? String(penanggung_jawab).trim() : null)]
    );
    // Simpan semua truk ke pivot spj_truk (hanya jika bukan self-pickup).
    // kernet_id = penugasan final (diisi supir), kernet_usulan_id = usulan admin.
    if (!selfPickup) {
      for (let i = 0; i < trukList.length; i++) {
        await client.query(
          `INSERT INTO spj_truk (spj_id, truk_id, supir_id, kernet_id, kernet_usulan_id) VALUES ($1,$2,$3,NULL,$4)`,
          [rows[0].id, trukList[i].truk_id, trukList[i].supir_id, trukList[i].kernet_id || null]
        );
      }
    }
    await client.query('UPDATE permintaan SET status = $1, updated_at = NOW() WHERE id = $2', ['dijadwalkan', permintaan_id]);
    // Notifikasi ke semua supir (multi-truk)
    for (const x of trukList) {
      if (!x.supir_id) continue;
      await client.query(
        `INSERT INTO notifications (user_id, judul, pesan, link)
         SELECT user_id, 'SPJ ditugaskan', 'Anda mendapat tugas SPJ ' || $2 || '. Silakan cek SPJ dan pilih kernet pendamping bila diperlukan.', '/supir/dashboard?spj=' || $3::text
           FROM supir WHERE id = $1 AND user_id IS NOT NULL`,
        [x.supir_id, nomor, rows[0].id]
      );
    }
    // Notifikasi jadwal pengiriman ke admin
    if (notifOn(s2, 'jadwal')) {
      const cust = await client.query('SELECT nama FROM customers WHERE id = $1', [perm.customer_id]);
      const nm = cust.rows[0]?.nama || 'pelanggan';
      await notifyRole(client, 'admin', 'Jadwal pengiriman',
        `Jadwal pengiriman ${nomor} untuk pelanggan ${nm} pada ${tanggal_pengiriman}.`, '/admin/jadwal');
    }
    await client.query('COMMIT');
    await logAudit({ tipe: 'transaksi', aksi: 'tambah', target: `SPJ — ${rows[0].nomor || ''}`, req,
      refType: 'spj', refId: rows[0].id, statusTo: rows[0].status || 'dijadwalkan',
      meta: { nomor: rows[0].nomor, permintaan_id, jumlah_perintah: rows[0].jumlah_perintah } });
    res.status(201).json(rows[0]);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

/** PUT /:id — ubah jadwal & armada SPJ (admin). Boleh saat belum ada loading, atau
 *  antrian loading berstatus 'menunggu' dibatalkan otomatis dalam transaksi yang sama.
 *  Ditolak bila ada loading proses/selesai atau pengiriman sudah berjalan. */
router.put('/:id', requireRole('admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const cur = await client.query('SELECT * FROM spj WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!cur.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'SPJ tidak ditemukan.' }); }
    const s = cur.rows[0];
    if (['selesai', 'dibatalkan', 'dalam_perjalanan', 'tiba'].includes(s.status)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INVALID_STATE', message: `SPJ berstatus "${s.status}" tidak bisa diubah.` });
    }
    const l = await client.query('SELECT * FROM loading WHERE spj_id = $1 FOR UPDATE', [s.id]);
    const loadings = l.rows;
    if (loadings.some((x) => x.status === 'proses')) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'LOADING_IN_PROGRESS', message: 'Ada loading yang sedang berlangsung; selesaikan dulu atau urungkan di Antrian Loading sebelum mengubah SPJ.' });
    }
    if (loadings.some((x) => x.status === 'selesai')) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'LOADING_COMPLETED', message: 'Sudah ada loading selesai. Lakukan reversal loading di Antrian Loading atau batalkan SPJ sebelum mengubah jadwal/armada.' });
    }
    const d = await client.query(`SELECT * FROM pengiriman WHERE spj_id = $1 AND status <> 'dibatalkan' FOR UPDATE`, [s.id]);
    if (d.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'TRIP_STARTED', message: `Ada pengiriman berstatus "${d.rows[0].status}"; SPJ tidak bisa diubah.` });
    }
    const tr = assertTransition('spj', s.status, 'dijadwalkan');
    if (tr) { await client.query('ROLLBACK'); return res.status(409).json(tr); }

    const body = req.body || {};
    const { tanggal_pengiriman, jam_mulai, keterangan, is_self_pickup, customer_vessel, truk_id, truk_ids, supir_id, supir_ids, kernet_id, kernet_ids, estimasi_hari, estimasi_jam } = body;
    if (!tanggal_pengiriman || !/^\d{4}-\d{2}-\d{2}$/.test(String(tanggal_pengiriman))) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Tanggal pengiriman wajib diisi dengan format yang benar.' });
    }
    if (jam_mulai && !/^\d{2}:\d{2}(:\d{2})?$/.test(String(jam_mulai))) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Format jam mulai tidak valid.' });
    }
    const selfPickup = !!is_self_pickup;
    const estHari = Number(estimasi_hari);
    const estJam = Number(estimasi_jam);
    if (!Number.isInteger(estHari) || !Number.isInteger(estJam) || estHari < 0 || estJam < 0 || estJam > 23 || (estHari === 0 && estJam === 0)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Estimasi durasi wajib diisi (hari >= 0, jam 0-23, dan total durasi > 0).' });
    }
    // Normalisasi daftar truk (array). Dukung format lama truk_id tunggal.
    const trukList = selfPickup ? [] : (Array.isArray(truk_ids) && truk_ids.length
      ? truk_ids.map((id, i) => ({ truk_id: id, supir_id: Array.isArray(supir_ids) ? supir_ids[i] : supir_id, kernet_id: Array.isArray(kernet_ids) ? kernet_ids[i] : kernet_id }))
      : truk_id ? [{ truk_id, supir_id, kernet_id }] : []);
    if (!selfPickup) {
      if (!trukList.length) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'VALIDATION', message: 'Minimal satu truk wajib dipilih.' });
      }
      for (const x of trukList) {
        if (!x.truk_id || !x.supir_id) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'VALIDATION', message: 'Setiap truk wajib memiliki supir.' });
        }
      }
      const trukIds = trukList.map((x) => x.truk_id);
      if (new Set(trukIds).size !== trukIds.length) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'VALIDATION', message: 'Truk yang sama tidak boleh dipilih dua kali dalam SPJ yang sama.' });
      }
      const supirIds = trukList.map((x) => x.supir_id);
      if (new Set(supirIds).size !== supirIds.length) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'VALIDATION', message: 'Supir yang sama tidak boleh dipilih lebih dari satu kali dalam SPJ yang sama.' });
      }
    }

    const p = await client.query('SELECT * FROM permintaan WHERE id = $1', [s.permintaan_id]);
    const perm = p.rows[0];
    const jumlahButuh = Number(perm?.jumlah ?? s.jumlah_perintah ?? 0);
    const settings = await getSettings();
    const bufferJam = bufferJamFromSettings(settings);
    let totalKap = 0;
    for (const x of trukList) {
      const truk = await client.query('SELECT * FROM truk WHERE id = $1', [x.truk_id]);
      if (!truk.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Truk tidak ditemukan.' }); }
      totalKap += Number(truk.rows[0].kapasitas);
      const startNew = jam_mulai || '00:00';
      const overlap = await findTruckOverlap(client, x.truk_id, tanggal_pengiriman, startNew, estHari, estJam, s.id);
      if (overlap) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'SCHEDULE_OVERLAP', message: `Jadwal truk ${truk.rows[0].nomor_polisi} bentrok dengan SPJ ${overlap.nomor} (overlap estimasi waktu).` });
      }
      const supirOverlap = await findPersonOverlap(client, 'supir', x.supir_id, tanggal_pengiriman, startNew, estHari, estJam, bufferJam, s.id);
      if (supirOverlap) {
        const sp = await client.query('SELECT nama FROM supir WHERE id = $1', [x.supir_id]);
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'SUPIR_SCHEDULE_OVERLAP', message: `Supir ${sp.rows[0]?.nama || 'tersebut'} bentrok dengan SPJ ${supirOverlap.nomor} (termasuk jeda ${bufferJam} jam setelah estimasi selesai).` });
      }
      // Kernet admin = usulan saja (tidak memblokir jadwal, bukan penugasan final).
      if (x.kernet_id) {
        const kr = await client.query(
          `SELECT k.id FROM kernet k JOIN users u ON u.id = k.user_id AND u.is_active
            WHERE k.id = $1 AND k.is_active`, [x.kernet_id]
        );
        if (!kr.rows[0]) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'VALIDATION', message: 'Kernet usulan tidak valid atau belum memiliki akun aktif.' });
        }
      }
    }
    if (!selfPickup && jumlahButuh > 0 && totalKap < jumlahButuh) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'TRUCK_CAPACITY', message: `Total kapasitas truk (${totalKap} L) kurang dari jumlah permintaan (${jumlahButuh.toFixed(0)} L).` });
    }

    const oldPivot = await client.query('SELECT truk_id, supir_id, kernet_id FROM spj_truk WHERE spj_id = $1', [s.id]);
    const oldSupirIds = new Set([s.supir_id, ...oldPivot.rows.map((r) => r.supir_id)].filter(Boolean));
    const oldKernetIds = new Set([s.kernet_id, ...oldPivot.rows.map((r) => r.kernet_id)].filter(Boolean));

    // Alert keterlambatan lama tidak relevan setelah jadwal/armada diubah
    await cleanupSpjNotifications(client, s.id);

    // Antrian loading yang masih menunggu dibatalkan (dihapus) dalam transaksi yang sama.
    const del = await client.query(`DELETE FROM loading WHERE spj_id = $1 AND status = 'menunggu' RETURNING id`, [s.id]);
    await client.query('DELETE FROM spj_truk WHERE spj_id = $1', [s.id]);
    for (const x of trukList) {
      await client.query(
        `INSERT INTO spj_truk (spj_id, truk_id, supir_id, kernet_id, kernet_usulan_id) VALUES ($1,$2,$3,$4,$5)`,
        [s.id, x.truk_id, x.supir_id, null, x.kernet_id || null]
      );
    }
    const first = trukList[0] || {};
    const upd = await client.query(
      `UPDATE spj SET tanggal_pengiriman = $2, jam_mulai = $3, jam_selesai = NULL,
          truk_id = $4, supir_id = $5, kernet_id = $6, keterangan = $7,
          is_self_pickup = $8, customer_vessel = $9, estimasi_hari = $10, estimasi_jam = $11,
          status = 'dijadwalkan', updated_at = NOW()
        WHERE id = $1 RETURNING *`,
      [s.id, tanggal_pengiriman, jam_mulai || null, first.truk_id || null, first.supir_id || null, null,
       keterangan ?? null, selfPickup, selfPickup ? (customer_vessel || null) : null, estHari, estJam]
    );
    if (s.permintaan_id) {
      await client.query(
        `UPDATE permintaan SET status = 'dijadwalkan', updated_at = NOW()
          WHERE id = $1 AND status NOT IN ('selesai','dibatalkan')`, [s.permintaan_id]
      );
    }
    // Notifikasi supir yang baru dipasang / dilepas dari SPJ ini.
    const newSupirIds = new Set(trukList.map((x) => x.supir_id).filter(Boolean));
    for (const sid of newSupirIds) {
      if (oldSupirIds.has(sid)) continue;
      await client.query(
        `INSERT INTO notifications (user_id, judul, pesan, link)
         SELECT user_id, 'SPJ ditugaskan', 'Anda mendapat tugas SPJ ' || $2 || ' (jadwal diperbarui).', '/supir/dashboard?spj=' || $3::text
           FROM supir WHERE id = $1 AND user_id IS NOT NULL`,
        [sid, s.nomor, s.id]
      );
    }
    for (const sid of oldSupirIds) {
      if (newSupirIds.has(sid)) continue;
      await client.query(
        `INSERT INTO notifications (user_id, judul, pesan, link)
         SELECT user_id, 'Penugasan SPJ dilepas', 'Penugasan Anda pada SPJ ' || $2 || ' telah dilepas oleh admin.', '/supir/dashboard'
           FROM supir WHERE id = $1 AND user_id IS NOT NULL`,
        [sid, s.nomor]
      );
    }
    // Penugasan kernet final dibersihkan saat admin mengubah armada/jadwal.
    for (const kid of oldKernetIds) {
      await client.query(
        `INSERT INTO notifications (user_id, judul, pesan, link)
         SELECT k.user_id, 'Penugasan kernet dilepas', 'Penugasan Anda sebagai kernet pada SPJ ' || $2 || ' telah dilepas karena jadwal/armada diubah admin.', '/kernet/tugas'
           FROM kernet k WHERE k.id = $1 AND k.user_id IS NOT NULL`,
        [kid, s.nomor]
      );
    }
    await client.query('COMMIT');
    await logAudit({
      tipe: 'transaksi', aksi: 'ubah', target: `SPJ — ${s.nomor}`, req,
      refType: 'spj', refId: s.id, statusFrom: s.status, statusTo: 'dijadwalkan',
      detail: {
        sebelum: {
          tanggal_pengiriman: s.tanggal_pengiriman, jam_mulai: s.jam_mulai,
          estimasi_hari: s.estimasi_hari, estimasi_jam: s.estimasi_jam,
          is_self_pickup: s.is_self_pickup, customer_vessel: s.customer_vessel,
          keterangan: s.keterangan, truk_ids: oldPivot.rows.map((r) => r.truk_id),
        },
        sesudah: {
          tanggal_pengiriman, jam_mulai: jam_mulai || null, estimasi_hari: estHari,
          estimasi_jam: estJam, is_self_pickup: selfPickup,
          customer_vessel: selfPickup ? (customer_vessel || null) : null,
          keterangan: keterangan ?? null, truk_ids: trukList.map((x) => x.truk_id),
        },
        loading_menunggu_dibatalkan: del.rows.length,
      },
      meta: { nomor: s.nomor, loading_menunggu_dibatalkan: del.rows.length },
    });
    res.json({ ...upd.rows[0], loading_menunggu_dibatalkan: del.rows.length });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

/** PUT /:id/status — transisi jalur utamanya dari dashboard kapten/loading; di sini terbatas */
/** PUT /:id/status - transisi manual terbatas (jalur utama tetap via loading/pengiriman). */
router.put('/:id/status', requireRole('admin', 'supir'), async (req, res, next) => {
  try {
    const { status } = req.body || {};
    const allowed = ['dijadwalkan', 'menunggu_loading', 'loading', 'dalam_perjalanan', 'tiba', 'selesai', 'draft'];
    if (!status || !allowed.includes(status)) return res.status(400).json({ error: 'VALIDATION', message: 'Status tidak valid.' });
    if (req.user.role === 'supir') {
      const own = await db.query(
        `SELECT 1 FROM spj s
          WHERE s.id = $1 AND (
            s.supir_id = (SELECT id FROM supir WHERE user_id = $2)
            OR EXISTS (SELECT 1 FROM spj_truk stx JOIN supir sx ON sx.id = stx.supir_id WHERE stx.spj_id = s.id AND sx.user_id = $2)
          )`,
        [req.params.id, req.user.id]
      );
      if (!own.rows[0]) return res.status(403).json({ error: 'FORBIDDEN', message: 'SPJ ini bukan milik Anda.' });
      if (!['tiba', 'selesai'].includes(status)) {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'Supir hanya bisa set tiba/selesai.' });
      }
    }
    if (status === 'dalam_perjalanan') {
      return res.status(409).json({ error: 'INVALID_STATE', message: 'Keberangkatan dikonfirmasi lewat PUT /pengiriman/:id/berangkat.' });
    }
    const old = await db.query('SELECT status, nomor FROM spj WHERE id = $1', [req.params.id]);
    if (!old.rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'SPJ tidak ditemukan.' });
    const err = assertTransition('spj', old.rows[0].status, status);
    if (err) return res.status(409).json(err);
    if (old.rows[0].status === status) return res.json({ ...old.rows[0], id: req.params.id });
    const { rows } = await db.query('UPDATE spj SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *', [status, req.params.id]);
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `SPJ - ${rows[0].nomor || old.rows[0].nomor}`, req,
      refType: 'spj', refId: req.params.id, statusFrom: old.rows[0].status, statusTo: status,
      meta: { nomor: rows[0].nomor } });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

router.put('/:id/batal', requireRole('admin'), async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM spj WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'SPJ tidak ditemukan.' }); }
    const s = rows[0];
    if (s.status === 'dibatalkan') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'INVALID_STATE', message: 'SPJ sudah dibatalkan.' }); }
    if (s.status === 'selesai') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'INVALID_STATE', message: 'SPJ yang sudah selesai tidak bisa dibatalkan.' }); }

    const alasan = String((req.body || {}).alasan || '').trim();
    if (alasan.length < 5) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'VALIDATION', message: 'Alasan pembatalan wajib diisi (minimal 5 karakter).' });
    }

    const l = await client.query('SELECT * FROM loading WHERE spj_id = $1 FOR UPDATE', [s.id]);
    const loadings = l.rows;
    if (loadings.some((x) => x.status === 'proses')) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'LOADING_IN_PROGRESS', message: 'Ada loading yang sedang berlangsung; tunggu selesai atau urungkan di Antrian Loading.' });
    }

    const d = await client.query('SELECT * FROM pengiriman WHERE spj_id = $1 FOR UPDATE', [s.id]);
    const deliveries = d.rows;
    const started = deliveries.find((x) => x.status !== 'belum_berangkat');
    if (started) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'TRIP_STARTED', message: `Ada pengiriman berstatus "${started.status}"; SPJ tidak bisa dibatalkan karena solar sudah tidak berada di tangki jetty.` });
    }

    // Hapus alert keterlambatan lama SPJ beserta loading/pengiriman sebelum baris loading dihapus
    await cleanupSpjNotifications(client, s.id);

    // Proses semua loading (multi-truk): menunggu -> hapus; selesai -> kembalikan stok lalu hapus.
    for (const ld of loadings) {
      if (!ld || ld.status === 'menunggu') {
        if (ld) await client.query('DELETE FROM loading WHERE id = $1', [ld.id]);
        continue;
      }
      if (ld.status === 'selesai') {
        const vol = Number(ld.volume_aktual);
        if (Number.isFinite(vol) && vol > 0) {
          const tk = await client.query('SELECT * FROM tangki WHERE id = $1 FOR UPDATE', [ld.tangki_id]);
          if (!tk.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'NOT_FOUND', message: 'Tangki asal tidak ditemukan.' }); }
          const saldoSebelum = Number(tk.rows[0].stok_saat_ini);
          const saldoSesudah = saldoSebelum + vol;
          await client.query(
            `UPDATE tangki SET stok_saat_ini = $1::numeric,
               status = CASE WHEN $1::numeric <= 0 THEN 'kosong'::stok_status
                             WHEN $1::numeric <= batas_minimum THEN 'rendah'::stok_status
                             WHEN $1::numeric < batas_minimum * 2 THEN 'waspada'::stok_status
                             ELSE 'normal'::stok_status END,
               jenis_solar_id = COALESCE(jenis_solar_id, $3),
               updated_at = NOW() WHERE id = $2`,
            [saldoSesudah, ld.tangki_id, s.jenis_solar_id]
          );
          await client.query(
            `INSERT INTO stok_mutasi (tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan)
             VALUES ($1,'masuk',$2,$3,$4,'pembatalan_spj',$5,$6)`,
            [ld.tangki_id, vol, saldoSebelum, saldoSesudah, s.id, `Pengembalian stok pembatalan SPJ ${s.nomor} (${alasan})`]
          );
        }
        await client.query('DELETE FROM loading WHERE id = $1', [ld.id]);
        continue;
      }
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'INVALID_STATE', message: `Loading berstatus "${ld.status}" tidak bisa dibatalkan otomatis pada SPJ ini.` });
    }

    // Tandai semua pengiriman terkait dibatalkan + simpan alasan.
    for (const dr of deliveries) {
      await client.query(
        `UPDATE pengiriman SET status = 'dibatalkan', keterangan = $2, updated_at = NOW() WHERE id = $1`,
        [dr.id, `Dibatalkan: ${alasan}`]
      );
    }

    // Bersihkan penugasan kernet (final) & beri tahu kernet terkait.
    const oldKernets = await client.query(
      `SELECT DISTINCT k.id, k.user_id, k.nama FROM spj_truk st JOIN kernet k ON k.id = st.kernet_id WHERE st.spj_id = $1`,
      [s.id]
    );
    await client.query('UPDATE spj_truk SET kernet_id = NULL, kernet_dipilih_oleh = NULL, kernet_dipilih_at = NULL WHERE spj_id = $1', [s.id]);
    for (const kr of oldKernets.rows) {
      if (!kr.user_id) continue;
      await createNotification(client, {
        userId: kr.user_id,
        judul: 'SPJ dibatalkan',
        pesan: `SPJ ${s.nomor} yang menugaskan Anda sebagai kernet telah dibatalkan oleh admin: ${alasan}`,
        link: '/kernet/tugas',
      });
    }
    const upd = await client.query(
      `UPDATE spj SET status = 'dibatalkan', kernet_id = NULL, keterangan_batal = $2, dibatalkan_oleh = $3,
          dibatalkan_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *`,
      [s.id, alasan, req.user.id]
    );
    // permintaan kembali ke antrean agar bisa dibuatkan SPJ baru
    if (s.permintaan_id) {
      await client.query(
        `UPDATE permintaan SET status = 'diproses', updated_at = NOW()
          WHERE id = $1 AND status = 'dijadwalkan'`, [s.permintaan_id]
      );
    }
    await client.query(
      `INSERT INTO notifications (user_id, judul, pesan, link)
       SELECT user_id, 'SPJ dibatalkan', 'SPJ ' || $2 || ' telah dibatalkan oleh admin: ' || $3, '/supir/dashboard?spj=' || $4::text
         FROM supir WHERE id = $1 AND user_id IS NOT NULL`,
      [s.supir_id, s.nomor, alasan, s.id]
    );
    await client.query('COMMIT');
    await logAudit({ tipe: 'transaksi', aksi: 'status', target: `SPJ — ${s.nomor || s.id}`, req,
      refType: 'spj', refId: s.id, statusFrom: s.status, statusTo: 'dibatalkan',
      meta: { nomor: s.nomor, alasan } });
    res.json(upd.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

/** Detail fills: segel & kualitas (dipakai supir/kapten saat serah terima) */
router.put('/:id/detail', requireRole('admin', 'jetty', 'supir'), async (req, res, next) => {
  try {
    const cur = await db.query('SELECT id, status, supir_id FROM spj WHERE id = $1', [req.params.id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'SPJ tidak ditemukan.' });
    const spjCur = cur.rows[0];
    if (spjCur.status === 'dibatalkan') {
      return res.status(409).json({ error: 'INVALID_STATE', message: 'SPJ yang sudah dibatalkan tidak bisa diubah.' });
    }
    if (req.user.role === 'supir') {
      const own = await db.query(
        `SELECT 1 FROM spj s
          WHERE s.id = $1 AND (
            s.supir_id = (SELECT id FROM supir WHERE user_id = $2)
            OR EXISTS (SELECT 1 FROM spj_truk stx JOIN supir sx ON sx.id = stx.supir_id WHERE stx.spj_id = s.id AND sx.user_id = $2)
          )`,
        [req.params.id, req.user.id]
      );
      if (!own.rows[0]) return res.status(403).json({ error: 'FORBIDDEN', message: 'SPJ ini bukan milik Anda.' });
    }
    const body = req.body || {};
    const onlySigner = Object.keys(body).every((k) => ['penanggung_jawab'].includes(k));
    if (spjCur.status === 'selesai' && !onlySigner) {
      return res.status(409).json({ error: 'INVALID_STATE', message: 'SPJ yang sudah selesai tidak bisa diubah (kecuali penanggung jawab cetak).' });
    }
    const num = (v) => { if (v === '' || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
    const nomor_segel_atas = body.nomor_segel_atas;
    const nomor_segel_bawah = body.nomor_segel_bawah;
    const temperatur = num(body.temperatur);
    const density = num(body.density);
    const flashpoint = num(body.flashpoint);
    const water_content = num(body.water_content);
    const penanggung_jawab = body.penanggung_jawab !== undefined ? (String(body.penanggung_jawab).trim() || null) : undefined;
    const { rows } = await db.query(
      `UPDATE spj SET nomor_segel_atas = COALESCE($1, nomor_segel_atas), nomor_segel_bawah = COALESCE($2, nomor_segel_bawah),
         temperatur = COALESCE($3, temperatur), density = COALESCE($4, density),
         flashpoint = COALESCE($5, flashpoint), water_content = COALESCE($6, water_content),
         penanggung_jawab = COALESCE($7, penanggung_jawab), updated_at = NOW()
       WHERE id = $8 RETURNING *`,
      [nomor_segel_atas, nomor_segel_bawah, temperatur, density, flashpoint, water_content, penanggung_jawab, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'NOT_FOUND', message: 'SPJ tidak ditemukan.' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

function ttmm(dateStr) {
  // SPJ-TTNN-NNN → menggunakan tahun & bulan dari tanggal pengiriman
  const [y, m] = String(dateStr).slice(0, 7).split('-');
  return String(y).slice(2) + m;
}

module.exports = router;