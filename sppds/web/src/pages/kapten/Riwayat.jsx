import { useState } from 'react';
import { useData, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import BuktiPreview from '../../components/ui/BuktiPreview';
import BuktiUpload from '../../components/ui/BuktiUpload';
import { api } from '../../api/client';
import { useMutate } from '../../hooks/useData';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';

export default function KaptenRiwayat() {
  const { data, loading, refresh } = useData('/api/penerimaan');
  const { run } = useMutate();
  const [detail, setDetail] = useState(null);
  const [alert, setAlert] = useState(null);
  const [uploadingBukti, setUploadingBukti] = useState(false);
  const riwayat = (data?.data || []).filter((p) => ['tervalidasi', 'ditolak'].includes(p.status));
  const riwayatPager = usePagination(riwayat, { perPage: 25 });

  const openDetail = async (p) => {
    setDetail(p);
    try { const r = await api.get(`/api/penerimaan/${p.id}`); setDetail(r?.data || r); } catch (_) { /* pakai data ringkas */ }
  };

  const uploadBukti = async (file) => {
    if (!file || !detail) return;
    setUploadingBukti(true);
    try {
      const up = await api.upload('/api/upload', file);
      const saved = await run('put', `/api/penerimaan/${detail.id}/bukti`, { bukti: up.url });
      setDetail((d) => ({ ...(d || {}), ...(saved?.data || saved || {}), bukti_pembelian: up.url }));
      setAlert({ type: 'success', msg: 'Bukti pembelian berhasil diupload.' });
      refresh();
    } catch (e) { setAlert({ type: 'danger', msg: e.message }); }
    finally { setUploadingBukti(false); }
  };

  return (
    <div>
      <PageHead title="Riwayat Penerimaan" subtitle="Penerimaan yang sudah divalidasi admin atau ditolak" />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}
      {loading ? <Spinner /> : !riwayat.length ? <div className="card"><EmptyState title="Belum ada riwayat" /></div> : (
        <div className="card">
          <div className="desktop-table">
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>Nomor</th><th>Tanggal</th><th>Supplier</th><th>Jenis</th><th>Tangki</th><th>Jumlah</th><th>Status</th><th>Keterangan</th></tr></thead>
              <tbody>{riwayatPager.paged.map((p) => (
                <tr key={p.id}>
                  <td><button type="button" className="link-num mono" onClick={() => openDetail(p)}>{p.nomor}</button></td><td>{fmtDate(p.tanggal)}</td><td>{p.supplier}</td>
                  <td>{p.jenis_solar}</td><td className="mono">{p.tangki}</td><td>{fmtNum(p.jumlah)} L</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td style={{ maxWidth: 220, whiteSpace: 'normal' }}>{p.keterangan || '-'}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>
          <div className="mobile-cards">
            {riwayatPager.paged.map((p) => (
              <div key={p.id} className="mobile-card">
                <div className="mobile-card-head">
                  <div style={{ minWidth: 0 }}>
                    <div className="mobile-card-title mono"><button type="button" className="link-num" onClick={() => openDetail(p)}>{p.nomor}</button></div>
                    <div className="mobile-card-meta">{fmtDate(p.tanggal)} ? {p.supplier || '-'}</div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <div className="mobile-card-grid">
                  <div><div className="k">Jenis</div><div className="v">{p.jenis_solar || '-'}</div></div>
                  <div><div className="k">Jumlah</div><div className="v">{fmtNum(p.jumlah)} L</div></div>
                  <div><div className="k">Tangki</div><div className="v mono">{p.tangki || '-'}</div></div>
                  <div><div className="k">Keterangan</div><div className="v">{p.keterangan || '-'}</div></div>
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
              <h4>Detail Penerimaan — {detail.nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12 }}><StatusBadge status={detail.status} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>Nomor</div><div className="mono">{detail.nomor || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal</div><div>{fmtDate(detail.tanggal)}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Supplier</div><div>{detail.supplier || detail.supplier_nama || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jenis Solar</div><div>{detail.jenis_solar || detail.jenis_solar_nama || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tangki</div><div className="mono">{detail.tangki || detail.tangki_nama || detail.tangki_kode || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah</div><div>{fmtNum(detail.jumlah)} L</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Nomor Dokumen</div><div>{detail.nomor_dokumen || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Status</div><div>{detail.status || '—'}</div></div>
                <div className="span-2"><div className="faint" style={{ fontSize: 11 }}>Keterangan</div><div>{detail.keterangan || '—'}</div></div>
                <div className="span-2">
                  <BuktiUpload
                    label="Bukti Pembelian"
                    value={detail.bukti_pembelian || ''}
                    disabled={['valid', 'tervalidasi', 'ditolak', 'dibatalkan'].includes(detail?.status)}
                    onChange={async (url) => {
                      try {
                        await api.put(`/api/penerimaan/${detail.id}/bukti`, { bukti: url });
                        setDetail((d) => ({ ...(d || {}), bukti_pembelian: url || null }));
                        refresh();
                      } catch (e) { alert(e.message || 'Gagal menyimpan bukti.'); }
                    }}
                  />
                </div>
              </div>
            </div>
            <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Tutup</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
