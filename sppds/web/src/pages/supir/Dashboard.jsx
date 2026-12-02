import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, KpiCard, Spinner, EmptyState } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Link } from 'react-router-dom';

export default function SupirDashboard() {
  const { data, loading } = useData('/api/dashboard/supir');

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat dashboard" />;

  const spj = data.spj || [];

  return (
    <div>
      <PageHead title="Dashboard Supir" subtitle="SPJ yang ditugaskan kepada Anda" />
      <div className="grid grid-4" style={{ marginBottom: 14 }}>
        <KpiCard label="SPJ Aktif" value={spj.length} note="tugas belum selesai" icon="list" tone="primary" />
        <KpiCard label="Di Jetty" value={spj.filter((s) => s.status === 'menunggu_loading' || s.status === 'loading').length} note="menunggu / siap berangkat" icon="loading" tone="warning" />
        <KpiCard label="Dalam Perjalanan" value={spj.filter((s) => s.status === 'dalam_perjalanan' || s.status === 'tiba').length} note="di jalan / tiba" icon="delivery" tone="info" />
        <KpiCard label="Total Volume" value={`${fmtNum(spj.reduce((a, s) => a + Number(s.jumlah_perintah || 0), 0))} L`} note="seluruh tugas aktif" icon="tank" tone="success" />
      </div>

      <div className="card card-pad">
        <div className="card-head"><div><h3>Tugas Anda</h3><div className="desc">Kelola pengiriman dari menu Tugas Pengiriman</div></div>
        <Link to="/supir/tugas" className="btn btn-primary btn-sm">Tugas Pengiriman</Link></div>
        {!spj.length ? <EmptyState title="Tidak ada tugas aktif" desc="Anda tidak memiliki SPJ aktif saat ini." /> : (
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>No. SPJ</th><th>Pelanggan</th><th>Tujuan</th><th>Truk</th><th>Jumlah</th><th>Tanggal</th><th>Status</th></tr></thead>
            <tbody>{spj.map((s) => (
              <tr key={s.id}>
                <td><strong className="mono">{s.nomor}</strong></td><td>{s.customer}</td><td>{s.tujuan || '—'}</td>
                <td className="mono">{s.truk}</td><td>{fmtNum(s.jumlah_perintah)} L</td><td>{fmtDate(s.tanggal_pengiriman)}</td>
                <td><StatusBadge status={s.status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </div>
  );
}