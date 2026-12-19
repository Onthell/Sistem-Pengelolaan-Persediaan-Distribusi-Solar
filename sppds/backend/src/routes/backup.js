const { Router } = require('express');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

let restoreInProgress = false;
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
function resolvePgBin(name) {
  const candidates = [
    path.join('C:/laragon/bin/postgreSQL/pgsql/bin', name + '.exe'),
    path.join('C:/Program Files/PostgreSQL/15/bin', name + '.exe'),
    path.join('C:/Program Files/PostgreSQL/16/bin', name + '.exe'),
    name,
  ];
  for (const c of candidates) {
    try {
      if (c === name) return c;
      if (fs.existsSync(c)) return c;
    } catch (_) {}
  }
  return name;
}

function runPgDump(file) {
  return new Promise((resolve, reject) => {
    execFile(resolvePgBin('pg_dump'), [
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
/** POST /api/backup/cleanup ? hapus backup lama (manual, konfirmasi). */
router.post('/cleanup', requireRole('super_admin'), async (req, res, next) => {
  try {
    const keepLatest = Math.max(1, Math.min(500, Number(req.body?.keep_latest ?? 10) || 10));
    const olderThanDays = Math.max(0, Math.min(3650, Number(req.body?.older_than_days ?? 0) || 0));
    const confirm = String(req.body?.confirm || '').trim();
    if (confirm !== 'CLEANUP') {
      return res.status(400).json({ error: 'VALIDATION', message: 'Ketik CLEANUP untuk konfirmasi pembersihan backup.' });
    }
    const files = listBackups(); // newest first
    const now = Date.now();
    const toDelete = files.filter((f, idx) => {
      const ageDays = (now - new Date(f.waktu).getTime()) / 86400000;
      const tooOld = olderThanDays > 0 ? ageDays > olderThanDays : false;
      const beyondKeep = idx >= keepLatest;
      if (olderThanDays > 0) return tooOld && beyondKeep;
      return beyondKeep;
    });
    const deleted = [];
    for (const f of toDelete) {
      const safe = path.basename(f.file);
      if (!/^spds-backup-.*\.(sql|json)$/.test(safe)) continue;
      const full = path.join(BACKUP_DIR, safe);
      if (!full.startsWith(BACKUP_DIR) || !fs.existsSync(full)) continue;
      fs.unlinkSync(full);
      deleted.push(safe);
    }
    await logAudit({
      tipe: 'sistem', aksi: 'hapus', target: 'Cleanup backup lama',
      detail: { keep_latest: keepLatest, older_than_days: olderThanDays, deleted_count: deleted.length, deleted_files: deleted.slice(0, 50) },
      req,
    });
    res.json({ ok: true, deleted_count: deleted.length, deleted, kept: Math.max(0, files.length - deleted.length), message: deleted.length ? `${deleted.length} file backup lama dihapus.` : 'Tidak ada file backup yang memenuhi kriteria cleanup.' });
  } catch (e) { next(e); }
});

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


function runPsqlRestore(file) {
  return new Promise((resolve, reject) => {
    execFile(resolvePgBin('psql'), [
      '-h', process.env.DB_HOST || 'localhost',
      '-p', String(process.env.DB_PORT || 5432),
      '-U', process.env.DB_USER || 'postgres',
      '-d', process.env.DB_NAME || 'spds',
      '-v', 'ON_ERROR_STOP=1',
      '-f', file,
    ], {
      env: { ...process.env, PGPASSWORD: process.env.DB_PASSWORD || '' },
      timeout: 300000,
    }, (err, stdout, stderr) => (err ? reject(new Error(stderr || err.message)) : resolve(true)));
  });
}

/** POST /api/backup/restore ? restore dari file backup SQL di folder backups (super_admin). */
router.post('/restore', requireRole('super_admin'), async (req, res, next) => {
  if (restoreInProgress) {
    return res.status(409).json({ error: 'RESTORE_IN_PROGRESS', message: 'Restore sedang berjalan. Tunggu sampai selesai.' });
  }
  try {
    const { file, confirm } = req.body || {};
    if (confirm !== 'RESTORE') {
      return res.status(400).json({ error: 'VALIDATION', message: 'Konfirmasi tidak valid. Ketik RESTORE untuk melanjutkan.' });
    }
    const safe = path.basename(String(file || ''));
    if (!safe || !/^spds-backup-.*\.sql$/.test(safe)) {
      return res.status(400).json({ error: 'VALIDATION', message: 'Pilih file backup .sql yang valid.' });
    }
    const full = path.join(BACKUP_DIR, safe);
    if (!full.startsWith(BACKUP_DIR) || !fs.existsSync(full)) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'File backup tidak ditemukan.' });
    }

    restoreInProgress = true;
    // Backup otomatis sebelum restore (best effort, tapi wajib dicoba)
    let preRestoreFile = null;
    try {
      const preName = path.join(BACKUP_DIR, `spds-pre-restore-${stamp()}.sql`);
      await runPgDump(preName);
      preRestoreFile = path.basename(preName);
    } catch (preErr) {
      restoreInProgress = false;
      return res.status(500).json({
        error: 'PRE_RESTORE_BACKUP_FAILED',
        message: 'Gagal membuat backup otomatis sebelum restore. Restore dibatalkan. ' + (preErr.message || ''),
      });
    }

    try {
      await runPsqlRestore(full);
    } finally {
      restoreInProgress = false;
    }

    await logAudit({
      tipe: 'master', aksi: 'restore', target: `Restore backup ? ${safe}`,
      detail: { file: safe, pre_restore_backup: preRestoreFile },
      req,
    });

    res.json({
      message: 'Restore berhasil dijalankan.',
      file: safe,
      pre_restore_backup: preRestoreFile,
      warning: 'Setelah restore, semua user disarankan login ulang.',
    });
  } catch (e) {
    restoreInProgress = false;
    await logAudit({
      tipe: 'master', aksi: 'restore', target: `Restore backup gagal`,
      detail: { file: req.body?.file, error: e.message },
      req,
    }).catch(() => {});
    next(e);
  }
});

module.exports = router;
