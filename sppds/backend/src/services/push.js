const webpush = require('web-push');
const db = require('../db');

let configured = false;
function ensureConfigured() {
  if (configured) return true;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:admin@sppds.local';
  if (!pub || !priv) return false;
  webpush.setVapidDetails(subject, pub, priv);
  configured = true;
  return true;
}

function getPublicKey() {
  return process.env.VAPID_PUBLIC_KEY || '';
}

async function saveSubscription(userId, subscription, userAgent) {
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (!endpoint || !p256dh || !auth) throw new Error('Subscription tidak valid.');
  await db.query(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, last_seen_at)
     VALUES ($1,$2,$3,$4,$5,NOW())
     ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent, last_seen_at = NOW()`,
    [userId, endpoint, p256dh, auth, userAgent || null]
  );
  return { ok: true };
}

async function removeSubscription(userId, endpoint) {
  await db.query('DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2', [userId, endpoint]);
  return { ok: true };
}

async function sendPushToUsers(userIds, payload) {
  if (!ensureConfigured()) return { sent: 0, skipped: 'not_configured' };
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!ids.length) return { sent: 0 };
  const { rows } = await db.query('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ANY($1::uuid[])', [ids]);
  let sent = 0;
  for (const row of rows) {
    try {
      await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, JSON.stringify(payload));
      sent++;
      await db.query('UPDATE push_subscriptions SET last_seen_at = NOW() WHERE id = $1', [row.id]).catch(() => {});
    } catch (err) {
      const status = err?.statusCode;
      if (status === 404 || status === 410) {
        await db.query('DELETE FROM push_subscriptions WHERE id = $1', [row.id]).catch(() => {});
      }
    }
  }
  return { sent };
}

async function listSubscriptions(userId) {
  const { rows } = await db.query(
    `SELECT id, endpoint, user_agent, created_at, last_seen_at FROM push_subscriptions WHERE user_id = $1 ORDER BY last_seen_at DESC NULLS LAST, created_at DESC`,
    [userId]
  );
  return rows;
}

async function removeSubscriptionById(userId, id) {
  await db.query('DELETE FROM push_subscriptions WHERE user_id = $1 AND id = $2', [userId, id]);
  return { ok: true };
}

module.exports = { getPublicKey, saveSubscription, removeSubscription, sendPushToUsers, listSubscriptions, removeSubscriptionById };
