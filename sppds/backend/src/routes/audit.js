const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { logAudit } = require('../audit');

const router = Router();
router.use(requireAuth);

/** GET /api/audit — daftar log aktivitas (read-only). Filter: tipe, tanggal, pencarian.
 *  Hanya super_admin dan pimpinan. Admin operasional TIDAK boleh membaca log. */
router.get('/', requireRole('super_admin', 'pimpinan'), async (req, res, next) => {
  try {
    const { tipe, tanggal_awal, tanggal_akhir, search } = req.query;
    const params = [];
    const conds = [];
    if (tipe) { params.push(tipe); conds.push(`a.tipe = $${params.length}`); }
    if (tanggal_awal) { params.push(tanggal_awal); conds.push(`a.waktu::date >= $${params.length}`); }
    if (tanggal_akhir) { params.push(tanggal_akhir); conds.push(`a.waktu::date <= $${params.length}`); }
    if (search) {
      params.push(`%${search}%`);
      const i = params.length;
      conds.push(`(a.target ILIKE $${i} OR a.user_nama ILIKE $${i} OR u.nama ILIKE $${i} OR a.detail::text ILIKE $${i})`);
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
