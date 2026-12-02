// Hapus akun uji sementara `tmp_admin_uji`, lalu tampilkan sisa akun.
// Jalankan dari folder backend: node scripts/hapus-akun-uji.js
require('dotenv').config();
const db = require('../src/db');

(async () => {
  const d = await db.query('DELETE FROM users WHERE username = $1 RETURNING username', ['tmp_admin_uji']);
  console.log('dihapus:', d.rowCount);
  const r = await db.query('SELECT username, role, is_active FROM users ORDER BY role, username');
  console.table(r.rows);
  await db.end();
})().catch(async (e) => { console.error('GAGAL:', e.message); try { await db.end(); } catch (_) {} process.exit(1); });
