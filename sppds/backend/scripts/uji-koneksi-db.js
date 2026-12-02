// Uji koneksi database dengan konfigurasi backend apa adanya.
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'spds',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
});

(async () => {
  console.log('konfigurasi:', {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password_panjang: (process.env.DB_PASSWORD || '').length,
  });
  try {
    const r = await pool.query('select current_database() db, current_user usr, version() v');
    console.log('KONEKSI OK:', r.rows[0].db, '|', r.rows[0].usr);
    console.log('versi:', r.rows[0].v.split(',')[0]);

    const t = await pool.query(
      "select count(*) n from information_schema.tables where table_schema='public'");
    console.log('jumlah tabel di schema public:', t.rows[0].n);

    const u = await pool.query('select username, role, is_active from users order by id limit 10');
    console.log('akun:', u.rows);
  } catch (e) {
    console.log('KONEKSI GAGAL:', e.code || '', e.message);
  } finally {
    await pool.end();
  }
})();
