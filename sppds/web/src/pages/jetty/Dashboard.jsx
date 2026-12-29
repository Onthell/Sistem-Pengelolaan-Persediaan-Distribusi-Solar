import { useState } from 'react';
import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, KpiCard, Spinner, EmptyState } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';

export default function JettyDashboard() {
  const { data, loading } = useData('/api/dashboard/jetty');
  const [detail, setDetail] = useState(null);
  const antrian = data?.antrian || [];
  const antrianPager = usePagination(antrian, { perPage: 10 });

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Gagal memuat dashboard" />;

  const menunggu = antrian.filter((a) => a.status === 'menunggu').length;
  const proses = antrian.filter((a) => a.status === 'proses').length;
  const selesai = antrian.filter((a) => a.status === 'selesai').length;

  return (
    <div>
      <PageHead title="Dashboard Petugas Jetty" subtitle="Antrian loading solar di depo" />
      <div className="grid grid-4 kpi-grid" style={{ marginBottom: 14 }}>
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
            <tbody>{antrianPager.paged.map((a) => (
              <tr key={a.id}>
                <td><button type="button" className="link-num mono" onClick={() => setDetail(a)}>{a.spj_nomor}</button></td>
                <td>{a.customer}</td>
                <td className="mono">{a.tangki}</td><td>{fmtNum(a.volume_diminta)} L</td>
                <td>{fmtDate(a.tanggal_pengiriman)}</td><td><StatusBadge status={a.status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <Pagination {...antrianPager.pagerProps} perPageOptions={[10, 25, 50, 100]} label="antrian" />
      </div>

      {detail && (
        <div className="modal-overlay open" onClick={() => setDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-head">
              <h4>Detail SPJ — {detail.spj_nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12 }}><StatusBadge status={detail.status} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>SPJ</div><div className="mono">{detail.spj_nomor || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{detail.customer || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tangki</div><div className="mono">{detail.tangki || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Volume</div><div>{fmtNum(detail.volume_diminta)} L</div></div>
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
