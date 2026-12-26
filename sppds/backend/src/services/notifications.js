const db = require('../db');
const { sendPushToUsers } = require('./push');

function dayBucket(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function normSeverity(severity) {
  return ['info', 'warning', 'critical'].includes(severity) ? severity : 'info';
}

async function createNotification(executor, opts = {}) {
  const exec = executor || db;
  const {
    userId,
    userIds,
    role,
    judul,
    pesan = '',
    link = null,
    type = null,
    severity = 'info',
    refType = null,
    refId = null,
    dedupeKey = null,
    meta = null,
  } = opts;
  if (!judul) return { created: 0 };

  const sev = normSeverity(severity);
  const metaJson = meta ? JSON.stringify(meta) : null;

  const insertOne = async (uid) => {
    if (dedupeKey) {
      const sql = `INSERT INTO notifications (user_id, judul, pesan, link, type, severity, ref_type, ref_id, dedupe_key, meta)
                   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)
                   ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`;
      const r = await exec.query(sql, [uid, judul, pesan, link, type, sev, refType, refId, dedupeKey, metaJson]);
      return r.rowCount || 0;
    }
    await exec.query(
      `INSERT INTO notifications (user_id, judul, pesan, link, type, severity, ref_type, ref_id, dedupe_key, meta)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)`,
      [uid, judul, pesan, link, type, sev, refType, refId, null, metaJson]
    );
    return 1;
  };

  let targets = Array.isArray(userIds) ? userIds.filter(Boolean) : [];
  if (userId) targets.push(userId);
  targets = [...new Set(targets)];

  if (role) {
    const { rows } = await exec.query('SELECT id FROM users WHERE role = $1 AND is_active', [role]);
    for (const r of rows) targets.push(r.id);
    targets = [...new Set(targets)];
  }

  // Per-user notification preference (default enabled when no row).
  if (type && targets.length) {
    const prefKey = String(type);
    try {
      const { rows } = await exec.query(
        'SELECT user_id, enabled FROM user_notification_prefs WHERE notif_key = $1 AND user_id = ANY($2::uuid[])',
        [prefKey, targets]
      );
      const disabled = new Set(rows.filter((r) => r.enabled === false).map((r) => String(r.user_id)));
      targets = targets.filter((uid) => !disabled.has(String(uid)));
    } catch (_) {
      // fail-open: keep notifications working if prefs table/query unavailable
    }
  }

  let created = 0;
  const createdUserIds = [];
  for (const uid of targets) {
    const c = await insertOne(uid);
    created += c;
    if (c > 0) createdUserIds.push(uid);
  }
  if (createdUserIds.length) {
    sendPushToUsers(createdUserIds, { title: judul, body: pesan || '', link: link || '/', type: type || null, severity: sev }).catch(() => {});
  }
  return { created };
}

async function notifyRoles(executor, roles, opts = {}) {
  let created = 0;
  for (const role of roles || []) {
    const link = opts.linkByRole?.[role] ?? opts.link ?? null;
    const r = await createNotification(executor, { ...opts, role, link });
    created += r.created;
  }
  return { created };
}

const ALERT_TYPES = ['spj_terlambat', 'loading_terlambat', 'pengiriman_terlambat', 'tugas_menunggu'];

/** Hapus notifikasi peringatan yang merujuk SPJ tertentu (beserta loading/pengirimannya).
 *  Dipakai saat SPJ dibatalkan/diubah/diselesaikan agar alert lama tidak menggantung. */
async function cleanupSpjNotifications(executor, spjId) {
  const exec = executor || db;
  await exec.query(
    `DELETE FROM notifications n
      WHERE n.type = ANY($2::text[])
        AND (
          (n.ref_type = 'spj' AND n.ref_id = $1)
          OR (n.ref_type = 'pengiriman' AND n.ref_id IN (SELECT id FROM pengiriman WHERE spj_id = $1))
          OR (n.ref_type = 'loading' AND n.ref_id IN (SELECT id FROM loading WHERE spj_id = $1))
        )`,
    [spjId, ALERT_TYPES]
  );
}

module.exports = { createNotification, notifyRoles, dayBucket, cleanupSpjNotifications, ALERT_TYPES };