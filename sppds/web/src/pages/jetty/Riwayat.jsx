import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';

export default function JettyRiwayat() {
  const { data, loading } = useData('/api/loading');
  const selesai = (data?.data || []).filter((l) => l.status === 'selesai').slice(0, 20);

  return (
    <div>
      <PageHead title="Riwayat Loading" subtitle="Loading yang sudah selesai — stok keluar tercatat" />
      {loading ? <Spinner /> : !selesai.length ? <div className="card"><EmptyState title="Belum ada loading selesai" /></div> : (
        <div className="card">
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>SPJ</th><th>Pelanggan</th><th>Tangki</th><th>Diminta</th><th>Aktual</th><th>Truk</th><th>Selesai</th><th>Status</th></tr></thead>
            <tbody>{selesai.map((l) => (
              <tr key={l.id}>
                <td><strong className="mono">{l.spj_nomor}</strong></td><td>{l.customer}</td>
                <td className="mono">{l.tangki}</td><td>{fmtNum(l.volume_diminta)} L</td>
                <td>{fmtNum(l.volume_aktual)} L</td><td className="mono">{l.loading_truk_plat || l.truk_plat || (l.is_self_pickup ? 'Ambil sendiri' : '—')}</td>
                <td>{fmtDate(l.completed_at)}</td><td><StatusBadge status={l.status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}