import { useData, fmtNum } from '../../../hooks/useData';
import { PageHead, Spinner, EmptyState } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';

export default function MonitoringArmada() {
  const { data, loading } = useData('/api/monitoring/armada');

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat data" />;

  const rows = data.data || [];

  return (
    <div>
      <PageHead title="Monitoring Armada" subtitle="Kinerja dan status setiap truk — total SPJ, volume kirim, status terkini" />
      {!rows.length ? <div className="card"><EmptyState title="Belum ada truk" /></div> : (
        <div className="card">
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Kode</th><th>Nomor Polisi</th><th>Kapasitas</th><th>Supir</th><th>Total SPJ</th><th>Total Volume</th><th>SPJ Terkini</th><th>Status Truk</th></tr></thead>
            <tbody>{rows.map((t) => (
              <tr key={t.id}>
                <td className="mono" style={{ fontWeight: 700 }}>{t.kode_truk || '—'}</td>
                <td><strong className="mono">{t.nomor_polisi}</strong></td>
                <td>{fmtNum(t.kapasitas)} L</td>
                <td>{t.supir || '—'}</td>
                <td>{t.total_spj ?? 0}</td>
                <td>{fmtNum(t.total_volume)} L</td>
                <td>{t.spj_kini ? <StatusBadge status={t.spj_kini} /> : '—'}</td>
                <td><StatusBadge status={t.truk_status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}