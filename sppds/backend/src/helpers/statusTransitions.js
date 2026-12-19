/**
 * Validasi transisi status. Kembalikan null bila valid, atau string pesan error.
 */
const TRANSITIONS = {
  permintaan: {
    baru: ['stok_cukup', 'stok_kurang', 'diproses', 'dibatalkan'],
    stok_cukup: ['diproses', 'dijadwalkan', 'stok_kurang', 'dibatalkan'],
    stok_kurang: ['stok_cukup', 'diproses', 'dibatalkan'],
    diproses: ['dijadwalkan', 'stok_cukup', 'stok_kurang', 'dibatalkan'],
    dijadwalkan: ['selesai', 'diproses', 'dibatalkan'],
    selesai: [],
    dibatalkan: ['baru', 'diproses'],
  },
  spj: {
    draft: ['dijadwalkan', 'dibatalkan'],
    dijadwalkan: ['menunggu_loading', 'loading', 'dibatalkan'],
    menunggu_loading: ['loading', 'dijadwalkan', 'dibatalkan'],
    loading: ['dalam_perjalanan', 'dibatalkan'],
    dalam_perjalanan: ['tiba', 'selesai'],
    tiba: ['selesai', 'dalam_perjalanan'],
    selesai: [],
    dibatalkan: [],
  },
  loading: {
    menunggu: ['proses'],
    proses: ['selesai'],
    selesai: ['dibatalkan'], // reversal terkendali (admin, sebelum berangkat)
    dibatalkan: [],
  },
  pengiriman: {
    belum_berangkat: ['dalam_perjalanan', 'dibatalkan'],
    dalam_perjalanan: ['tiba'],
    tiba: ['selesai'],
    selesai: [],
    dibatalkan: [],
  },
  penerimaan: {
    menunggu: ['dikonfirmasi', 'tervalidasi', 'ditolak'],
    dikonfirmasi: ['tervalidasi', 'ditolak'],
    menunggu_validasi_admin: ['tervalidasi', 'ditolak', 'dibatalkan'],
    tervalidasi: ['dibatalkan'], // reversal terkendali (admin)
    ditolak: [],
    dibatalkan: [],
  },
  tugas_pengambilan: {
    menunggu_berangkat: ['berangkat', 'dibatalkan', 'diverifikasi'],
    berangkat: ['tiba_supplier', 'dibatalkan'],
    tiba_supplier: ['menunggu_verifikasi_admin', 'dibatalkan'],
    menunggu_verifikasi_admin: ['diverifikasi'],
    diverifikasi: ['dibatalkan'], // reversal terkendali (admin)
    dibatalkan: [],
  },
};

function canTransition(entity, from, to) {
  if (!from || !to) return { ok: false, message: 'Status asal/tujuan tidak valid.' };
  if (from === to) return { ok: true, same: true };
  const map = TRANSITIONS[entity];
  if (!map) return { ok: true }; // unknown entity: don't block
  const allowed = map[from];
  if (!allowed) return { ok: false, message: `Status asal "${from}" tidak dikenali untuk ${entity}.` };
  if (!allowed.includes(to)) {
    return {
      ok: false,
      message: `Transisi status ${entity} tidak diizinkan: "${from}" -> "${to}".`,
      allowed,
    };
  }
  return { ok: true };
}

function assertTransition(entity, from, to) {
  const r = canTransition(entity, from, to);
  if (r.ok) return null;
  return { error: 'INVALID_TRANSITION', message: r.message, from, to, allowed: r.allowed || [] };
}

module.exports = { TRANSITIONS, canTransition, assertTransition };
