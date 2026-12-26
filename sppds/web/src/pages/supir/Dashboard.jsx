import { useState } from 'react';
import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, KpiCard, Spinner, EmptyState } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import { Link } from 'react-router-dom';

export default function SupirDashboard() {
  const { data, loading } = useData('/api/dashboard/supir');
  const [detail, setDetail] = useState(null);

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat dashboard" />;

  const spj = data.spj || [];

  return (
    <div>
      <PageHead title="Dashboard Supir" subtitle="SPJ yang ditugaskan kepada Anda" />
      <div className="grid grid-4 kpi-grid" style={{ marginBottom: 14 }}>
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
                <td><button type="button" className="link-num mono" onClick={() => setDetail(s)}>{s.nomor}</button></td>
                <td>{s.customer}</td><td>{s.tujuan || '—'}</td>
                <td className="mono">{s.truk}</td><td>{fmtNum(s.jumlah_perintah)} L</td><td>{fmtDate(s.tanggal_pengiriman)}</td>
                <td><StatusBadge status={s.status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      {detail && (
        <div className="modal-overlay open" onClick={() => setDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-head">
              <h4>Detail SPJ — {detail.nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12 }}><StatusBadge status={detail.status} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>Nomor SPJ</div><div className="mono">{detail.nomor || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{detail.customer || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tujuan</div><div>{detail.tujuan || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Truk</div><div className="mono">{detail.truk || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah</div><div>{fmtNum(detail.jumlah_perintah)} L</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal Kirim</div><div>{fmtDate(detail.tanggal_pengiriman)}</div></div>
              </div>
            </div>
            <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Tutup</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
