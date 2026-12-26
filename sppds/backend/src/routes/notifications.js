const { Router } = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const { getPublicKey, saveSubscription, removeSubscription, listSubscriptions, removeSubscriptionById } = require('../services/push');
const router = Router();
router.use(requireAuth);

/** GET /api/notifications — milik user login, unread dulu */
router.get('/', async (req, res, next) => {
  try {
    const { type, severity, unread } = req.query || {};
    const conds = ['user_id = $1'];
    const params = [req.user.id];
    if (type) { params.push(String(type)); conds.push(`type = $${params.length}`); }
    if (severity) { params.push(String(severity)); conds.push(`severity = $${params.length}`); }
    if (unread === '1' || unread === 'true') conds.push('is_read = FALSE');
    const where = conds.join(' AND ');
    const { rows } = await db.query(
      `SELECT * FROM notifications WHERE ${where}
       ORDER BY is_read ASC, created_at DESC LIMIT 50`, params);
    const unreadCount = rows.filter((r) => !r.is_read).length;
    const { rows: unreadPermintaan } = await db.query(
      `SELECT COUNT(*)::int AS c FROM notifications
        WHERE user_id = $1 AND is_read = FALSE
          AND (type = 'permintaan' OR link = '/admin/permintaan')`,
      [req.user.id]
    );
    res.json({ data: rows, total: rows.length, unread: unreadCount, unread_permintaan: unreadPermintaan[0]?.c || 0 });
  } catch (e) { next(e); }
});

/** PUT /api/notifications/:id/read */
router.put('/:id/read', async (req, res, next) => {
  try {
    const { rowCount } = await db.query(
      `UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2`, [req.params.id, req.user.id]);
    if (!rowCount) return res.status(404).json({ error: 'NOT_FOUND', message: 'Notifikasi tidak ditemukan.' });
    res.json({ message: 'Ditandai dibaca.' });
  } catch (e) { next(e); }
});

/** PUT /api/notifications/read-all */
router.put('/read-all', async (req, res, next) => {
  try {
    await db.query(`UPDATE notifications SET is_read = TRUE WHERE user_id = $1`, [req.user.id]);
    res.json({ message: 'Semua notifikasi ditandai dibaca.' });
  } catch (e) { next(e); }
});

/** DELETE /api/notifications/:id */
router.delete('/:id', async (req, res, next) => {
  try {
    const { rowCount } = await db.query(`DELETE FROM notifications WHERE id = $1 AND user_id = $2`, [req.params.id, req.user.id]);
    if (!rowCount) return res.status(404).json({ error: 'NOT_FOUND', message: 'Notifikasi tidak ditemukan.' });
    res.json({ message: 'Notifikasi dihapus.' });
  } catch (e) { next(e); }
});


/** GET /api/notifications/push/public-key */
router.get('/push/public-key', async (req, res) => {
  res.json({ publicKey: getPublicKey() });
});

/** POST /api/notifications/push/subscribe */
router.post('/push/subscribe', async (req, res, next) => {
  try {
    const subscription = req.body?.subscription || req.body;
    await saveSubscription(req.user.id, subscription, req.headers['user-agent']);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/** POST /api/notifications/push/unsubscribe */
router.post('/push/unsubscribe', async (req, res, next) => {
  try {
    const endpoint = req.body?.endpoint || req.body?.subscription?.endpoint;
    if (!endpoint) return res.status(400).json({ error: 'VALIDATION', message: 'Endpoint wajib diisi.' });
    await removeSubscription(req.user.id, endpoint);
    res.json({ ok: true });
  } catch (e) { next(e); }
});


/** GET /api/notifications/push/subscriptions */
router.get('/push/subscriptions', async (req, res, next) => {
  try { res.json({ data: await listSubscriptions(req.user.id) }); } catch (e) { next(e); }
});

/** DELETE /api/notifications/push/subscriptions/:id */
router.delete('/push/subscriptions/:id', async (req, res, next) => {
  try { await removeSubscriptionById(req.user.id, req.params.id); res.json({ ok: true }); } catch (e) { next(e); }
});

module.exports = router;