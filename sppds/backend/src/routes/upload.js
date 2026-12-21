const { Router } = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { requireAuth } = require('../middleware/auth');

const router = Router();

const uploadDir = path.resolve(__dirname, '../../uploads');
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' };

function detectMime(buf) {
  if (!buf || buf.length < 4) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = ALLOWED[file.mimetype] || path.extname(file.originalname) || '.bin';
    const name = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, name);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED[file.mimetype]) return cb(null, true);
    cb(new Error('Tipe file tidak diizinkan. Hanya JPG, PNG, WebP, atau PDF.'));
  },
});

/** POST /api/upload - multipart field "file" => { url } */
router.post('/', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'VALIDATION', message: 'File wajib dilampirkan di field "file".' });
  try {
    const fd = fs.openSync(req.file.path, 'r');
    const buf = Buffer.alloc(16);
    fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    const detected = detectMime(buf);
    if (!detected || !ALLOWED[detected] || detected !== req.file.mimetype) {
      try { fs.unlinkSync(req.file.path); } catch (_) {}
      return res.status(400).json({ error: 'UPLOAD_ERROR', message: 'Isi file tidak sesuai tipe yang diizinkan (JPG, PNG, WebP, PDF).' });
    }
  } catch (_) {
    try { fs.unlinkSync(req.file.path); } catch (__) {}
    return res.status(400).json({ error: 'UPLOAD_ERROR', message: 'File tidak bisa divalidasi.' });
  }
  res.status(201).json({ url: `/uploads/${req.file.filename}`, filename: req.file.filename, size: req.file.size });
});

/** error handler untuk multer pada router ini */
router.use((err, req, res, next) => {
  if (err) return res.status(400).json({ error: 'UPLOAD_ERROR', message: err.message });
  next();
});

module.exports = router;