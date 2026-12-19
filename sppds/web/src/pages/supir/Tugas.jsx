import { useState } from 'react';
import { useData, useMutate, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import { api } from '../../api/client';
import BuktiUpload from '../../components/ui/BuktiUpload';
import BuktiPreview from '../../components/ui/BuktiPreview';

export default function SupirTugas() {
  const { data, loading, refresh } = useData('/api/pengiriman');
  const { data: settings } = useData('/api/settings');
  const { busy, run } = useMutate();
  const [alert, setAlert] = useState(null);
  const [detail, setDetail] = useState(null);
  const [spjDetail, setSpjDetail] = useState(null);
  const [tibaForm, setTibaForm] = useState({ jumlah_diterima: '', selisih_alasan: '', selisih_bukti_url: '' });
  const [uploading, setUploading] = useState(false);

  const rows = (data?.data || []).filter((d) => !['selesai', 'dibatalkan'].includes(d.status));

  const konfirmasiTiba = async (e) => {
    e.preventDefault();
    try {
      await run('put', `/api/pengiriman/${detail.id}/konfirmasi-tiba`, {
        jumlah_diterima: Number(tibaForm.jumlah_diterima),
        selisih_alasan: tibaForm.selisih_alasan || null,
        selisih_bukti_url: tibaForm.selisih_bukti_url || null,
      });
      setAlert({ type: 'success', msg: 'Konfirmasi tiba berhasil.' }); setDetail(null); refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const uploadBukti = async (field, file) => {
    if (!file) return;
    setUploading(true);
    try {
      const r = await api.upload('/api/upload', file);
      await run('put', `/api/pengiriman/${detail.id}/bukti`, { [field]: r.url });
      setAlert({ type: 'success', msg: `Bukti ${field.replace('_', ' ')} diupload.` });
      setDetail((d) => (d ? { ...d, [field]: r.url } : d));
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); } finally { setUploading(false); }
  };

  const berangkat = async (d) => {
    if (!confirm(`Konfirmasi keberangkatan untuk SPJ ${d.spj_nomor}?`)) return;
    try {
      await run('put', `/api/pengiriman/${d.id}/berangkat`);
      setAlert({ type: 'success', msg: 'Keberangkatan dikonfirmasi. Status menjadi dalam perjalanan.' }); refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const selesai = async () => {
    try {
      await run('put', `/api/pengiriman/${detail.id}/selesai`);
      setAlert({ type: 'success', msg: 'Pengiriman selesai — SPJ & permintaan tuntas.' }); setDetail(null); refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  return (
    <div>
      <PageHead title="Tugas Pengiriman" subtitle="Konfirmasi berangkat → tiba → upload bukti → selesaikan pengiriman" />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}
      {loading ? <Spinner /> : !rows.length ? <div className="card"><EmptyState title="Tidak ada pengiriman aktif" /></div> : (
        <div className="grid grid-2">
          {rows.map((d) => (
            <div key={d.id} className="card card-pad">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <button type="button" className="link-num mono" style={{ fontSize: 14 }} onClick={() => setSpjDetail(d)}>{d.spj_nomor}</button>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{d.customer} · {d.lokasi || ''}</div>
                </div>
                <StatusBadge status={d.status} />
              </div>
              <div className="stat-row"><span className="k">Perintah</span><strong>{fmtNum(d.volume_dibawa ?? d.jumlah_perintah)} L</strong></div>
              <div className="stat-row"><span className="k">Diterima</span><strong>{d.jumlah_diterima !== null && d.jumlah_diterima !== undefined ? `${fmtNum(d.jumlah_diterima)} L` : '—'}</strong></div>
              <div className="stat-row"><span className="k">Truk</span><strong className="mono">{d.truk_plat}</strong></div>
              {d.bukti_tanda_terima && <div className="stat-row"><span className="k">Bukti Tanda Terima</span><BuktiPreview url={d.bukti_tanda_terima} label="Bukti Tanda Terima" /></div>}
              <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
                {d.status === 'belum_berangkat' && <button className="btn btn-primary" disabled={busy} onClick={() => berangkat(d)}><Icon name="play" size={14} />Konfirmasi Berangkat</button>}
                {d.status === 'dalam_perjalanan' && <button className="btn btn-primary" onClick={() => { setDetail(d); setTibaForm({ jumlah_diterima: d.volume_dibawa ?? d.jumlah_perintah, selisih_alasan: '', selisih_bukti_url: '' }); setAlert(null); }}><Icon name="check" size={14} />Konfirmasi Tiba</button>}
                {(d.status === 'tiba') && <button className="btn btn-secondary" onClick={() => { setDetail(d); setAlert(null); }}><Icon name="eye" size={14} />Upload Bukti & Selesai</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {detail && detail.status === 'dalam_perjalanan' && (
        <div className="modal-overlay open" onClick={() => setDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <form className="modal-body" onSubmit={konfirmasiTiba}>
              <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                <h4>Konfirmasi Tiba — {detail.spj_nomor}</h4>
                <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              {(() => {
                const acuan = Number(detail.volume_dibawa ?? detail.jumlah_perintah ?? 0);
                const diterima = Number(tibaForm.jumlah_diterima || 0);
                const selisih = tibaForm.jumlah_diterima === '' ? null : +(diterima - acuan).toFixed(2);
                const perlu = selisih !== null && Math.abs(selisih) > 0.0001;
                return (
                  <>
                    <div className="field"><label>Jumlah Diterima (L) <span className="req">*</span></label>
                      <input type="number" value={tibaForm.jumlah_diterima} onChange={(e) => setTibaForm({ ...tibaForm, jumlah_diterima: e.target.value })} required /></div>
                    {selisih !== null && (
                      <div className={`alert ${perlu ? 'alert-warning' : 'alert-success'}`} style={{ marginBottom: 12 }}>
                        Selisih vs volume dibawa ({fmtNum(acuan)} L): <strong>{selisih > 0 ? '+' : ''}{fmtNum(selisih)} L</strong> {perlu ? `— ditandai perlu penjelasan bila melewati toleransi.${String(settings?.selisih_wajib_bukti ?? '0') !== '0' ? ' Bukti wajib oleh pengaturan (tetap bisa disimpan).' : ''}` : '— sesuai.'}
                      </div>
                    )}
                    {perlu && (
                      <>
                        <div className="field"><label>Alasan Selisih</label><textarea value={tibaForm.selisih_alasan} onChange={(e) => setTibaForm({ ...tibaForm, selisih_alasan: e.target.value })} placeholder="Jelaskan penyebab selisih volume" /></div>
                        <div className="field">
                          <BuktiUpload
                            label={String(settings?.selisih_wajib_bukti ?? '0') !== '0' ? 'Bukti Selisih (wajib oleh pengaturan)' : 'Bukti Selisih (opsional)'}
                            value={tibaForm.selisih_bukti_url || ''}
                            accept="image/*,.pdf,application/pdf"
                            allowClear={true}
                            onChange={(url) => setTibaForm((p) => ({ ...p, selisih_bukti_url: url }))}
                          />
                        </div>
                      </>
                    )}
                  </>
                );
              })()}
              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Konfirmasi'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detail && detail.status === 'tiba' && (
        <div className="modal-overlay open" onClick={() => setDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="modal-body">
              <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                <h4>Upload Bukti & Selesai — {detail.spj_nomor}</h4>
                <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <BuktiUpload
                  label="Tanda Terima"
                  value={detail.bukti_tanda_terima || ''}
                  accept="image/*,.pdf,application/pdf"
                  disabled={!!detail.bukti_tanda_terima}
                  onChange={async (url) => {
                    if (!url) return;
                    try {
                      await api.put(`/api/pengiriman/${detail.id}/bukti`, { bukti_tanda_terima: url });
                      const r = await api.get(`/api/pengiriman/${detail.id}`);
                      setDetail(r);
                      refresh();
                    } catch (e) { alert(e.message || 'Gagal menyimpan bukti.'); }
                  }}
                />
              </div>
              <div className="alert alert-info" style={{ marginTop: 12 }}>Jumlah diterima: <strong>{fmtNum(detail.jumlah_diterima)} L</strong>. Upload bukti tanda terima untuk menyelesaikan pengiriman.</div>
              {detail.selisih_volume != null && Number(detail.selisih_volume) !== 0 && (
                <div className={`alert ${detail.selisih_status === 'normal' ? 'alert-success' : 'alert-warning'}`} style={{ marginTop: 10 }}>
                  Selisih: <strong>{Number(detail.selisih_volume) > 0 ? '+' : ''}{fmtNum(detail.selisih_volume)} L</strong>
                  {detail.selisih_status ? <span style={{ marginLeft: 8 }}>({detail.selisih_status})</span> : null}
                  {detail.selisih_alasan ? <div style={{ marginTop: 4 }}>Alasan: {detail.selisih_alasan}</div> : null}
                </div>
              )}
              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Tutup</button>
                <button className="btn btn-success" disabled={busy || uploading || !detail.bukti_tanda_terima} onClick={selesai}>
                  <Icon name="check" size={14} />Selesaikan Pengiriman
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {spjDetail && !detail && (
        <div className="modal-overlay open" onClick={() => setSpjDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="modal-head">
              <h4>Detail SPJ � {spjDetail.spj_nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setSpjDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12 }}><StatusBadge status={spjDetail.status} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>SPJ</div><div className="mono">{spjDetail.spj_nomor || '�'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{spjDetail.customer || '�'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Lokasi/Tujuan</div><div>{spjDetail.lokasi || '�'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Truk</div><div className="mono">{spjDetail.truk_plat || '�'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Volume Dibawa</div><div>{fmtNum(spjDetail.volume_dibawa ?? spjDetail.jumlah_perintah)} L</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah Diterima</div><div>{spjDetail.jumlah_diterima != null ? fmtNum(spjDetail.jumlah_diterima) + ' L' : '�'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal Kirim</div><div>{fmtDate(spjDetail.tanggal_pengiriman)}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Supir</div><div>{spjDetail.supir || '�'}</div></div>
              </div>
            </div>
            <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={() => setSpjDetail(null)}>Tutup</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
