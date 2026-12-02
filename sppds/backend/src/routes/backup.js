const { Router } = require('express');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { logAudit } = require('../audit');

const router = Router();
router.use(requireAuth);

const BACKUP_DIR = path.resolve(__dirname, '../../backups');
if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function listBackups() {
  return fs.readdirSync(BACKUP_DIR)
    .filter((f) => /^spds-backup-.*\.(sql|json)$/.test(f))
    .map((f) => {
      const st = fs.statSync(path.join(BACKUP_DIR, f));
      return { file: f, ukuran: st.size, waktu: st.mtime.toISOString() };
    })
    .sort((a, b) => b.waktu.localeCompare(a.waktu));
}

/** Backup via pg_dump; fallback ke ekspor JSON bila pg_dump tidak tersedia/gagal. */
function runPgDump(file) {
  return new Promise((resolve, reject) => {
    execFile('pg_dump', [
      '-h', process.env.DB_HOST || 'localhost',
      '-p', String(process.env.DB_PORT || 5432),
      '-U', process.env.DB_USER || 'postgres',
      '-d', process.env.DB_NAME || 'spds',
      '-f', file,
    ], {
      env: { ...process.env, PGPASSWORD: process.env.DB_PASSWORD || '' },
      timeout: 120000,
    }, (err, stdout, stderr) => (err ? reject(new Error(stderr || err.message)) : resolve(true)));
  });
}

async function runJsonDump(file) {
  const { rows: tables } = await db.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name`
  );
  const dump = { generated_at: new Date().toISOString(), database: process.env.DB_NAME || 'spds', tables: {} };
  for (const t of tables) {
    const { rows } = await db.query(`SELECT * FROM "${t.table_name}"`);
    dump.tables[t.table_name] = rows;
  }
  fs.writeFileSync(file, JSON.stringify(dump, null, 2), 'utf8');
}

/** GET /api/backup — daftar file backup. */
router.get('/', requireRole('super_admin'), async (req, res, next) => {
  try {
    res.json({ data: listBackups(), folder: BACKUP_DIR });
  } catch (e) { next(e); }
});

/** POST /api/backup — buat backup sekarang. */
router.post('/', requireRole('super_admin'), async (req, res, next) => {
  try {
    const base = `spds-backup-${stamp()}`;
    let file = path.join(BACKUP_DIR, `${base}.sql`);
    let tipe = 'sql';
    try {
      await runPgDump(file);
    } catch (e) {
      // fallback JSON (mis. pg_dump tidak ada di PATH server)
      file = path.join(BACKUP_DIR, `${base}.json`);
      tipe = 'json';
      await runJsonDump(file);
    }
    const st = fs.statSync(file);
    const nama = path.basename(file);
    await logAudit({ tipe: 'master', aksi: 'tambah', target: `Backup data — ${nama}`, detail: { ukuran: st.size, tipe }, req });
    res.status(201).json({ file: nama, ukuran: st.size, tipe, waktu: st.mtime.toISOString(), message: 'Backup berhasil dibuat.' });
  } catch (e) { next(e); }
});

/** GET /api/backup/download/:file — unduh file backup. */
router.get('/download/:file', requireRole('super_admin'), async (req, res, next) => {
  try {
    const safe = path.basename(req.params.file);
    const full = path.join(BACKUP_DIR, safe);
    if (!full.startsWith(BACKUP_DIR) || !fs.existsSync(full)) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'File backup tidak ditemukan.' });
    }
    res.download(full, safe);
  } catch (e) { next(e); }
});

module.exports = router;
