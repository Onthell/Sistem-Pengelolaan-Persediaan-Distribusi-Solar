#!/usr/bin/env node
/**
 * Membuat akun ber-peran super_admin.
 *
 * Pemakaian (dari folder backend/):
 *   npm run create-super-admin
 *
 * Skrip akan menanyakan username, nama lengkap, dan kata sandi.
 * Kata sandi TIDAK ditampilkan saat diketik dan TIDAK disimpan di mana pun
 * selain sebagai hash bcrypt di database.
 *
 * Untuk otomasi/uji (hindari di pemakaian sehari-hari, karena sandi dapat
 * terekam di riwayat terminal):
 *   set SUPERADMIN_PASSWORD=...  lalu  npm run create-super-admin -- --username superadmin --nama "Super Admin"
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const fs = require('fs');
const bcrypt = require('bcryptjs');
const db = require('../src/db');
const { getSettings } = require('../src/helpers');

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const isTTY = Boolean(process.stdin.isTTY);
let piped = null;
let pipedIndex = 0;

/** Baris berikutnya dari stdin pipa (dibaca sekaligus agar tidak ada data yang hilang). */
function nextPiped() {
  if (!piped) {
    let raw = '';
    try { raw = fs.readFileSync(0, 'utf8'); } catch (_) { raw = ''; }
    piped = raw.split(/\r?\n/);
  }
  return piped[pipedIndex++] ?? '';
}

/** Baca satu baris dari terminal; `hidden` mematikan gema ketikan. */
function readTTY(prompt, hidden) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;

    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let buf = '';
    const onData = (chunk) => {
      for (const c of chunk) {
        if (c === '\r' || c === '\n' || c === '\u0004') {
          stdin.removeListener('data', onData);
          stdin.setRawMode(false);
          stdin.pause();
          stdout.write('\n');
          resolve(buf);
          return;
        }
        if (c === '\u0003') { // Ctrl+C
          stdin.removeListener('data', onData);
          stdin.setRawMode(false);
          stdout.write('\n');
          process.exit(130);
        }
        if (c === '\u007f' || c === '\b') {
          buf = buf.slice(0, -1);
          if (!hidden) stdout.write('\b \b');
          continue;
        }
        buf += c;
        if (!hidden) stdout.write(c);
      }
    };
    stdin.on('data', onData);
  });
}

function ask(prompt) {
  if (!isTTY) {
    process.stdout.write(prompt);
    const a = nextPiped();
    process.stdout.write(`${a}\n`);
    return Promise.resolve(a.trim());
  }
  return readTTY(prompt, false);
}

function askHidden(prompt) {
  if (!isTTY) {
    process.stdout.write(prompt);
    const a = nextPiped();
    process.stdout.write('\n');
    return Promise.resolve(a);
  }
  return readTTY(prompt, true);
}

process.on('exit', () => {
  try { if (process.stdin.isTTY) process.stdin.setRawMode(false); } catch (_) { /* abaikan */ }
});

async function main() {
  console.log('\n=== Pembuatan akun Super Admin SPPDS ===\n');

  const username = ((arg('--username') || (await ask('Username [superadmin]: '))).trim()) || 'superadmin';
  const nama = ((arg('--nama') || (await ask('Nama lengkap [Super Admin]: '))).trim()) || 'Super Admin';

  const min = Number((await getSettings()).panjang_password_min) || 6;

  let password = process.env.SUPERADMIN_PASSWORD || '';
  if (!password) {
    password = await askHidden(`Kata sandi (minimal ${min} karakter): `);
    const ulangi = await askHidden('Ulangi kata sandi: ');
    if (password !== ulangi) {
      console.error('\nGAGAL: kata sandi tidak cocok.');
      await db.end();
      process.exit(1);
    }
  }
  if (password.length < min) {
    console.error(`\nGAGAL: kata sandi minimal ${min} karakter.`);
    await db.end();
    process.exit(1);
  }

  const cek = await db.query('SELECT 1 FROM users WHERE username = $1', [username]);
  if (cek.rowCount > 0) {
    console.error(`\nGAGAL: username "${username}" sudah dipakai.`);
    console.error('Gunakan username lain, atau reset sandinya lewat halaman Pengguna.');
    await db.end();
    process.exit(1);
  }

  const hash = bcrypt.hashSync(password, 10);
  const { rows } = await db.query(
    `INSERT INTO users (username, password_hash, nama, role, telepon, is_active)
     VALUES ($1, $2, $3, 'super_admin', NULL, TRUE)
     RETURNING id, username, nama, role, created_at`,
    [username, hash, nama]
  );

  const u = rows[0];
  console.log('\nAkun super admin berhasil dibuat:');
  console.log(`  username : ${u.username}`);
  console.log(`  nama     : ${u.nama}`);
  console.log(`  role     : ${u.role}`);
  console.log(`  id       : ${u.id}`);
  console.log('\nMasuk lewat /superadmin/dashboard. Jangan lupa ganti sandi bila perlu.\n');

  await db.end();
}

main().catch(async (e) => {
  console.error('\nGAGAL:', e.message);
  try { await db.end(); } catch (_) { /* abaikan */ }
  process.exit(1);
});
