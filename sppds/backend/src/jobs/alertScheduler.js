const db = require('../db');
const { createNotification, dayBucket, ALERT_TYPES } = require('../services/notifications');

let running = false;
let timer = null;

function asInt(v, def) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : def;
}
function on(settings, key) {
  const v = settings?.['notif_' + key];
  return v === '1' || v === 1 || v === true || v === 'true';
}

async function getSettings() {
  const { rows } = await db.query('SELECT key, value FROM settings');
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

async function alertStokMin(s) {
  if (!on(s, 'stok_min')) return;
  const { rows } = await db.query(
    `SELECT id, kode, stok_saat_ini, batas_minimum
       FROM tangki
      WHERE is_active = TRUE
        AND batas_minimum IS NOT NULL
        AND stok_saat_ini <= batas_minimum`
  );
  for (const t of rows) {
    const bucket = dayBucket();
    const severity = Number(t.stok_saat_ini) <= 0 ? 'critical' : 'warning';
    const base = {
      type: 'stok_min',
      severity,
      judul: `Stok ${severity === 'critical' ? 'kosong' : 'minimum'}: ${t.kode}`,
      pesan: `Tangki ${t.kode} stok ${Number(t.stok_saat_ini)} L, batas minimum ${Number(t.batas_minimum)} L.`,
      refType: 'tangki',
      refId: t.id,
      meta: { stok: Number(t.stok_saat_ini), batas: Number(t.batas_minimum) },
    };
    await createNotification(db, { ...base, role: 'admin', link: '/admin/monitoring-stok', dedupeKey: `stok_min:${t.id}:admin:${bucket}` });
    await createNotification(db, { ...base, role: 'pimpinan', link: '/pimpinan/reorder', dedupeKey: `stok_min:${t.id}:pimpinan:${bucket}` });
  }
}

async function alertSpjTerlambat(s) {
  if (!on(s, 'spj_terlambat')) return;
  const hours = asInt(s.alert_spj_late_hours, 24);
  const { rows } = await db.query(
    `SELECT s.id, s.nomor, s.tanggal_pengiriman, c.nama AS customer
       FROM spj s
       LEFT JOIN customers c ON c.id = s.customer_id
      WHERE s.status IN ('dijadwalkan','menunggu_loading','loading','dalam_perjalanan','tiba')
        AND s.tanggal_pengiriman IS NOT NULL
        AND ((s.tanggal_pengiriman + COALESCE(s.jam_mulai, TIME '00:00')) + ($1::text || ' hours')::interval) < NOW()`,
    [String(hours)]
  );
  for (const r of rows) {
    const base = {
      type: 'spj_terlambat',
      severity: 'warning',
      judul: `SPJ terlambat: ${r.nomor}`,
      pesan: `SPJ ${r.nomor} (${r.customer || '-'}) melewati jadwal pengiriman ${r.tanggal_pengiriman}.`,
      refType: 'spj',
      refId: r.id,
      meta: { tanggal_pengiriman: r.tanggal_pengiriman, hours },
    };
    await createNotification(db, { ...base, role: 'admin', link: '/admin/spj', dedupeKey: `spj_terlambat:${r.id}:admin:${dayBucket()}` });
    await createNotification(db, { ...base, role: 'pimpinan', link: '/pimpinan/monitoring-distribusi', dedupeKey: `spj_terlambat:${r.id}:pimpinan:${dayBucket()}` });
  }
}

async function alertLoadingTerlambat(s) {
  if (!on(s, 'loading_terlambat')) return;
  const hours = asInt(s.alert_loading_wait_hours, 2);
  const { rows } = await db.query(
    `SELECT l.id, l.status, l.created_at, l.started_at, sp.nomor AS spj_nomor
       FROM loading l
       JOIN spj sp ON sp.id = l.spj_id
      WHERE l.status IN ('menunggu','proses')
        AND COALESCE(l.started_at, l.created_at) < NOW() - ($1::text || ' hours')::interval`,
    [String(hours)]
  );
  for (const r of rows) {
    await createNotification(db, {
      role: 'jetty',
      type: 'loading_terlambat',
      severity: 'warning',
      judul: `Loading terlambat: ${r.spj_nomor}`,
      pesan: `Antrian loading SPJ ${r.spj_nomor} berstatus ${r.status} lebih dari ${hours} jam.`,
      link: '/jetty/antrian',
      refType: 'loading',
      refId: r.id,
      dedupeKey: `loading_terlambat:${r.id}:${dayBucket()}`,
      meta: { status: r.status, hours },
    });
    await createNotification(db, {
      role: 'admin',
      type: 'loading_terlambat',
      severity: 'warning',
      judul: `Loading terlambat: ${r.spj_nomor}`,
      pesan: `Antrian loading SPJ ${r.spj_nomor} berstatus ${r.status} lebih dari ${hours} jam.`,
      link: '/admin/loading',
      refType: 'loading',
      refId: r.id,
      dedupeKey: `loading_terlambat:${r.id}:admin:${dayBucket()}`,
      meta: { status: r.status, hours },
    });
    await createNotification(db, {
      role: 'pimpinan',
      type: 'loading_terlambat',
      severity: 'warning',
      judul: `Loading terlambat: ${r.spj_nomor}`,
      pesan: `Antrian loading SPJ ${r.spj_nomor} berstatus ${r.status} lebih dari ${hours} jam.`,
      link: '/pimpinan/monitoring-distribusi',
      refType: 'loading',
      refId: r.id,
      dedupeKey: `loading_terlambat:${r.id}:pimpinan:${dayBucket()}`,
      meta: { status: r.status, hours },
    });
  }
}

async function alertPengirimanTerlambat(s) {
  if (!on(s, 'pengiriman_terlambat')) return;
  const hours = asInt(s.alert_pengiriman_depart_hours, 24);
  const { rows } = await db.query(
    `SELECT p.id, p.status, p.supir_id, sp.nomor AS spj_nomor, sp.tanggal_pengiriman, u.id AS supir_user_id
       FROM pengiriman p
       JOIN spj sp ON sp.id = p.spj_id
       LEFT JOIN supir su ON su.id = p.supir_id
       LEFT JOIN users u ON u.id = su.user_id
      WHERE (
        (p.status = 'belum_berangkat' AND sp.tanggal_pengiriman IS NOT NULL
          AND ((sp.tanggal_pengiriman + COALESCE(sp.jam_mulai, TIME '00:00')) + ($1::text || ' hours')::interval) < NOW())
        OR
        (p.status IN ('dalam_perjalanan','tiba') AND COALESCE(p.waktu_berangkat, p.created_at) < NOW() - ($1::text || ' hours')::interval)
      )`,
    [String(hours)]
  );
  for (const r of rows) {
    const base = {
      type: 'pengiriman_terlambat',
      severity: 'warning',
      judul: `Pengiriman terlambat: ${r.spj_nomor}`,
      pesan: `Pengiriman SPJ ${r.spj_nomor} berstatus ${r.status} melewati ambang ${hours} jam.`,
      refType: 'pengiriman',
      refId: r.id,
      meta: { status: r.status, hours },
    };
    await createNotification(db, { ...base, role: 'admin', link: '/admin/pengiriman', dedupeKey: `pengiriman_terlambat:${r.id}:admin:${dayBucket()}` });
    await createNotification(db, { ...base, role: 'pimpinan', link: '/pimpinan/monitoring-distribusi', dedupeKey: `pengiriman_terlambat:${r.id}:pimpinan:${dayBucket()}` });
    if (r.supir_user_id) {
      await createNotification(db, { ...base, userId: r.supir_user_id, link: '/supir/tugas', dedupeKey: `pengiriman_terlambat:${r.id}:supir:${dayBucket()}` });
    }
  }
}

async function alertTugasMenunggu(s) {
  if (!on(s, 'tugas_menunggu')) return;
  const hours = asInt(s.alert_task_pending_hours, 4);

  const penerimaan = await db.query(
    `SELECT id, nomor, created_at FROM penerimaan
      WHERE status = 'menunggu_validasi_admin'
        AND created_at < NOW() - ($1::text || ' hours')::interval`,
    [String(hours)]
  );
  for (const r of penerimaan.rows) {
    await createNotification(db, {
      role: 'admin', type: 'tugas_menunggu', severity: 'warning',
      judul: `Menunggu validasi: ${r.nomor}`,
      pesan: `Penerimaan ${r.nomor} menunggu validasi admin lebih dari ${hours} jam.`,
      link: '/admin/solar-masuk', refType: 'penerimaan', refId: r.id,
      dedupeKey: `tugas_menunggu:penerimaan:${r.id}:${dayBucket()}`,
    });
  }

  const loading = await db.query(
    `SELECT l.id, sp.nomor AS spj_nomor, l.status, COALESCE(l.started_at,l.created_at) AS since
       FROM loading l JOIN spj sp ON sp.id=l.spj_id
      WHERE l.status IN ('menunggu','proses')
        AND COALESCE(l.started_at,l.created_at) < NOW() - ($1::text || ' hours')::interval`,
    [String(hours)]
  );
  for (const r of loading.rows) {
    await createNotification(db, {
      role: 'jetty', type: 'tugas_menunggu', severity: 'warning',
      judul: `Tugas loading menunggu: ${r.spj_nomor}`,
      pesan: `Loading SPJ ${r.spj_nomor} (${r.status}) menunggu aksi lebih dari ${hours} jam.`,
      link: '/jetty/antrian', refType: 'loading', refId: r.id,
      dedupeKey: `tugas_menunggu:loading:${r.id}:${dayBucket()}`,
    });
  }

  const pengiriman = await db.query(
    `SELECT p.id, p.status, sp.nomor AS spj_nomor, u.id AS supir_user_id
       FROM pengiriman p
       JOIN spj sp ON sp.id=p.spj_id
       LEFT JOIN supir su ON su.id=p.supir_id
       LEFT JOIN users u ON u.id=su.user_id
      WHERE p.status IN ('belum_berangkat','tiba')
        AND p.updated_at < NOW() - ($1::text || ' hours')::interval`,
    [String(hours)]
  );
  for (const r of pengiriman.rows) {
    const msg = r.status === 'belum_berangkat' ? 'belum dikonfirmasi berangkat' : 'sudah tiba tapi belum diselesaikan';
    if (r.supir_user_id) {
      await createNotification(db, {
        userId: r.supir_user_id, type: 'tugas_menunggu', severity: 'warning',
        judul: `Tugas pengiriman: ${r.spj_nomor}`,
        pesan: `Pengiriman SPJ ${r.spj_nomor} ${msg} lebih dari ${hours} jam.`,
        link: '/supir/tugas', refType: 'pengiriman', refId: r.id,
        dedupeKey: `tugas_menunggu:pengiriman:${r.id}:${dayBucket()}`,
      });
    }
  }
}

/** Bersihkan notifikasi peringatan yang sudah tidak relevan:
 *  SPJ dibatalkan/selesai, pengiriman/loading selesai atau dibatalkan, atau data rujukan sudah tidak ada. */
async function cleanupStaleAlerts(s) {
  const spjLateHours = asInt(s?.alert_spj_late_hours, 24);
  await db.query(
    `DELETE FROM notifications n
      WHERE n.type = ANY($1::text[])
        AND (
          (n.ref_type = 'spj' AND EXISTS (
            SELECT 1 FROM spj s WHERE s.id = n.ref_id AND s.status IN ('dibatalkan','selesai')))
          OR (n.ref_type = 'pengiriman' AND EXISTS (
            SELECT 1 FROM pengiriman p JOIN spj s ON s.id = p.spj_id
             WHERE p.id = n.ref_id AND (s.status IN ('dibatalkan','selesai') OR p.status IN ('selesai','dibatalkan'))))
          OR (n.ref_type = 'loading' AND EXISTS (
            SELECT 1 FROM loading l JOIN spj s ON s.id = l.spj_id
             WHERE l.id = n.ref_id AND (s.status IN ('dibatalkan','selesai') OR l.status = 'selesai')))
        )`,
    [ALERT_TYPES]
  );
  await db.query(
    `DELETE FROM notifications n
      WHERE n.type = ANY($1::text[])
        AND (
          (n.ref_type = 'spj' AND NOT EXISTS (SELECT 1 FROM spj s WHERE s.id = n.ref_id))
          OR (n.ref_type = 'pengiriman' AND NOT EXISTS (SELECT 1 FROM pengiriman p WHERE p.id = n.ref_id))
          OR (n.ref_type = 'loading' AND NOT EXISTS (SELECT 1 FROM loading l WHERE l.id = n.ref_id))
        )`,
    [ALERT_TYPES]
  );
  // SPJ aktif yang ternyata belum/tidak lagi memenuhi ambang terlambat (mis. jadwal diubah atau ambang diubah)
  await db.query(
    `DELETE FROM notifications n
      WHERE n.type = 'spj_terlambat' AND n.ref_type = 'spj'
        AND EXISTS (
          SELECT 1 FROM spj s WHERE s.id = n.ref_id
            AND s.status IN ('dijadwalkan','menunggu_loading','loading','dalam_perjalanan','tiba')
            AND (s.tanggal_pengiriman IS NULL
              OR ((s.tanggal_pengiriman + COALESCE(s.jam_mulai, TIME '00:00')) + ($1::text || ' hours')::interval) >= NOW())
        )`,
    [String(spjLateHours)]
  );
}

async function runAlertScheduler() {
  if (running) return;
  running = true;
  try {
    const s = await getSettings();
    await cleanupStaleAlerts(s);
    await alertStokMin(s);
    await alertSpjTerlambat(s);
    await alertLoadingTerlambat(s);
    await alertPengirimanTerlambat(s);
    await alertTugasMenunggu(s);
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('[alertScheduler]', e.message || e);
  } finally {
    running = false;
  }
}

function startAlertScheduler() {
  const intervalMs = asInt(process.env.ALERT_SCHEDULER_MS, 15 * 60 * 1000);
  setTimeout(() => { runAlertScheduler(); }, 30 * 1000);
  timer = setInterval(runAlertScheduler, intervalMs);
  timer.unref?.();
  // eslint-disable-next-line no-console
  console.log(`[alertScheduler] aktif, interval ${Math.round(intervalMs / 60000)} menit`);
}

module.exports = { startAlertScheduler, runAlertScheduler };