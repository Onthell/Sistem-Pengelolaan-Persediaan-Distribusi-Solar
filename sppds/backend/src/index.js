require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const crypto = require('crypto');
const db = require('./db');

const authRoutes = require('./routes/auth');
const masterRoutes = require('./routes/master');
const penerimaanRoutes = require('./routes/penerimaan');
const persediaanRoutes = require('./routes/persediaan');
const permintaanRoutes = require('./routes/permintaan');
const spjRoutes = require('./routes/spj');
const loadingRoutes = require('./routes/loading');
const pengirimanRoutes = require('./routes/pengiriman');
const viewerRoutes = require('./routes/viewer');
const dashboardRoutes = require('./routes/dashboard');
const notificationRoutes = require('./routes/notifications');
const uploadRoutes = require('./routes/upload');
const settingsRoutes = require('./routes/settings');
const accessRoutes = require('./routes/access');
const auditRoutes = require('./routes/audit');
const backupRoutes = require('./routes/backup');
const tugasPengambilanRoutes = require('./routes/tugasPengambilan');
const accountRequestsRoutes = require('./routes/accountRequests');
const kernetRoutes = require('./routes/kernet');
const { startAlertScheduler } = require('./jobs/alertScheduler');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

// Pastikan folder uploads ada
const uploadDir = path.resolve(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

// Frontend produksi (hasil `vite build`) — dijalankan dari repo tetangga web/dist
const distDir = path.resolve(__dirname, '../../web/dist');
const hasDist = fs.existsSync(path.join(distDir, 'index.html'));

// helmet 8 memakai CSP ketat. Tiga penyesuaian penting:
//  1. `upgradeInsecureRequests: null` — DIHAPUS, bukan hanya di-override. Aplikasi
//     diakses lewat http:// murni (IP LAN); directive itu akan memaksa browser
//     upgrade semua subresource ke https lalu gagal (tidak ada TLS) → JS/CSS
//     tak termuat. Catatan: mengisi key ini dengan nilai lain TIDAK cukup —
//     helmet 8 menggabungkan directive, jadi harus di-set null untuk menghapusnya.
//  2. `hsts: false` — HSTS hanya berlaku untuk HTTPS; mengirimkannya di HTTP polos
//     membingungkan dan tak ada gunanya.
//  3. Izinkan Google Fonts (index.html) dan tile OpenStreetMap (halaman Peta).
app.use(helmet({
  hsts: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org'],
      connectSrc: ["'self'"],
      workerSrc: ["'self'", 'blob:'],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: null,   // wajib null agar benar-benar dihapus
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use((req, res, next) => {
  const rid = String(req.headers['x-request-id'] || '').trim() || crypto.randomUUID();
  req.requestId = rid;
  res.setHeader('x-request-id', rid);
  next();
});
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Static uploads
app.use('/uploads', express.static(uploadDir));

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
app.get('/api/ready', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ready', time: new Date().toISOString() });
  } catch (e) {
    res.status(503).json({ status: 'not_ready', time: new Date().toISOString(), message: 'Database tidak siap.' });
  }
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/master', masterRoutes);
app.use('/api/penerimaan', penerimaanRoutes);
app.use('/api/persediaan', persediaanRoutes);
app.use('/api/permintaan', permintaanRoutes);
app.use('/api/spj', spjRoutes);
app.use('/api/loading', loadingRoutes);
app.use('/api/pengiriman', pengirimanRoutes);
app.use('/api', viewerRoutes);      // monitoring/*, laporan/*, peta/*
app.use('/api/notifications', notificationRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/access', accessRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/tugas-pengambilan', tugasPengambilanRoutes);
app.use('/api/account-requests', accountRequestsRoutes);
app.use('/api/kernet', kernetRoutes);

// Sajikan frontend produksi. Middleware biasa (bukan `app.get('*')`) karena
// Express 5 tidak lagi mendukung sintaks wildcard polos itu.
if (hasDist) {
  app.use(express.static(distDir, {
    index: false,                       // '/' ditangani fallback di bawah
    setHeaders: (res, filePath) => {
      // Aset hasil build sudah di-hash nama filenya → aman di-cache lama.
      if (/[\\/](assets|vendor)[\\/]/.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.setHeader('Cache-Control', 'no-cache'); // index.html & favicon selalu segar
      }
    },
  }));

  // Fallback SPA: semua GET non-/api & non-/uploads → index.html (React Router
  // menangani rute di sisi klien). Path /api yang tidak dikenal tetap 404 JSON.
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// 404 & error
app.use(notFound);
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 3000;
// Host default '::' = dual-stack: menerima IPv4 DAN IPv6 sekaligus.
// Penting karena browser di Windows sering mencoba `localhost` → IPv6 (::1)
// lebih dulu. Bila hanya terikat ke 0.0.0.0 (IPv4), Chrome gagal menyambung
// dan menampilkan "This site can't be reached" walau server hidup.
// `::` tetap membuka ke LAN seperti 0.0.0.0, jadi akses dari HP tidak terpengaruh.
const HOST = process.env.HOST || '::';
app.listen(PORT, HOST, () => {
  // eslint-disable-next-line no-console
  console.log(`SPPDS API berjalan di http://localhost:${PORT} (host ${HOST})`);
  console.log(hasDist
    ? `Frontend produksi aktif: ${distDir}`
    : 'Frontend produksi TIDAK ditemukan — jalankan `npm run build` di folder web.');
  startAlertScheduler();
});