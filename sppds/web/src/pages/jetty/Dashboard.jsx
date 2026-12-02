import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, KpiCard, Spinner, EmptyState } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';

export default function JettyDashboard() {
  const { data, loading } = useData('/api/dashboard/jetty');

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat dashboard" />;

  const antrian = data.antrian || [];
  const menunggu = antrian.filter((a) => a.status === 'menunggu').length;
  const proses = antrian.filter((a) => a.status === 'proses').length;
  const selesai = antrian.filter((a) => a.status === 'selesai').length;

  return (
    <div>
      <PageHead title="Dashboard Petugas Jetty" subtitle="Antrian loading solar di depo" />
      <div className="grid grid-4" style={{ marginBottom: 14 }}>
        <KpiCard label="Antrian" value={menunggu} note="menunggu mulai loading" icon="loading" tone="warning" />
        <KpiCard label="Sedang Proses" value={proses} note="loading berjalan" icon="loading" tone="info" />
        <KpiCard label="Selesai Hari Ini" value={selesai} note="loading selesai" icon="check" tone="success" />
        <KpiCard label="Volume Hari Ini" value={`${fmtNum(antrian.filter((a) => a.status === 'selesai').reduce((s, a) => s + Number(a.volume_diminta || 0), 0))} L`} note="total diminta" icon="tank" tone="primary" />
      </div>

      <div className="card card-pad">
        <div className="card-head"><div><h3>Antrian Loading</h3><div className="desc">Kelola di menu Antrian Loading</div></div></div>
        {!antrian.length ? <EmptyState title="Belum ada antrian" /> : (
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>SPJ</th><th>Pelanggan</th><th>Tangki</th><th>Volume</th><th>Tanggal</th><th>Status</th></tr></thead>
            <tbody>{antrian.map((a) => (
              <tr key={a.id}>
                <td><strong className="mono">{a.spj_nomor}</strong></td><td>{a.customer}</td>
                <td className="mono">{a.tangki}</td><td>{fmtNum(a.volume_diminta)} L</td>
                <td>{fmtDate(a.tanggal_pengiriman)}</td><td><StatusBadge status={a.status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </div>
  );
}