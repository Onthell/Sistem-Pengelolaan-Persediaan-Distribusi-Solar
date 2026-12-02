const db = require('./db');
const { createNotification } = require('./services/notifications');

const ALLOWED_TABLES = new Set([
  'suppliers','jenis_solar','jetties','tangki','customers','lokasi_customer',
  'truk','supir','kernet','users','permintaan','spj','penerimaan','tugas_pengambilan',
]);

function assertTable(t) {
  if (!ALLOWED_TABLES.has(t)) throw new Error('Table not allowed: ' + t);
}

async function getSettings() {
  const { rows } = await db.query('SELECT key, value FROM settings');
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

function notifOn(settings, key) {
  const v = settings && settings['notif_' + key];
  return v === '1' || v === 1 || v === true || v === 'true';
}

async function notifyRole(client, role, judul, pesan, link, extra = {}) {
  await createNotification(client, { role, judul, pesan, link, ...extra });
}

async function nextNomor(prefix, table, suffix) {
  assertTable(table);
  const like = prefix + (suffix || '') + '-%';
  const { rows } = await db.query(
    `SELECT nomor FROM ${table} WHERE nomor LIKE $1 ORDER BY nomor DESC LIMIT 1`,
    [like]
  );
  let seq = 1;
  if (rows[0] && rows[0].nomor) {
    const m = String(rows[0].nomor).match(/-(\d+)$/);
    if (m) seq = Number(m[1]) + 1;
  }
  return `${prefix}${suffix || ''}-${String(seq).padStart(3, '0')}`;
}

async function nextNomorTugasPengambilan(client) {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const ym = yy + mm;
  const { rows } = await client.query(
    `SELECT nomor FROM tugas_pengambilan WHERE nomor ~ $1 ORDER BY nomor DESC LIMIT 1`,
    [`^TPN-${ym}-`]
  );
  let seq = 1;
  if (rows[0] && rows[0].nomor) {
    const m = String(rows[0].nomor).match(/(\d+)$/);
    if (m) seq = Number(m[1]) + 1;
  }
  return `TPN-${ym}-${String(seq).padStart(3, '0')}`;
}

async function listTable(table, opts) {
  assertTable(table);
  opts = opts || {};
  const search = opts.search;
  const cols = opts.searchCols || [];
  let sql = `SELECT * FROM ${table}`;
  const params = [];
  if (search && cols.length) {
    const likeIdx = params.length + 1;
    params.push(`%${search}%`);
    const conds = cols.map((c) => `${c} ILIKE $${likeIdx}`).join(' OR ');
    sql += ` WHERE ${conds}`;
  }
  sql += ' ORDER BY created_at DESC';
  const { rows } = await db.query(sql, params);
  return rows;
}

async function insertRow(table, body, cols) {
  assertTable(table);
  const fields = cols.filter((c) => body[c] !== undefined);
  const values = fields.map((c) => body[c]);
  const placeholders = fields.map((_, i) => `$${i + 1}`).join(',');
  const sql = `INSERT INTO ${table} (${fields.join(',')}) VALUES (${placeholders}) RETURNING *`;
  const { rows } = await db.query(sql, values);
  return rows[0];
}

async function updateRow(table, id, body, cols) {
  assertTable(table);
  const fields = cols.filter((c) => body[c] !== undefined);
  if (!fields.length) {
    const { rows } = await db.query(`SELECT * FROM ${table} WHERE id = $1`, [id]);
    return rows[0];
  }
  const sets = fields.map((c, i) => `${c} = $${i + 1}`).join(',');
  const values = fields.map((c) => body[c]);
  values.push(id);
  const sql = `UPDATE ${table} SET ${sets}, updated_at = NOW() WHERE id = $${values.length} RETURNING *`;
  const { rows } = await db.query(sql, values);
  return rows[0];
}

async function softDelete(table, id) {
  assertTable(table);
  const { rows } = await db.query(`UPDATE ${table} SET is_active = FALSE, updated_at = NOW() WHERE id = $1 RETURNING *`, [id]);
  return rows[0];
}

async function nextKode(prefix, table, col, pad) {
  assertTable(table);
  pad = pad || 3;
  const { rows } = await db.query(`SELECT ${col} FROM ${table} WHERE ${col} LIKE $1 ORDER BY ${col} DESC LIMIT 1`, [`${prefix}%`]);
  let seq = 1;
  if (rows[0] && rows[0][col]) {
    const m = String(rows[0][col]).match(/(\d+)$/);
    if (m) seq = Number(m[1]) + 1;
  }
  return `${prefix}-${String(seq).padStart(pad, '0')}`;
}

function calcSelisih(acuan, aktual, settings, alasanOrOpts, buktiArg) {
  const opts = alasanOrOpts && typeof alasanOrOpts === 'object' ? alasanOrOpts : { alasan: alasanOrOpts, bukti: buktiArg };
  const alasan = opts.alasan;
  const bukti = opts.bukti;
  const a = Number(acuan);
  const b = Number(aktual);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return { selisih: null, status: null, persen: null, perluPenjelasan: false };
  const selisih = +(b - a).toFixed(2);
  const persen = a !== 0 ? +((selisih / a) * 100).toFixed(4) : null;
  const tolLiter = Number(settings?.selisih_toleransi_liter || 0);
  const tolPersen = Number(settings?.selisih_toleransi_persen || 0);
  const batas = Math.max(Math.abs(tolLiter), Math.abs(a) * (Math.abs(tolPersen) / 100));
  const perluPenjelasan = Math.abs(selisih) > batas + 1e-9;
  const wajibAlasan = String(settings?.selisih_wajib_alasan ?? '1') !== '0';
  const wajibBukti = String(settings?.selisih_wajib_bukti ?? '0') !== '0';
  const alasanOk = !wajibAlasan || !!String(alasan || '').trim();
  const buktiOk = !wajibBukti || !!String(bukti || '').trim();
  const status = !perluPenjelasan ? 'normal' : ((alasanOk && buktiOk) ? 'dijelaskan' : 'perlu_penjelasan');
  return { selisih, status, persen, perluPenjelasan };
}

module.exports = { getSettings, notifOn, notifyRole, nextNomor, nextNomorTugasPengambilan, listTable, insertRow, updateRow, softDelete, nextKode, calcSelisih };
