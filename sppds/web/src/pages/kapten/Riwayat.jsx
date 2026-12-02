import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';

export default function KaptenRiwayat() {
  const { data, loading } = useData('/api/penerimaan');
  const riwayat = (data?.data || []).filter((p) => ['tervalidasi', 'ditolak'].includes(p.status));

  return (
    <div>
      <PageHead title="Riwayat Penerimaan" subtitle="Penerimaan yang sudah divalidasi admin atau ditolak" />
      {loading ? <Spinner /> : !riwayat.length ? <div className="card"><EmptyState title="Belum ada riwayat" /></div> : (
        <div className="card">
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Nomor</th><th>Tanggal</th><th>Supplier</th><th>Jenis</th><th>Tangki</th><th>Jumlah</th><th>Status</th><th>Keterangan</th></tr></thead>
            <tbody>{riwayat.map((p) => (
              <tr key={p.id}>
                <td><strong className="mono">{p.nomor}</strong></td><td>{fmtDate(p.tanggal)}</td><td>{p.supplier}</td>
                <td>{p.jenis_solar}</td><td className="mono">{p.tangki}</td><td>{fmtNum(p.jumlah)} L</td>
                <td><StatusBadge status={p.status} /></td>
                <td style={{ maxWidth: 220, whiteSpace: 'normal' }}>{p.keterangan || '—'}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}