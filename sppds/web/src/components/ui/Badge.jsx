import { Icon } from './Icon';

const COLOR_MAP = {
  normal: 'success', selesai: 'success', tervalidasi: 'success', dikonfirmasi: 'info', diverifikasi: 'success',
  waspada: 'warning', menunggu: 'warning', menunggu_loading: 'warning', loading: 'info', menunggu_verifikasi_admin: 'warning', menunggu_validasi_admin: 'warning', menunggu_berangkat: 'secondary',
  stok_kurang: 'danger', rendah: 'danger', ditolak: 'danger', dibatalkan: 'danger', draft: 'secondary',
  dalam_perjalanan: 'info', tiba: 'info', tiba_supplier: 'info', berangkat: 'info', diproses: 'info', dijadwalkan: 'info', stok_cukup: 'info',
  proses: 'info', belum_berangkat: 'secondary', baru: 'info', kosong: 'secondary', berjalan: 'info',
  tersedia: 'success', bertugas: 'info', istirahat: 'warning', perbaikan: 'danger',
  nonaktif: 'danger',
};

export const STATUS_LABEL = {
  normal: 'Normal', waspada: 'Waspada', rendah: 'Rendah', kosong: 'Kosong',
  menunggu: 'Menunggu', dikonfirmasi: 'Dikonfirmasi', tervalidasi: 'Valid', ditolak: 'Ditolak', diverifikasi: 'Diverifikasi', menunggu_verifikasi_admin: 'Menunggu Verifikasi', menunggu_validasi_admin: 'Menunggu Validasi', menunggu_berangkat: 'Menunggu Berangkat', berangkat: 'Berangkat', tiba_supplier: 'Tiba di Supplier',
  baru: 'Baru', stok_cukup: 'Stok Cukup', stok_kurang: 'Stok Kurang', diproses: 'Diproses',
  dijadwalkan: 'Dijadwalkan', selesai: 'Selesai', dibatalkan: 'Dibatalkan',
  draft: 'Draft', menunggu_loading: 'Menunggu Loading', loading: 'Loading',
  dalam_perjalanan: 'Dalam Perjalanan', tiba: 'Tiba', proses: 'Proses',
  belum_berangkat: 'Belum Berangkat', berjalan: 'Berjalan', nonaktif: 'Nonaktif',
};

export function StatusBadge({ status }) {
  const color = COLOR_MAP[status] || 'secondary';
  const label = STATUS_LABEL[status] || status || '-';
  const isSuccess = ['selesai', 'normal', 'tervalidasi'].includes(status);
  return (
    <span className={`badge badge-${color}`} style={{ whiteSpace: 'nowrap' }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={isSuccess ? 2.2 : 2} width="11" height="11" style={{ flexShrink: 0 }}>
        {isSuccess ? <path d="M20 6L9 17l-5-5" /> : <circle cx="12" cy="12" r="4" />}
      </svg>
      {label}
    </span>
  );
}