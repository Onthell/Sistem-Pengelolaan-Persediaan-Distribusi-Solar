import { useState } from 'react';
import { useData, useMutate, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import { usePerm } from '../../context/PermContext';
import { api } from '../../api/client';

export default function JettyAntrian() {
  const { data, loading, refresh } = useData('/api/loading?status=');
  const { data: settings } = useData('/api/settings');
  const { busy, run } = useMutate();
  const { perm } = usePerm();
  const canEdit = perm('antrian', 'edit');
  const [alert, setAlert] = useState(null);
  const [finishing, setFinishing] = useState(null);
  const [form, setForm] = useState({ volume_aktual: '', nomor_segel_atas: '', nomor_segel_bawah: '', temperatur: '', density: '', flashpoint: '', water_content: '', selisih_alasan: '', selisih_bukti_url: '', bukti_url: '' });

  const rows = (data?.data || []).filter((l) => l.status !== 'selesai');

  const mulai = async (l) => {
    try { await run('put', `/api/loading/${l.id}/mulai`); setAlert({ type: 'success', msg: 'Loading dimulai.' }); refresh(); }
    catch (e) { setAlert({ type: 'danger', msg: e.message }); }
  };

  const selesai = async (e) => {
    e.preventDefault();
    try {
      await run('put', `/api/loading/${finishing.id}/selesai`, { ...form, volume_aktual: Number(form.volume_aktual) });
      setFinishing(null); setAlert({ type: 'success', msg: `Loading selesai — stok tangki berkurang & pengiriman berangkat.` }); refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  return (
    <div>
      <PageHead title="Antrian Loading" subtitle="Mulai dan selesaikan loading — stok keluar hanya saat loading selesai" />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}
      {loading ? <Spinner /> : !rows.length ? <div className="card"><EmptyState title="Tidak ada antrian aktif" /></div> : (
        <div className="grid grid-2">
          {rows.map((l) => (
            <div key={l.id} className="card card-pad">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <div>
                  <div className="mono" style={{ fontWeight: 700, fontSize: 14 }}>{l.spj_nomor}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{l.customer}</div>
                </div>
                <StatusBadge status={l.status} />
              </div>
              <div className="stat-row"><span className="k">Tangki</span><strong className="mono">{l.tangki} · {l.jenis_solar}</strong></div>
              <div className="stat-row"><span className="k">Volume Diminta</span><strong>{fmtNum(l.volume_diminta)} L</strong></div>
              <div className="stat-row"><span className="k">Truk</span><strong className="mono">{l.loading_truk_plat || l.truk_plat || (l.is_self_pickup ? 'Ambil sendiri' : '—')}</strong></div>
              <div className="stat-row"><span className="k">Tanggal Kirim</span><strong>{fmtDate(l.tanggal_pengiriman)}</strong></div>
              <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
                {!canEdit ? <span className="faint" style={{ fontSize: 12 }}>Aksi loading dibatasi oleh administrator.</span> : (
                  <>
                    {l.status === 'menunggu' && <button className="btn btn-primary" disabled={busy} onClick={() => mulai(l)}><Icon name="play" size={14} />Mulai Loading</button>}
                    {l.status === 'proses' && <button className="btn btn-success" disabled={busy} onClick={() => { setFinishing(l); setForm({ volume_aktual: String(l.volume_diminta ?? ''), nomor_segel_atas: '', nomor_segel_bawah: '', temperatur: '', density: '', flashpoint: '', water_content: '', selisih_alasan: '', selisih_bukti_url: '', bukti_url: '' }); setAlert(null); }}><Icon name="check" size={14} />Selesaikan Loading</button>}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {finishing && (
        <div className="modal-overlay open" onClick={() => setFinishing(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 600 }}>
            <form className="modal-body" onSubmit={selesai}>
              <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                <h4>Selesaikan Loading — {finishing.spj_nomor}</h4>
                <button type="button" className="btn btn-ghost" onClick={() => setFinishing(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              <div className="alert alert-info" style={{ marginBottom: 14 }}>Stok tangki <strong>{finishing.tangki}</strong> akan berkurang otomatis sesuai volume aktual. Pastikan pompa sudah berhenti dan segel terpasang.</div>
              {(() => {
                const diminta = Number(finishing.volume_diminta || 0);
                const aktual = Number(form.volume_aktual || 0);
                const selisih = form.volume_aktual === '' ? null : +(aktual - diminta).toFixed(2);
                const perlu = selisih !== null && Math.abs(selisih) > 0.0001;
                return (
                  <>
                    <div className="form-grid">
                      <div className="span-2"><div className="field"><label>Volume Aktual (L) <span className="req">*</span></label><input type="number" value={form.volume_aktual} onChange={(e) => setForm({ ...form, volume_aktual: e.target.value })} required placeholder={`diminta: ${finishing.volume_diminta}`} /></div></div>
                      {selisih !== null && (
                        <div className="span-2">
                          <div className={`alert ${perlu ? 'alert-warning' : 'alert-success'}`} style={{ marginBottom: 0 }}>
                            Selisih: <strong>{selisih > 0 ? '+' : ''}{fmtNum(selisih)} L</strong> {perlu ? `— ditandai perlu penjelasan bila melewati toleransi.${String(settings?.selisih_wajib_bukti ?? '0') !== '0' ? ' Bukti wajib oleh pengaturan (tetap bisa disimpan).' : ''}` : '— sesuai.'}
                          </div>
                        </div>
                      )}
                      {perlu && (
                        <>
                          <div className="span-2"><div className="field"><label>Alasan Selisih {selisih !== null && Math.abs(selisih) > 0.0001 ? '(isi jika perlu penjelasan)' : ''}</label><textarea value={form.selisih_alasan} onChange={(e) => setForm({ ...form, selisih_alasan: e.target.value })} placeholder="Jelaskan penyebab selisih volume" /></div></div>
                          <div className="span-2"><div className="field"><label>{String(settings?.selisih_wajib_bukti ?? '0') !== '0' ? 'Bukti Selisih (wajib oleh pengaturan)' : 'Bukti Selisih (opsional)'}</label>
                            <input type="file" accept="image/*,.pdf" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const r = await api.upload('/api/upload', f); setForm((p) => ({ ...p, selisih_bukti_url: r.url })); } catch (err) { setAlert({ type: 'danger', msg: err.message }); } }} />
                            {form.selisih_bukti_url && <div style={{ marginTop: 4 }}><a href={form.selisih_bukti_url} target="_blank" rel="noreferrer">✓ Bukti terlampir</a></div>}
                          </div></div>
                        </>
                      )}
                      <div className="span-2"><div className="field"><label>Bukti Serah Terima / Loading {finishing?.is_self_pickup ? '(disarankan untuk self-pickup)' : '(opsional)'}</label>
                        <input type="file" accept="image/*,.pdf" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const r = await api.upload('/api/upload', f); setForm((p) => ({ ...p, bukti_url: r.url })); } catch (err) { setAlert({ type: 'danger', msg: err.message }); } }} />
                        {form.bukti_url && <div style={{ marginTop: 4 }}><a href={form.bukti_url} target="_blank" rel="noreferrer">✓ Bukti terlampir</a></div>}
                      </div></div>
                      <div className="field"><label>Nomor Segel Atas</label><input value={form.nomor_segel_atas} onChange={(e) => setForm({ ...form, nomor_segel_atas: e.target.value })} /></div>
                      <div className="field"><label>Nomor Segel Bawah</label><input value={form.nomor_segel_bawah} onChange={(e) => setForm({ ...form, nomor_segel_bawah: e.target.value })} /></div>
                      <div className="field"><label>Temperatur (°C)</label><input type="number" step="any" value={form.temperatur} onChange={(e) => setForm({ ...form, temperatur: e.target.value })} /></div>
                      <div className="field"><label>Density (kg/L)</label><input type="number" step="any" value={form.density} onChange={(e) => setForm({ ...form, density: e.target.value })} /></div>
                      <div className="field"><label>Flash Point</label><input value={form.flashpoint} onChange={(e) => setForm({ ...form, flashpoint: e.target.value })} /></div>
                      <div className="field"><label>Water Content (%)</label><input type="number" step="any" value={form.water_content} onChange={(e) => setForm({ ...form, water_content: e.target.value })} /></div>
                    </div>
                  </>
                );
              })()}
              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setFinishing(null)}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Memproses…' : 'Selesaikan'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}