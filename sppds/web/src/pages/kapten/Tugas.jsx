import { useState } from 'react';
import { useData, useMutate, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';

export default function KaptenTugas() {
  const { data, loading, refresh } = useData('/api/penerimaan');
  const { busy, run } = useMutate();
  const [alert, setAlert] = useState(null);

  const tugas = (data?.data || []).filter((p) => ['menunggu', 'dikonfirmasi'].includes(p.status));

  const konfirmasi = async (p) => {
    if (!window.confirm(`Konfirmasi penerimaan ${p.nomor} dari ${p.supplier}?`)) return;
    try {
      await run('put', `/api/penerimaan/${p.id}/konfirmasi`);
      setAlert({ type: 'success', msg: `Penerimaan ${p.nomor} dikonfirmasi.` }); refresh();
    } catch (e) { setAlert({ type: 'danger', msg: e.message }); }
  };

  return (
    <div>
      <PageHead title="Penerimaan Tugas" subtitle="Daftar penerimaan solar yang harus Anda konfirmasi" />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}
      {loading ? <Spinner /> : !tugas.length ? <div className="card"><EmptyState title="Tidak ada tugas" desc="Semua penerimaan sudah ditangani atau belum ada penugasan." /></div> : (
        <div className="card">
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Nomor</th><th>Tanggal</th><th>Supplier</th><th>Jenis</th><th>Tangki</th><th>Jumlah</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>{tugas.map((p) => (
              <tr key={p.id}>
                <td><strong className="mono">{p.nomor}</strong></td><td>{fmtDate(p.tanggal)}</td><td>{p.supplier}</td>
                <td>{p.jenis_solar}</td><td className="mono">{p.tangki}</td><td>{fmtNum(p.jumlah)} L</td>
                <td><StatusBadge status={p.status} /></td>
                <td><div className="td-actions">{p.status === 'menunggu' &&
                  <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => konfirmasi(p)}><Icon name="check" size={12} />Konfirmasi</button>}
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}