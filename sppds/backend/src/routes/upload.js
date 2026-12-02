const { Router } = require('express');
const path = require('path');
const multer = require('multer');
const { requireAuth } = require('../middleware/auth');

const router = Router();

const uploadDir = path.resolve(__dirname, '../../uploads');
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' };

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

/** POST /api/upload — multipart field "file" → { url } */
router.post('/', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'VALIDATION', message: 'File wajib dilampirkan di field "file".' });
  res.status(201).json({ url: `/uploads/${req.file.filename}`, filename: req.file.filename, size: req.file.size });
});

/** error handler untuk multer pada router ini */
router.use((err, req, res, next) => {
  if (err) return res.status(400).json({ error: 'UPLOAD_ERROR', message: err.message });
  next();
});

module.exports = router;