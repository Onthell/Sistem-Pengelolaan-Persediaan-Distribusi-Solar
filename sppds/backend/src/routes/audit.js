const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { logAudit } = require('../audit');

const router = Router();
router.use(requireAuth);

/** GET /api/audit — daftar log aktivitas (read-only). Filter: tipe, tanggal, pencarian.
 *  Hanya super_admin dan pimpinan. Admin operasional TIDAK boleh membaca log. */
/** GET /api/audit ? daftar log aktivitas (read-only). Hanya super_admin dan pimpinan. */
router.get('/', requireRole('super_admin', 'pimpinan'), async (req, res, next) => {
  try {
    const tipe = String(req.query.tipe || '').trim();
    const aksi = String(req.query.aksi || '').trim();
    const tanggal_awal = String(req.query.tanggal_awal || req.query.dari || '').trim();
    const tanggal_akhir = String(req.query.tanggal_akhir || req.query.sampai || '').trim();
    const search = String(req.query.search || req.query.q || '').trim();
    const user = String(req.query.user || req.query.username || '').trim();
    const sukses = String(req.query.sukses || '').trim();
    const sensitive = String(req.query.sensitive || '').trim();

    const params = [];
    const conds = [];
    if (tipe) { params.push(tipe); conds.push(`a.tipe = $${params.length}`); }
    if (aksi) { params.push(aksi); conds.push(`a.aksi = $${params.length}`); }
    if (tanggal_awal) { params.push(tanggal_awal); conds.push(`a.waktu::date >= $${params.length}::date`); }
    if (tanggal_akhir) { params.push(tanggal_akhir); conds.push(`a.waktu::date <= $${params.length}::date`); }
    if (user) {
      params.push(`%${user}%`);
      const i = params.length;
      conds.push(`(COALESCE(u.username,'') ILIKE $${i} OR COALESCE(u.nama,'') ILIKE $${i} OR COALESCE(a.user_nama,'') ILIKE $${i})`);
    }
    if (sukses === '1' || sukses === 'true') { conds.push('a.sukses = true'); }
    if (sukses === '0' || sukses === 'false') { conds.push('a.sukses = false'); }
    if (sensitive === '1' || sensitive === 'true') {
      conds.push(`(
        a.aksi IN ('forgot_password','reset_password','restore')
        OR a.tipe = 'sistem'
        OR (a.tipe='master' AND a.aksi IN ('hapus'))
        OR COALESCE(a.target,'') ILIKE '%sesi%'
        OR COALESCE(a.target,'') ILIKE '%password%'
        OR COALESCE(a.target,'') ILIKE '%permintaan akun%'
        OR COALESCE(a.target,'') ILIKE '%restore%'
      )`);
    }
    if (search) {
      params.push(`%${search}%`);
      const i = params.length;
      conds.push(`(a.target ILIKE $${i} OR a.user_nama ILIKE $${i} OR u.nama ILIKE $${i} OR u.username ILIKE $${i} OR a.detail::text ILIKE $${i} OR a.aksi ILIKE $${i} OR a.tipe ILIKE $${i})`);
    }
    const where = conds.length ? ' WHERE ' + conds.join(' AND ') : '';
    const { rows } = await db.query(
      `SELECT a.id, a.waktu, a.tipe, a.aksi, a.target, a.detail, a.user_nama, a.ip, a.sukses,
              a.ref_type, a.ref_id, a.status_from, a.status_to, a.actor_role, a.meta,
              COALESCE(u.nama, a.user_nama) AS pengguna, u.username, COALESCE(a.actor_role, u.role::text) AS role
         FROM audit_log a
         LEFT JOIN users u ON u.id = a.user_id
         ${where}
        ORDER BY a.waktu DESC
        LIMIT 500`, params
    );
    res.json({ data: rows, total: rows.length });
  } catch (e) { next(e); }
});

/** GET /api/audit/timeline — timeline per entitas transaksi. */
router.get('/timeline', async (req, res, next) => {
  try {
    const refType = String(req.query.ref_type || '');
    const refId = String(req.query.ref_id || '');
    const allowed = new Set(['penerimaan', 'spj', 'loading', 'pengiriman']);
    if (!allowed.has(refType) || !refId) {
      return res.status(400).json({ error: 'VALIDATION', message: 'ref_type dan ref_id wajib diisi.' });
    }

    const role = req.user?.role;
    const privileged = ['admin', 'super_admin', 'pimpinan'].includes(role);
    if (!privileged) {
      // Batasi akses non-privileged ke entitas miliknya/bidangnya
      if (role === 'supir' && refType === 'pengiriman') {
        const own = await db.query(
          `SELECT 1 FROM pengiriman d JOIN supir s ON s.id=d.supir_id WHERE d.id=$1 AND s.user_id=$2`,
          [refId, req.user.id]
        );
        if (!own.rows[0]) return res.status(403).json({ error: 'FORBIDDEN', message: 'Tidak berhak melihat timeline ini.' });
      } else if (role === 'jetty' && refType === 'loading') {
        // jetty boleh lihat timeline loading
      } else if (role === 'kapten' && refType === 'penerimaan') {
        // kapten boleh lihat penerimaan (sederhana; bisa diperketat)
      } else if (!['jetty','supir','kapten'].includes(role)) {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'Tidak berhak melihat timeline ini.' });
      } else {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'Tidak berhak melihat timeline ini.' });
      }
    }

    const { rows } = await db.query(
      `SELECT a.id, a.waktu, a.tipe, a.aksi, a.target, a.detail, a.user_nama, a.ip, a.sukses,
              a.ref_type, a.ref_id, a.status_from, a.status_to, a.actor_role, a.meta,
              COALESCE(u.nama, a.user_nama) AS pengguna, u.username, COALESCE(a.actor_role, u.role::text) AS role
         FROM audit_log a
         LEFT JOIN users u ON u.id = a.user_id
        WHERE a.ref_type = $1 AND a.ref_id = $2
        ORDER BY a.waktu ASC, a.id ASC
        LIMIT 200`,
      [refType, refId]
    );
    res.json({ data: rows, total: rows.length });
  } catch (e) { next(e); }
});

/** POST /api/audit/cleanup ? hapus log audit lama (manual, konfirmasi, super_admin). */
router.post('/cleanup', requireRole('super_admin'), async (req, res, next) => {
  try {
    const olderThanDays = Math.max(30, Math.min(3650, Number(req.body?.older_than_days ?? 90) || 90));
    const confirm = String(req.body?.confirm || '').trim();
    if (confirm !== 'CLEANUP_AUDIT') {
      return res.status(400).json({ error: 'VALIDATION', message: 'Ketik CLEANUP_AUDIT untuk konfirmasi pembersihan log audit.' });
    }
    const cutoff = new Date(Date.now() - olderThanDays * 86400000).toISOString();
    const countRes = await db.query(`SELECT COUNT(*)::int AS total FROM audit_log WHERE waktu < $1::timestamptz`, [cutoff]);
    const total = countRes.rows[0]?.total || 0;
    if (total === 0) return res.json({ ok: true, deleted_count: 0, cutoff, message: 'Tidak ada log audit yang lebih lama dari batas retensi.' });

    const del = await db.query(`DELETE FROM audit_log WHERE waktu < $1::timestamptz`, [cutoff]);
    const deleted = del.rowCount || 0;
    await logAudit({
      tipe: 'sistem', aksi: 'hapus', target: 'Cleanup log audit lama',
      detail: { older_than_days: olderThanDays, cutoff, deleted_count: deleted },
      req,
    });
    res.json({ ok: true, deleted_count: deleted, cutoff, older_than_days: olderThanDays, message: `${deleted} log audit lebih lama dari ${olderThanDays} hari dihapus.` });
  } catch (e) { next(e); }
});

/** POST /api/audit/laporan — catat aksi cetak/unduh laporan. */
router.post('/laporan', requireRole('admin', 'pimpinan'), async (req, res, next) => {
  try {
    const { nama, filter } = req.body || {};
    await logAudit({
      tipe: 'laporan',
      aksi: 'cetak',
      target: nama || 'Laporan',
      detail: filter ? { filter } : null,
      req,
    });
    res.json({ message: 'Aktivitas laporan dicatat.' });
  } catch (e) { next(e); }
});

module.exports = router;
