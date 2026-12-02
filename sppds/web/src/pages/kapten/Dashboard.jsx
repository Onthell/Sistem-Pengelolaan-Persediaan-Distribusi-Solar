import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, KpiCard, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { useMutate } from '../../hooks/useData';
import { useState } from 'react';
import { Icon } from '../../components/ui/Icon';

export default function KaptenDashboard() {
  const { data, loading, refresh } = useData('/api/dashboard/kapten');
  const { busy, run } = useMutate();
  const [alert, setAlert] = useState(null);

  const konfirmasiPenerimaan = async (p) => {
    if (!window.confirm(`Konfirmasi penerimaan ${p.nomor}? Data akan dikirim ke admin untuk validasi.`)) return;
    try {
      await run('put', `/api/penerimaan/${p.id}/konfirmasi`);
      setAlert({ type: 'success', msg: `Penerimaan ${p.nomor} dikonfirmasi.` }); refresh();
    } catch (e) { setAlert({ type: 'danger', msg: e.message }); }
  };

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat dashboard" />;

  const tugas = data.tugas || [];
  const riwayat = data.riwayat || [];

  return (
    <div>
      <PageHead title="Dashboard Kapten" subtitle="Tugas konfirmasi penerimaan solar di jetty/bongkar" />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}
      <div className="grid grid-4" style={{ marginBottom: 14 }}>
        <KpiCard label="Menunggu Konfirmasi" value={tugas.filter((t) => t.status === 'menunggu').length} note="perlu tindakan Anda" icon="inbox" tone="warning" />
        <KpiCard label="Dikonfirmasi" value={tugas.filter((t) => t.status === 'dikonfirmasi').length} note="menunggu validasi admin" icon="check" tone="info" />
        <KpiCard label="Validasi Admin" value={riwayat.filter((r) => r.status === 'tervalidasi').length} note="stok sudah bertambah" icon="check" tone="success" />
        <KpiCard label="Total Riwayat" value={riwayat.length} note="tervalidasi + ditolak" icon="history" tone="primary" />
      </div>

      <div className="grid grid-main-side">
        <div className="card card-pad">
          <div className="card-head"><div><h3>Tugas Penerimaan Aktif</h3><div className="desc">Konfirmasi setelah solar benar-benar diterima</div></div></div>
          {!tugas.length ? <EmptyState title="Tidak ada tugas aktif" desc="Bagus, semua penerimaan sudah ditangani." /> : (
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>Nomor</th><th>Supplier</th><th>Jenis</th><th>Tangki</th><th>Jumlah</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>{tugas.map((p) => (
                <tr key={p.id}>
                  <td><strong className="mono">{p.nomor}</strong></td><td>{p.supplier}</td><td>{p.jenis_solar}</td>
                  <td className="mono">{p.tangki}</td><td>{fmtNum(p.jumlah)} L</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td><div className="td-actions">
                    {p.status === 'menunggu' && <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => konfirmasiPenerimaan(p)}><Icon name="check" size={12} />Konfirmasi</button>}
                    {p.status === 'dikonfirmasi' && <span className="faint" style={{ fontSize: 11.5 }}>menunggu admin…</span>}
                  </div></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>

        <div className="card card-pad">
          <div className="card-head"><div><h3>Riwayat Terakhir</h3></div></div>
          {!riwayat.length ? <EmptyState title="Belum ada riwayat" /> : (
            <div>{riwayat.map((p) => (
              <div key={p.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>{p.nomor}</span>
                  <StatusBadge status={p.status} />
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{p.supplier} · {fmtNum(p.jumlah)} L · {fmtDate(p.tanggal)}</div>
              </div>
            ))}</div>
          )}
        </div>
      </div>
    </div>
  );
}