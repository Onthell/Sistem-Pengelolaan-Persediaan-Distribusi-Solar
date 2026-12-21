const { MulterError } = require('multer');

/** Central error handler — consistent { error, message, details? } shape */
function notFound(req, res) {
  res.status(404).json({ error: 'NOT_FOUND', message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`, requestId: req.requestId || undefined });
}

function errorHandler(err, req, res, next) {
  // eslint-disable-next-line no-console
  console.error('[ERROR]', { requestId: req.requestId, method: req.method, path: req.originalUrl, message: err?.message, code: err?.code, stack: err?.stack });
  if (res.headersSent) return next(err);

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'BAD_JSON', message: 'Format JSON tidak valid.' });
  }
  if (err.code === '22P02') {
    return res.status(400).json({ error: 'INVALID_ID', message: 'Format ID atau parameter tidak valid.', requestId: req.requestId || undefined });
  }
  if (err.code === '23514') {
    return res.status(400).json({ error: 'VALIDATION', message: 'Data melanggar batasan nilai sistem.', requestId: req.requestId || undefined });
  }
  if (err.code === '23505') {
    return res.status(409).json({ error: 'DUPLICATE', message: 'Data sudah ada / melanggar keunikan.' });
  }
  if (err.code === '23503') {
    return res.status(409).json({ error: 'FK_VIOLATION', message: 'Data masih dipakai oleh data lain.' });
  }
  if (err instanceof MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran file melebihi batas (maks 5MB).' : err.message;
    return res.status(400).json({ error: 'UPLOAD_ERROR', message: msg });
  }
  const status = err.status || err.statusCode || 500;
  return res.status(status).json({
    error: err.error || 'INTERNAL_ERROR',
    message: err.message || 'Terjadi kesalahan pada server.',
    details: err.details || undefined,
    requestId: req.requestId || undefined,
  });
}

module.exports = { notFound, errorHandler };