const { Router } = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { getSettings } = require('../helpers');
const { logAudit } = require('../audit');
const { sendMail, isMailConfigured } = require('../services/mailer');
const { sendPushToUsers } = require('../services/push');
const fs = require('fs');
const path = require('path');
const os = require('os');

const router = Router();
router.use(requireAuth);

const ALLOWED_KEYS = [
  'nama_perusahaan', 'alamat_perusahaan', 'telepon_perusahaan', 'npwp_perusahaan',
  'panjang_password_min', 'session_idle_timeout_minutes', 'max_active_sessions_per_user', 'prefix_spj', 'prefix_req', 'prefix_pn',
  'notif_stok_min', 'notif_permintaan', 'notif_jadwal',
  'notif_spj_terlambat', 'notif_loading_terlambat', 'notif_pengiriman_terlambat', 'notif_tugas_menunggu',
  'alert_spj_late_hours', 'alert_loading_wait_hours', 'alert_pengiriman_depart_hours', 'alert_task_pending_hours',
  'selisih_toleransi_liter', 'selisih_toleransi_persen', 'selisih_wajib_alasan', 'selisih_wajib_bukti',
  'jadwal_buffer_supir_kernet_jam',
  'ttd_dibuat_oleh','ttd_dibuat_jabatan','ttd_diketahui_oleh','ttd_diketahui_jabatan',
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

/** GET /api/settings/health ? diagnostik sistem aman (tanpa secret), super_admin. */
router.get('/health', requireRole('super_admin'), async (req, res, next) => {
  try {
    const checks = {};
    // DB
    try { await db.query('SELECT 1'); checks.db = { ok: true }; }
    catch (e) { checks.db = { ok: false, error: e.message }; }

    // SMTP / Push / App URL (status only, no secrets)
    const smtpConfigured = !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_FROM);
    const vapidConfigured = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
    const appUrl = process.env.APP_URL || '';
    checks.smtp = { ok: smtpConfigured, configured: smtpConfigured, host: process.env.SMTP_HOST || null, from: process.env.SMTP_FROM || null };
    checks.push = { ok: vapidConfigured, vapid_configured: vapidConfigured };
    checks.app_url = { ok: !!appUrl, value: appUrl || null };

    // Push subscriptions count
    try {
      const r = await db.query('SELECT COUNT(*)::int AS total, COUNT(DISTINCT user_id)::int AS users FROM push_subscriptions');
      checks.push_subscriptions = { ok: true, ...r.rows[0] };
    } catch (e) { checks.push_subscriptions = { ok: false, error: e.message }; }

    // Sessions
    try {
      const r = await db.query("SELECT COUNT(*) FILTER (WHERE revoked_at IS NULL)::int AS active, COUNT(*)::int AS total FROM user_sessions");
      checks.sessions = { ok: true, ...r.rows[0] };
    } catch (e) { checks.sessions = { ok: false, error: e.message }; }

    // Backup dir
    const backupDir = path.resolve(__dirname, '../../backups');
    let backupFiles = [];
    try { backupFiles = fs.readdirSync(backupDir).filter((f) => /\.sql$/i.test(f)); } catch (_) {}
    checks.backup = { ok: fs.existsSync(backupDir), dir: backupDir, sql_files: backupFiles.length, latest: backupFiles.sort().slice(-1)[0] || null };

    // Auth/session policy flags (safe)
    checks.auth_policy = {
      allow_legacy_jwt_without_jti: process.env.ALLOW_LEGACY_JWT_WITHOUT_JTI === 'true',
      node_env: process.env.NODE_ENV || null,
    };

    const settings = await getSettings().catch(() => ({}));
    res.json({
      ok: !!checks.db.ok,
      server_time: new Date().toISOString(),
      node_version: process.version,
      platform: process.platform,
      uptime_seconds: Math.round(process.uptime()),
      hostname: os.hostname(),
      settings_summary: {
        session_idle_timeout_minutes: settings.session_idle_timeout_minutes || null,
        max_active_sessions_per_user: settings.max_active_sessions_per_user || null,
        panjang_password_min: settings.panjang_password_min || null,
      },
      checks,
    });
  } catch (e) { next(e); }
});

/** POST /api/settings/test-smtp ? kirim email uji ke email akun sendiri (super_admin). */
router.post('/test-smtp', requireRole('super_admin'), async (req, res, next) => {
  try {
    if (!isMailConfigured()) return res.status(400).json({ error: 'CONFIG', message: 'Konfigurasi SMTP belum lengkap.' });
    const { rows } = await db.query('SELECT email, nama, username FROM users WHERE id = $1', [req.user.id]);
    const me = rows[0];
    const to = (me?.email || '').trim();
    if (!to) return res.status(400).json({ error: 'VALIDATION', message: 'Akun Anda belum memiliki email. Isi email di Profil dulu.' });
    const result = await sendMail({
      to,
      subject: 'Tes Email SPPDS',
      text: `Halo ${me?.nama || me?.username || 'Admin'},\n\nIni adalah email uji dari sistem SPPDS. Jika Anda menerima email ini, konfigurasi SMTP sudah berfungsi.\n\nWaktu server: ${new Date().toISOString()}`,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937"><h2>Tes Email SPPDS</h2><p>Halo <strong>${String(me?.nama || me?.username || 'Admin').replace(/[&<>"']/g,'')}</strong>,</p><p>Ini adalah email uji dari sistem SPPDS. Jika Anda menerima email ini, konfigurasi SMTP sudah berfungsi.</p><p style="color:#6b7280;font-size:12px">Waktu server: ${new Date().toISOString()}</p></div>`,
    });
    if (!result.sent) return res.status(500).json({ error: 'SMTP', message: result.error || 'Gagal mengirim email uji.' });
    await logAudit({ tipe: 'sistem', aksi: 'ubah', target: 'Tes SMTP', detail: { to, messageId: result.messageId || null }, req });
    res.json({ ok: true, message: `Email uji dikirim ke ${to}.` });
  } catch (e) { next(e); }
});

/** POST /api/settings/test-push ? kirim push uji ke perangkat akun sendiri (super_admin). */
router.post('/test-push', requireRole('super_admin'), async (req, res, next) => {
  try {
    const r = await sendPushToUsers([req.user.id], {
      title: 'Tes Push SPPDS',
      body: 'Ini notifikasi uji. Jika muncul, Web Push sudah berfungsi.',
      url: '/superadmin/pengaturan',
      tag: 'test-push',
    });
    await logAudit({ tipe: 'sistem', aksi: 'ubah', target: 'Tes Push', detail: r, req });
    res.json({ ok: true, message: `Push uji diproses (terkirim: ${r.sent || 0}, gagal: ${r.failed || 0}).`, ...r });
  } catch (e) { next(e); }
});

module.exports = router;