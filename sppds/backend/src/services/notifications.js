const db = require('../db');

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

  let created = 0;
  for (const uid of targets) created += await insertOne(uid);
  return { created };
}

async function notifyRoles(executor, roles, opts = {}) {
  let created = 0;
  for (const role of roles || []) {
    const r = await createNotification(executor, { ...opts, role });
    created += r.created;
  }
  return { created };
}

module.exports = { createNotification, notifyRoles, dayBucket };