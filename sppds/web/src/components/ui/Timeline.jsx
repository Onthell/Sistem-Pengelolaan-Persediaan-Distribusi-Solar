import { useData, fmtDateTime } from '../../hooks/useData';
import { Spinner, EmptyState } from './common';

const AKSI_LABEL = { tambah: 'Dibuat', ubah: 'Diubah', hapus: 'Dihapus', status: 'Perubahan Status', login: 'Login', cetak: 'Cetak' };

function eventText(r) {
  if (r.status_from || r.status_to) return `${r.status_from || '—'} → ${r.status_to || '—'}`;
  return AKSI_LABEL[r.aksi] || r.aksi || 'Aktivitas';
}

export default function Timeline({ refType, refId }) {
  const { data, loading, error } = useData(refType && refId ? `/api/audit/timeline?ref_type=${encodeURIComponent(refType)}&ref_id=${encodeURIComponent(refId)}` : null, [refType, refId]);
  const rows = data?.data || [];

  if (!refType || !refId) return null;
  if (loading) return <Spinner />;
  if (error) return <div className="faint" style={{ fontSize: 12 }}>Gagal memuat timeline: {error}</div>;
  if (!rows.length) return <EmptyState title="Belum ada riwayat aktivitas" desc="Timeline akan muncul setelah ada aktivitas tercatat." />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {rows.map((r, i) => (
        <div key={r.id || i} style={{ display: 'flex', gap: 12, padding: '10px 0', borderBottom: i < rows.length - 1 ? '1px solid var(--n-100, #eee)' : 'none' }}>
          <div style={{ width: 10, display: 'flex', justifyContent: 'center', paddingTop: 4 }}>
            <div style={{ width: 8, height: 8, borderRadius: 999, background: r.status_to === 'ditolak' || r.status_to === 'dibatalkan' ? '#dc2626' : r.status_to === 'selesai' || r.status_to === 'tervalidasi' ? '#16a34a' : 'var(--primary, #2563eb)' }} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{eventText(r)}</div>
              <div className="faint" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{fmtDateTime(r.waktu)}</div>
            </div>
            <div className="faint" style={{ fontSize: 12, marginTop: 2 }}>
              {(r.pengguna || r.user_nama || 'Sistem')}{r.role ? ` · ${r.role}` : ''}{r.aksi ? ` · ${AKSI_LABEL[r.aksi] || r.aksi}` : ''}
            </div>
            {r.target && <div style={{ fontSize: 12, marginTop: 2, color: 'var(--text-muted)' }}>{r.target}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}