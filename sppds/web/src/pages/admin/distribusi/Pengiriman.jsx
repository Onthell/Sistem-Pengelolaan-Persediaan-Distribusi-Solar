import { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useData, fmtNum, fmtDate, fmtDateTime, fmtListPlus } from '../../../hooks/useData';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';
import { useAuth } from '../../../context/AuthContext';
import { api } from '../../../api/client';
import { PageHead, Spinner, EmptyState, Alert } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import BuktiPreview from '../../../components/ui/BuktiPreview';
import { Icon } from '../../../components/ui/Icon';

function DetailRow({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 500 }}>{value ?? '-'}</div>
    </div>
  );
}

/** Modal detail pengiriman — dibuka lewat route /admin/pengiriman/:id */
export function PengirimanDetailModal({ id, onClose, onChanged }) {
  const { user } = useAuth();
  const { data: d, loading, error, refresh } = useData(`/api/pengiriman/${id}`, [id]);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const batalPengiriman = async () => {
    const alasan = window.prompt('Alasan pembatalan pengiriman (minimal 5 karakter):');
    if (alasan == null) return;
    if (alasan.trim().length < 5) { setMsg({ type: 'danger', text: 'Alasan minimal 5 karakter.' }); return; }
    setBusy(true); setMsg(null);
    try {
      await api.put(`/api/pengiriman/${id}/batal`, { alasan: alasan.trim() });
      setMsg({ type: 'success', text: 'Pengiriman berhasil dibatalkan.' });
      refresh();
      onChanged?.();
    } catch (err) {
      setMsg({ type: 'danger', text: err.message || 'Gagal membatalkan pengiriman.' });
    } finally { setBusy(false); }
  };

  const koreksiAdmin = async () => {
    const alasan = window.prompt('Alasan koreksi administratif (minimal 5 karakter):');
    if (alasan == null) return;
    if (alasan.trim().length < 5) { setMsg({ type: 'danger', text: 'Alasan minimal 5 karakter.' }); return; }
    setBusy(true); setMsg(null);
    try {
      await api.put(`/api/pengiriman/${id}/koreksi-admin`, { alasan: alasan.trim() });
      setMsg({ type: 'success', text: 'Koreksi administratif berhasil disimpan.' });
      refresh();
      onChanged?.();
    } catch (err) {
      setMsg({ type: 'danger', text: err.message || 'Gagal melakukan koreksi administratif.' });
    } finally { setBusy(false); }
  };

  return (
    <div className="modal-overlay open" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 660 }}>
        <div className="modal-head">
          <h4>Detail Pengiriman{d ? ` — ${d.spj_nomor || ''}` : ''}</h4>
          <button type="button" className="btn btn-ghost" onClick={onClose} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
        </div>
        <div className="modal-body">
          {msg && <Alert type={msg.type}>{msg.text}</Alert>}
          {loading ? <Spinner /> : error ? <Alert type="danger">{error}</Alert> : !d ? <EmptyState title="Pengiriman tidak ditemukan" /> : (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
                <StatusBadge status={d.status} />
                <span className="faint" style={{ fontSize: 12 }}>{d.is_self_pickup ? `Ambil sendiri · ${d.truk_plat || '—'}` : `${d.supir || '—'} · ${d.truk_plat || 'tanpa truk'}`}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px 16px', marginBottom: 14 }}>
                <DetailRow label="SPJ" value={d.spj_nomor ? <Link to={`/admin/spj/${d.spj_id}`} onClick={onClose} className="mono"><strong>{d.spj_nomor}</strong></Link> : '—'} />
                <DetailRow label="Tanggal Kirim" value={fmtDate(d.tanggal_pengiriman)} />
                <DetailRow label="Pelanggan" value={d.customer} />
                <DetailRow label="Lokasi" value={d.lokasi} />
                <DetailRow label="Jenis Solar" value={d.jenis_solar} />
                <DetailRow label="Volume Perintah" value={`${fmtNum(d.jumlah_perintah)} L`} />
                <DetailRow label="Volume Diterima" value={d.jumlah_diterima != null ? `${fmtNum(d.jumlah_diterima)} L` : '—'} />
                {d.selisih_volume != null && Number(d.selisih_volume) !== 0 ? (
                  <DetailRow label="Selisih Volume" value={`${Number(d.selisih_volume) > 0 ? '+' : ''}${fmtNum(d.selisih_volume)} L`} />
                ) : null}
                <DetailRow label="Alasan Selisih" value={d.selisih_alasan || '—'} />
                <DetailRow label="Waktu Berangkat" value={fmtDateTime(d.waktu_berangkat)} />
                <DetailRow label="Waktu Tiba" value={fmtDateTime(d.waktu_tiba)} />
                <DetailRow label="Catatan Supir" value={d.keterangan} />
              </div>
              <div className="card">
                <div className="card-head" style={{ padding: '10px 12px 0' }}><div><h3 style={{ fontSize: 13 }}>Bukti Serah Terima</h3></div></div>
                <div style={{ padding: '8px 12px 12px' }}>
                  {(d.bukti_tanda_terima || d.selisih_bukti_url) ? <BuktiPreview url={d.bukti_tanda_terima || d.selisih_bukti_url} label="Bukti Serah Terima" /> : <span className="faint" style={{ fontSize: 12 }}>Belum ada bukti diupload.</span>}
                </div>
              </div>
            </div>
          )}
          
        </div>
        <div className="modal-foot" style={{ gap: 8, justifyContent: 'space-between' }}>
          <div>
            {d && user?.role === 'admin' && d.status === 'belum_berangkat' && (
              <button type="button" className="btn btn-danger" disabled={busy} onClick={batalPengiriman}>{busy ? 'Memproses...' : 'Batalkan Pengiriman'}</button>
            )}
            {d && user?.role === 'admin' && ['dalam_perjalanan','tiba','selesai'].includes(d.status) && (
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={koreksiAdmin}>Koreksi Administratif</button>
            )}
          </div>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Tutup</button>
        </div>
      </div>
    </div>
  );
}

export default function PengirimanBerjalan() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const { data, loading, refresh } = useData(`/api/pengiriman?status=${status}`, [status]);

  const rows = data?.data || [];
  const { paged: pagedRows, pagerProps } = usePagination(rows, { perPage: 25, resetKey: status });

  return (
    <div>
      <PageHead title="Pengiriman Berjalan" subtitle="Status pengiriman dari jetty hingga serah terima ke pelanggan" />
      <div className="table-toolbar">
        <select className="select-filter" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Semua Status</option>
          <option value="belum_berangkat">Belum Berangkat</option>
          <option value="dalam_perjalanan">Dalam Perjalanan</option>
          <option value="tiba">Tiba</option>
          <option value="selesai">Selesai</option>
        </select>
        <div className="grow" />
        <span className="faint" style={{ fontSize: 12 }}>{rows.length} pengiriman</span>
      </div>

      {loading ? <Spinner /> : !rows.length ? <div className="card"><EmptyState title="Belum ada pengiriman" /></div> : (
        <div className="card">
          <div className="desktop-table">
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>SPJ</th><th>Pelanggan</th><th>Lokasi</th><th>Supir</th><th>Truk</th><th>Jenis</th><th>Perintah</th><th>Diterima</th><th>Status</th><th>Tiba</th></tr></thead>
              <tbody>{pagedRows.map((d) => (
                <tr key={d.id}>
                  <td><Link to={`/admin/pengiriman/${d.id}`}><strong className="mono">{d.spj_nomor}</strong></Link></td>
                  <td title={d.customer || ''}>{d.customer}</td>
                  <td title={d.lokasi || ''}>{d.lokasi || '-'}</td>
                  {(() => { const sp = fmtListPlus(d.is_self_pickup ? 'Ambil sendiri' : d.supir); return <td title={sp.title}>{sp.text}</td>; })()}
                  {(() => { const tp = fmtListPlus(d.truk_plat); return <td className="mono" title={tp.title}>{tp.text}</td>; })()}
                  <td title={d.jenis_solar || ''}>{d.jenis_solar || '-'}</td>
                  <td>{fmtNum(d.jumlah_perintah)} L</td>
                  <td>{d.jumlah_diterima !== null && d.jumlah_diterima !== undefined ? `${fmtNum(d.jumlah_diterima)} L` : '-'}</td>
                  <td><StatusBadge status={d.status} /></td>
                  <td>{d.waktu_tiba ? fmtDateTime(d.waktu_tiba) : '-'}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>
          <div className="mobile-cards">
            {pagedRows.map((d) => {
              const sp = fmtListPlus(d.is_self_pickup ? 'Ambil sendiri' : d.supir);
              const tp = fmtListPlus(d.truk_plat);
              return (
                <div key={d.id} className="mobile-card">
                  <div className="mobile-card-head">
                    <div style={{ minWidth: 0 }}>
                      <div className="mobile-card-title mono"><Link to={`/admin/pengiriman/${d.id}`} className="link-num" style={{ textDecoration:'underline' }}>{d.spj_nomor}</Link></div>
                      <div className="mobile-card-meta">{d.customer || '-'} ? {d.lokasi || '-'}</div>
                    </div>
                    <StatusBadge status={d.status} />
                  </div>
                  <div className="mobile-card-grid">
                    <div><div className="k">Supir</div><div className="v" title={sp.title}>{sp.text || '-'}</div></div>
                    <div><div className="k">Truk</div><div className="v mono" title={tp.title}>{tp.text || '-'}</div></div>
                    <div><div className="k">Perintah</div><div className="v">{fmtNum(d.jumlah_perintah)} L</div></div>
                    <div><div className="k">Diterima</div><div className="v">{d.jumlah_diterima !== null && d.jumlah_diterima !== undefined ? `${fmtNum(d.jumlah_diterima)} L` : '-'}</div></div>
                  </div>
                </div>
              );
            })}
          </div>
          <Pagination {...pagerProps} label="pengiriman" />
        </div>
      )}

      {id && <PengirimanDetailModal id={id} onClose={() => navigate('/admin/pengiriman')} onChanged={refresh} />}
    </div>
  );
}
