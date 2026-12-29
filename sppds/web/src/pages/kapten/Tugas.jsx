import { useState } from 'react';
import { useData, useMutate, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import BuktiPreview from '../../components/ui/BuktiPreview';
import BuktiUpload from '../../components/ui/BuktiUpload';
import { api } from '../../api/client';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';

export default function KaptenTugas({ embedded = false }) {
  const { data, loading, refresh } = useData('/api/penerimaan');
  const { busy, run } = useMutate();
  const [alert, setAlert] = useState(null);
  const [detail, setDetail] = useState(null);
  const [uploadingBukti, setUploadingBukti] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [confirmForm, setConfirmForm] = useState({ bukti: '', keterangan: '' });
  const [confirmFileName, setConfirmFileName] = useState('');

  const tugas = (data?.data || []).filter((p) => ['menunggu', 'dikonfirmasi'].includes(p.status));
  const tugasPager = usePagination(tugas, { perPage: 25 });

  const openDetail = async (p) => {
    setDetail(p);
    try { const r = await api.get(`/api/penerimaan/${p.id}`); setDetail(r?.data || r); } catch (_) { /* pakai data ringkas */ }
  };

  const openConfirm = async (p) => {
    setAlert(null);
    setConfirmForm({ bukti: p.bukti_pembelian || '', keterangan: p.keterangan || '' });
    setConfirmFileName('');
    setConfirming(p);
    try {
      const r = await api.get(`/api/penerimaan/${p.id}`);
      const full = r?.data || r;
      setConfirming(full);
      setConfirmForm((f) => ({ ...f, bukti: full?.bukti_pembelian || f.bukti, keterangan: full?.keterangan || f.keterangan }));
    } catch (_) { /* pakai data ringkas */ }
  };

  const uploadBuktiFile = async (file, onDone) => {
    if (!file) return;
    setUploadingBukti(true);
    try {
      const up = await api.upload('/api/upload', file);
      onDone(up.url, file.name);
    } catch (e) { setAlert({ type: 'danger', msg: e.message }); }
    finally { setUploadingBukti(false); }
  };

  const submitKonfirmasi = async (e) => {
    e.preventDefault();
    if (!confirming) return;
    if (!confirmForm.bukti) { setAlert({ type: 'danger', msg: 'Bukti penerimaan/pembelian wajib diupload sebelum konfirmasi.' }); return; }
    try {
      await run('put', `/api/penerimaan/${confirming.id}/konfirmasi`, {
        bukti: confirmForm.bukti,
        keterangan: confirmForm.keterangan || null,
      });
      setAlert({ type: 'success', msg: `Penerimaan ${confirming.nomor} dikonfirmasi.` });
      setConfirming(null);
      refresh();
    } catch (e2) { setAlert({ type: 'danger', msg: e2.message }); }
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
      {!embedded && <PageHead title="Penerimaan Tugas" subtitle="Daftar penerimaan solar yang harus Anda konfirmasi" />}
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}
      {loading ? <Spinner /> : !tugas.length ? <div className="card"><EmptyState title="Tidak ada tugas" desc="Semua penerimaan sudah ditangani atau belum ada penugasan." /></div> : (
        <div className="card">
          <div className="desktop-table">
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>Nomor</th><th>Tanggal</th><th>Supplier</th><th>Jenis</th><th>Tangki</th><th>Jumlah</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>{tugasPager.paged.map((p) => (
                <tr key={p.id}>
                  <td><button type="button" className="link-num mono" onClick={() => openDetail(p)}>{p.nomor}</button></td><td>{fmtDate(p.tanggal)}</td><td>{p.supplier}</td>
                  <td>{p.jenis_solar}</td><td className="mono">{p.tangki}</td><td>{fmtNum(p.jumlah)} L</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td><div className="td-actions">{p.status === 'menunggu' &&
                    <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => openConfirm(p)}><Icon name="check" size={12} />Konfirmasi</button>}
                  </div></td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>
          <div className="mobile-cards">
            {tugasPager.paged.map((p) => (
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
                  <div><div className="k">Tangki</div><div className="v mono">{p.tangki || '-'}</div></div>
                </div>
                {p.status === 'menunggu' && <div style={{ marginTop: 10 }}><button className="btn btn-primary btn-sm" disabled={busy} onClick={() => openConfirm(p)}><Icon name="check" size={12} />Konfirmasi</button></div>}
              </div>
            ))}
          </div>
          <Pagination {...tugasPager.pagerProps} label="tugas" />
        </div>
      )}

      {confirming && (
        <div className="modal-overlay open" onClick={() => !busy && !uploadingBukti && setConfirming(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-head">
              <h4>Konfirmasi Penerimaan — {confirming.nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => !busy && !uploadingBukti && setConfirming(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <form onSubmit={submitKonfirmasi}>
              <div className="modal-body">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px', marginBottom: 14 }}>
                  <div><div className="faint" style={{ fontSize: 11 }}>Supplier</div><div>{confirming.supplier || confirming.supplier_nama || '—'}</div></div>
                  <div><div className="faint" style={{ fontSize: 11 }}>Jumlah</div><div>{fmtNum(confirming.jumlah)} L</div></div>
                </div>
                <div className="field" style={{ marginBottom: 12 }}>
                  <label>Bukti Penerimaan/Pembelian <span style={{ color: 'var(--danger)' }}>*</span></label>
                  {confirmForm.bukti ? (
                    <div style={{ marginBottom: 8 }}><a href={confirmForm.bukti} target="_blank" rel="noreferrer">Lihat bukti yang diupload</a></div>
                  ) : <div className="faint" style={{ marginBottom: 8 }}>Belum ada bukti. Upload dulu sebelum konfirmasi.</div>}
                  <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                    {uploadingBukti ? 'Mengunggah…' : (confirmForm.bukti ? 'Ganti Bukti' : 'Upload Bukti')}
                    <input type="file" accept="image/*,application/pdf" style={{ display: 'none' }} disabled={uploadingBukti || busy}
                      onChange={(e) => uploadBuktiFile(e.target.files?.[0], (url, name) => { setConfirmForm((f) => ({ ...f, bukti: url })); setConfirmFileName(name); })} />
                  </label>
                  {confirmFileName ? <span className="faint" style={{ marginLeft: 8, fontSize: 12 }}>{confirmFileName}</span> : null}
                </div>
                <div className="field">
                  <label>Keterangan (opsional)</label>
                  <textarea value={confirmForm.keterangan} onChange={(e) => setConfirmForm((f) => ({ ...f, keterangan: e.target.value }))} placeholder="Catatan tambahan (opsional)" />
                </div>
              </div>
              <div className="modal-foot">
                <button type="button" className="btn btn-secondary" onClick={() => !busy && !uploadingBukti && setConfirming(null)}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={busy || uploadingBukti || !confirmForm.bukti}><Icon name="check" size={14} />Konfirmasi</button>
              </div>
            </form>
          </div>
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
