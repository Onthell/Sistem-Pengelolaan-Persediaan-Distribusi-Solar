import { useState } from 'react';
import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';

export default function JettyRiwayat() {
  const { data, loading } = useData('/api/loading');
  const [detail, setDetail] = useState(null);
  const selesai = (data?.data || []).filter((l) => l.status === 'selesai').slice(0, 20);
  const riwayatPager = usePagination(selesai, { perPage: 25 });

  return (
    <div>
      <PageHead title="Riwayat Loading" subtitle="Loading yang sudah selesai — stok keluar tercatat" />
      {loading ? <Spinner /> : !selesai.length ? <div className="card"><EmptyState title="Belum ada loading selesai" /></div> : (
        <div className="card">
          <div className="desktop-table">
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>SPJ</th><th>Pelanggan</th><th>Tangki</th><th>Diminta</th><th>Aktual</th><th>Truk</th><th>Selesai</th><th>Status</th></tr></thead>
              <tbody>{riwayatPager.paged.map((l) => (
                <tr key={l.id}>
                  <td><button type="button" className="link-num mono" onClick={() => setDetail(l)}>{l.spj_nomor}</button></td>
                  <td>{l.customer}</td>
                  <td className="mono">{l.tangki}</td><td>{fmtNum(l.volume_diminta)} L</td>
                  <td>{fmtNum(l.volume_aktual)} L</td><td className="mono">{l.loading_truk_plat || l.truk_plat || (l.is_self_pickup ? 'Ambil sendiri' : '-')}</td>
                  <td>{fmtDate(l.completed_at)}</td><td><StatusBadge status={l.status} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>
          <div className="mobile-cards">
            {riwayatPager.paged.map((l) => (
              <div key={l.id} className="mobile-card">
                <div className="mobile-card-head">
                  <div style={{ minWidth: 0 }}>
                    <div className="mobile-card-title mono"><button type="button" className="link-num" onClick={() => setDetail(l)}>{l.spj_nomor}</button></div>
                    <div className="mobile-card-meta">{l.customer || '-'} ? {l.tangki || '-'}</div>
                  </div>
                  <StatusBadge status={l.status} />
                </div>
                <div className="mobile-card-grid">
                  <div><div className="k">Diminta</div><div className="v">{fmtNum(l.volume_diminta)} L</div></div>
                  <div><div className="k">Aktual</div><div className="v">{fmtNum(l.volume_aktual)} L</div></div>
                  <div><div className="k">Truk</div><div className="v mono">{l.loading_truk_plat || l.truk_plat || (l.is_self_pickup ? 'Ambil sendiri' : '-')}</div></div>
                  <div><div className="k">Selesai</div><div className="v">{fmtDate(l.completed_at)}</div></div>
                </div>
              </div>
            ))}
          </div>
          <Pagination {...riwayatPager.pagerProps} label="riwayat" />
        </div>
      )}

      {detail && (
        <div className="modal-overlay open" onClick={() => setDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="modal-head">
              <h4>Detail Loading — {detail.spj_nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12 }}><StatusBadge status={detail.status} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>SPJ</div><div className="mono">{detail.spj_nomor || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{detail.customer || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tangki</div><div className="mono">{detail.tangki || '—'} · {detail.jenis_solar || ''}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Truk</div><div className="mono">{detail.loading_truk_plat || detail.truk_plat || (detail.is_self_pickup ? 'Ambil sendiri' : '—')}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Volume Diminta</div><div>{fmtNum(detail.volume_diminta)} L</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Volume Aktual</div><div>{detail.volume_aktual ? fmtNum(detail.volume_aktual) + ' L' : '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Selesai</div><div>{fmtDate(detail.completed_at)}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Petugas</div><div>{detail.jetty_user || '—'}</div></div>
              </div>
            </div>
            <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Tutup</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
