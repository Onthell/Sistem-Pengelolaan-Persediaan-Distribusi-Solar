export const TERMINAL = {
  permintaan: ['selesai','dibatalkan','dijadwalkan'],
  spj: ['selesai','dibatalkan'],
  loading: ['dibatalkan'],
  pengiriman: ['selesai','dibatalkan'],
  penerimaan: ['tervalidasi','ditolak','dibatalkan'],
  tugas_pengambilan: ['diverifikasi','dibatalkan'],
};

export function canEditPermintaan(status){ return ['baru','stok_cukup','stok_kurang','diproses'].includes(status); }
export function canCekStokPermintaan(status){ return ['baru','stok_cukup','stok_kurang','diproses'].includes(status); }
export function canBuatSpjPermintaan(status){ return ['stok_cukup','diproses'].includes(status); }
export function canStartLoading(status){ return status === 'menunggu'; }
export function canFinishLoading(status){ return status === 'proses'; }
export function canCancelLoading(status){ return status === 'selesai'; }
export function canBerangkatPengiriman(status){ return status === 'belum_berangkat'; }
export function canKonfirmasiTiba(status){ return status === 'dalam_perjalanan'; }
export function canSelesaiPengiriman(status){ return status === 'tiba'; }
export function canCancelSpj(status){ return !['selesai','dibatalkan'].includes(status); }
export function canPrintSpj(status){ return !!status; }

export function canValidasiPenerimaan(status, sumber){ return (status === 'dikonfirmasi' || status === 'menunggu') && sumber !== 'sumber_tidak_resmi'; }
export function canValidasiLangsung(status, sumber){ return status === 'menunggu_validasi_admin' && sumber === 'sumber_tidak_resmi'; }
export function canTolakLangsung(status, sumber){ return status === 'menunggu_validasi_admin' && sumber === 'sumber_tidak_resmi'; }
export function canBatalValidasiPenerimaan(status, hasTugas){ return status === 'tervalidasi' && !hasTugas; }
export function canBatalTugas(status){ return ['menunggu_berangkat','berangkat','tiba_supplier'].includes(status); }
export function canVerifikasiTugas(status){ return status === 'menunggu_verifikasi_admin'; }
export function canReversalVerifikasiTugas(status){ return status === 'diverifikasi'; }
