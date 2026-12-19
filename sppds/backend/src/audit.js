const db = require('./db');

/** Ambil IP klien dari request (menghormati proxy). */
function clientIp(req) {
  const fwd = req?.headers?.['x-forwarded-for'];
  const ip = (fwd ? String(fwd).split(',')[0] : '') || req?.socket?.remoteAddress || req?.ip || '';
  return ip.replace('::ffff:', '').slice(0, 60);
}

/** Buang kolom sensitif (password/hash) dari objek sebelum disimpan ke log. */
function redact(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = Array.isArray(obj) ? [] : {};
  for (const [k, v] of Object.entries(obj)) {
    if (/password|hash|token/i.test(k)) out[k] = '***';
    else out[k] = v;
  }
  return out;
}

/**
 * Tulis satu baris ke audit_log. Gagal menulis log tidak boleh menggagalkan request.
 * @param {object} p
 * @param {'login'|'master'|'transaksi'|'laporan'|'akses'|'sistem'} p.tipe
 * @param {string} p.aksi
 * @param {string} [p.target]
 * @param {object} [p.detail]
 * @param {object} [p.req]         Express request (untuk user & IP)
 * @param {object} [p.user]        Override user { id, username, nama } (mis. saat login)
 * @param {boolean} [p.sukses]
 */
async function logAudit({ tipe, aksi, target, detail, req, user, sukses = true, refType, refId, statusFrom, statusTo, actorRole, meta }) {
  try {
    const u = user || req?.user || {};
    const requestId = req?.requestId || req?.headers?.['x-request-id'] || null;
    const metaOut = (meta && typeof meta === 'object' && !Array.isArray(meta)) ? { ...meta } : (meta != null ? { value: meta } : {});
    if (requestId && !metaOut.requestId) metaOut.requestId = String(requestId).slice(0, 100);
    const metaJson = Object.keys(metaOut).length ? JSON.stringify(metaOut) : null;
    await db.query(
      `INSERT INTO audit_log (tipe, aksi, target, detail, user_id, user_nama, ip, sukses, ref_type, ref_id, status_from, status_to, actor_role, meta)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)`,
      [
        tipe, aksi, target || null,
        detail != null ? JSON.stringify(detail) : null,
        u.id || null, u.nama || u.username || null, clientIp(req), sukses,
        refType || null, refId || null, statusFrom || null, statusTo || null,
        actorRole || u.role || null, metaJson,
      ]
    );
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('audit log error:', e.message, { requestId: req?.requestId });
  }
}

const MASTER_TABLES = {
  'jenis-solar': 'jenis_solar',
  suppliers: 'suppliers',
  jetties: 'jetties',
  tangki: 'tangki',
  customers: 'customers',
  'lokasi-customer': 'lokasi_customer',
  truk: 'truk',
  supir: 'supir',
  kernet: 'kernet',
  users: 'users',
};

async function fetchRow(table, id) {
  try {
    const { rows } = await db.query(`SELECT * FROM ${table} WHERE id = $1`, [id]);
    return rows[0] || null;
  } catch (e) {
    return null;
  }
}

/**
 * Middleware audit untuk router Data Master (perubahan data lama → data baru).
 */
function masterAudit() {
  return async (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    const seg = req.path.split('/').filter(Boolean);   // e.g. ['suppliers','<id>']
    const table = MASTER_TABLES[seg[0]];
    const id = seg[1];
    let oldRow = null;
    if (table && id && req.method !== 'POST') oldRow = await fetchRow(table, id);

    const origJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode < 400 && table) {
        const aksi = req.method === 'POST' ? 'tambah' : req.method === 'DELETE' ? 'hapus' : 'ubah';
        const label = table.replace(/_/g, ' ');
        const nama = body?.nama || oldRow?.nama || body?.nomor || oldRow?.nomor || '';
        const target = label + (nama ? ' — ' + nama : '');
        let detail;
        if (aksi === 'tambah') detail = { sesudah: redact(body) };
        else if (aksi === 'hapus') detail = { sebelum: redact(oldRow) };
        else {
          const sebelum = redact(oldRow) || {};
          const sesudah = redact(body) || {};
          const kolom_berubah = Object.keys(sesudah).filter(
            (k) => sebelum[k] !== undefined && String(sebelum[k]) !== String(sesudah[k])
          );
          detail = { sebelum, sesudah, kolom_berubah };
        }
        logAudit({ tipe: 'master', aksi, target, detail, req });
      }
      return origJson(body);
    };
    next();
  };
}

/**
 * Middleware audit untuk router transaksi.
 * aksi: tambah (POST) | hapus (DELETE) | status (perubahan status) | ubah
 */
function transaksiAudit(label) {
  return (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    const origJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode < 400) {
        const p = req.path;
        const isStatus = /\/(status|konfirmasi|validasi|tolak|mulai|selesai|cek-stok|batal|tiba|berangkat|detail)$/.test(p);
        const aksi = req.method === 'POST' ? 'tambah' : req.method === 'DELETE' ? 'hapus' : (isStatus ? 'status' : 'ubah');
        const nomor = body?.nomor || body?.spj_nomor || '';
        const target = label + (nomor ? ' — ' + nomor : '') + (isStatus ? ` (${p})` : '');
        logAudit({ tipe: 'transaksi', aksi, target, detail: { path: p, data: redact(req.body) }, req });
      }
      return origJson(body);
    };
    next();
  };
}

module.exports = { logAudit, masterAudit, transaksiAudit, clientIp };
