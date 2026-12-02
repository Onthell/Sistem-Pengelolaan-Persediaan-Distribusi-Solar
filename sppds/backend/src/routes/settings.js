const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { getSettings } = require('../helpers');
const { logAudit } = require('../audit');

const router = Router();
router.use(requireAuth);

const ALLOWED_KEYS = [
  'nama_perusahaan', 'alamat_perusahaan', 'telepon_perusahaan', 'npwp_perusahaan',
  'panjang_password_min', 'prefix_spj', 'prefix_req', 'prefix_pn',
  'notif_stok_min', 'notif_permintaan', 'notif_jadwal',
  'notif_spj_terlambat', 'notif_loading_terlambat', 'notif_pengiriman_terlambat', 'notif_tugas_menunggu',
  'alert_spj_late_hours', 'alert_loading_wait_hours', 'alert_pengiriman_depart_hours', 'alert_task_pending_hours',
  'selisih_toleransi_liter', 'selisih_toleransi_persen', 'selisih_wajib_alasan', 'selisih_wajib_bukti',
];

/** GET /api/settings — semua konfigurasi sistem (kop perusahaan, kebijakan password, prefix nomor). */
router.get('/', async (req, res, next) => {
  try {
    res.json(await getSettings());
  } catch (e) { next(e); }
});

/** PUT /api/settings — super_admin mengubah beberapa key sekaligus (upsert). */
router.put('/', requireRole('super_admin'), async (req, res, next) => {
  try {
    const body = req.body || {};
    const entries = Object.keys(body)
      .filter((k) => ALLOWED_KEYS.includes(k) && typeof body[k] === 'string')
      .map((k) => [k, body[k].trim()]);
    for (const [k, v] of entries) {
      await db.query(
        `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [k, v]
      );
    }
    if (entries.length) {
      await logAudit({
        tipe: 'sistem',
        aksi: 'ubah',
        target: 'Pengaturan sistem',
        detail: { sesudah: Object.fromEntries(entries) },
        req,
      });
    }
    res.json(await getSettings());
  } catch (e) { next(e); }
});

module.exports = router;