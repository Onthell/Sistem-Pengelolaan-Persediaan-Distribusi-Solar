import { useState } from 'react';
import { useData, fmtNum, fmtDateTime, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';

export default function SupirRiwayat() {
  const { data, loading } = useData('/api/pengiriman');
  const [detail, setDetail] = useState(null);
  const rows = (data?.data || []).filter((d) => ['selesai', 'dibatalkan'].includes(d.status)).slice(0, 30);
  const riwayatPager = usePagination(rows, { perPage: 25 });

  return (
    <div>
      <PageHead title="Riwayat Pengiriman" subtitle="Pengiriman selesai atau dibatalkan" />
      {loading ? <Spinner /> : !rows.length ? <div className="card"><EmptyState title="Belum ada riwayat pengiriman" /></div> : (
        <div className="card">
          <div className="desktop-table">
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>SPJ</th><th>Pelanggan</th><th>Tujuan</th><th>Perintah</th><th>Diterima</th><th>Selisih</th><th>Selesai</th><th>Status</th><th>Bukti</th></tr></thead>
              <tbody>{riwayatPager.paged.map((d) => (
                <tr key={d.id}>
                  <td><button type="button" className="link-num mono" onClick={() => setDetail(d)}>{d.spj_nomor}</button></td>
                  <td>{d.customer}</td>
                  <td title={d.lokasi || ''}>{d.lokasi || '-'}</td>
                  <td>{fmtNum(d.volume_dibawa ?? d.jumlah_perintah)} L</td>
                  <td>{d.jumlah_diterima != null ? `${fmtNum(d.jumlah_diterima)} L` : '-'}</td>
                  <td>{d.selisih_volume != null && Number(d.selisih_volume) !== 0 ? `${Number(d.selisih_volume) > 0 ? '+' : ''}${fmtNum(d.selisih_volume)} L` : '-'}</td>
                  <td>{fmtDateTime(d.completed_at)}</td>
                  <td><StatusBadge status={d.status} /></td>
                  <td>{d.bukti_tanda_terima ? <a className="badge badge-success" href={d.bukti_tanda_terima} target="_blank" rel="noreferrer">TT</a> : '-'}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>
          <div className="mobile-cards">
            {riwayatPager.paged.map((d) => (
              <div key={d.id} className="mobile-card">
                <div className="mobile-card-head">
                  <div style={{ minWidth: 0 }}>
                    <div className="mobile-card-title mono"><button type="button" className="link-num" onClick={() => setDetail(d)}>{d.spj_nomor}</button></div>
                    <div className="mobile-card-meta">{d.customer || '-'} ? {d.lokasi || '-'}</div>
                  </div>
                  <StatusBadge status={d.status} />
                </div>
                <div className="mobile-card-grid">
                  <div><div className="k">Perintah</div><div className="v">{fmtNum(d.volume_dibawa ?? d.jumlah_perintah)} L</div></div>
                  <div><div className="k">Diterima</div><div className="v">{d.jumlah_diterima != null ? `${fmtNum(d.jumlah_diterima)} L` : '-'}</div></div>
                  <div><div className="k">Selisih</div><div className="v">{d.selisih_volume != null && Number(d.selisih_volume) !== 0 ? `${Number(d.selisih_volume) > 0 ? '+' : ''}${fmtNum(d.selisih_volume)} L` : '-'}</div></div>
                  <div><div className="k">Selesai</div><div className="v">{fmtDateTime(d.completed_at)}</div></div>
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
              <h4>Detail SPJ — {detail.spj_nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12 }}><StatusBadge status={detail.status} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>SPJ</div><div className="mono">{detail.spj_nomor || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{detail.customer || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tujuan</div><div>{detail.lokasi || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Truk</div><div className="mono">{detail.truk_plat || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Volume Dibawa</div><div>{fmtNum(detail.volume_dibawa ?? detail.jumlah_perintah)} L</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah Diterima</div><div>{detail.jumlah_diterima != null ? fmtNum(detail.jumlah_diterima) + ' L' : '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Selisih</div><div>{detail.selisih_volume != null && Number(detail.selisih_volume) !== 0 ? `${Number(detail.selisih_volume) > 0 ? '+' : ''}${fmtNum(detail.selisih_volume)} L` : '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Selesai</div><div>{fmtDateTime(detail.completed_at)}</div></div>
              </div>
            </div>
            <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Tutup</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
