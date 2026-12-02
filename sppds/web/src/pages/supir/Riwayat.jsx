import { useData, fmtNum, fmtDateTime } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';

export default function SupirRiwayat() {
  const { data, loading } = useData('/api/pengiriman');
  const selesai = (data?.data || []).filter((d) => d.status === 'selesai').slice(0, 30);

  return (
    <div>
      <PageHead title="Riwayat Pengiriman" subtitle="Pengiriman yang sudah diselesaikan dengan bukti" />
      {loading ? <Spinner /> : !selesai.length ? <div className="card"><EmptyState title="Belum ada pengiriman selesai" /></div> : (
        <div className="card">
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>SPJ</th><th>Pelanggan</th><th>Perintah</th><th>Diterima</th><th>Selesai</th><th>Bukti</th></tr></thead>
            <tbody>{selesai.map((d) => (
              <tr key={d.id}>
                <td><strong className="mono">{d.spj_nomor}</strong></td><td>{d.customer}</td>
                <td>{fmtNum(d.volume_dibawa ?? d.jumlah_perintah)} L</td><td>{fmtNum(d.jumlah_diterima)} L</td>
                <td>{fmtDateTime(d.completed_at)}</td>
                <td>{d.bukti_tanda_terima ? <a className="badge badge-success" href={d.bukti_tanda_terima} target="_blank" rel="noreferrer">TT</a> : '—'}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}