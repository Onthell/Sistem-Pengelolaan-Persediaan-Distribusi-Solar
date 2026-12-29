import { useState } from 'react';
import { useData, useMutate, fmtNum, fmtDate, fmtDateTime, fmtListPlus } from '../../../hooks/useData';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';
import { PageHead, Spinner, EmptyState, Alert } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import Timeline from '../../../components/ui/Timeline';
import { Icon } from '../../../components/ui/Icon';

export default function MonitoringLoading() {
  const { data, loading, refresh } = useData('/api/loading');
  const { data: tangkiData } = useData('/api/master/tangki');
  const { busy, run } = useMutate();
  const [alert, setAlert] = useState(null);
  const [show, setShow] = useState(false);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState({ spj_id: '', tangki_id: '', truk_id: '', volume_diminta: '' });
  const { data: spjData } = useData('/api/spj');

  const rows = data?.data || [];
  const { paged: pagedRows, pagerProps } = usePagination(rows, { perPage: 25 });
  const tangki = tangkiData?.data || [];
  const spjs = (spjData?.data || []).filter((s) => ['dijadwalkan', 'menunggu_loading', 'loading'].includes(s.status));

  const allSpjRows = spjData?.data || [];
  const queuedSpj = allSpjRows.filter((s) => {
    if (s.status === 'dijadwalkan') return true;
    if (!['menunggu_loading', 'loading'].includes(s.status)) return false;
    const list = Array.isArray(s.truk_list) ? s.truk_list : [];
    if (list.length <= 1) return false;
    const loaded = new Set(rows.filter((l) => l.spj_id === s.id && ['menunggu', 'proses', 'selesai'].includes(l.status)).map((l) => l.truk_id).filter(Boolean));
    return list.some((t) => !loaded.has(t.truk_id));
  });
  const selectedSpj = allSpjRows.find((s) => s.id === form.spj_id);
  const trukList = Array.isArray(selectedSpj?.truk_list) ? selectedSpj.truk_list : [];
  const isMultiTruck = trukList.length > 1;
  const loadedTrukIds = new Set(rows.filter((l) => l.spj_id === form.spj_id && ['menunggu', 'proses', 'selesai'].includes(l.status)).map((l) => l.truk_id).filter(Boolean));

  const batalLoading = async (l) => {
    const alasan = prompt('Alasan pembatalan/reversal loading (wajib, min 5 karakter):');
    if (!alasan || alasan.trim().length < 5) return;
    if (!confirm('Batalkan loading ini? Stok tangki akan dikembalikan dan pengiriman (jika belum berangkat) dibatalkan.')) return;
    try {
      await run('put', `/api/loading/${l.id}/batal`, { alasan: alasan.trim() });
      setAlert({ type: 'success', msg: 'Loading dibatalkan dan stok direversal.' });
      setDetail(null);
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };
  const availableTruks = trukList.filter((t) => !loadedTrukIds.has(t.truk_id));

  const save = async (e) => {
    e.preventDefault();
    try {
      const payload = { spj_id: form.spj_id, tangki_id: form.tangki_id, volume_diminta: form.volume_diminta ? Number(form.volume_diminta) : undefined };
      if (form.truk_id) payload.truk_id = form.truk_id;
      await run('post', '/api/loading', payload);
      setShow(false); setForm({ spj_id: '', tangki_id: '', truk_id: '', volume_diminta: '' }); refresh();
      setAlert({ type: 'success', msg: 'Antrian loading dibuat.' });
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  return (
    <div>
      <PageHead title="Monitoring Loading" subtitle="Antrian pengisian solar dari tangki ke truk — perubahan stok terjadi saat loading selesai"
        actions={[<button key="add" className="btn btn-primary" onClick={() => { setShow(true); setAlert(null); }}><Icon name="plus" size={14} />Buat Antrian Loading</button>]} />
      {alert && <Alert type={alert.type} >{alert.msg}</Alert>}

      {loading ? <Spinner /> : !rows.length ? <div className="card"><EmptyState title="Belum ada aktivitas loading" /></div> : (
        <div className="card">
          <div className="desktop-table">
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>SPJ</th><th>Pelanggan</th><th>Truk</th><th>Tangki</th><th>Jenis</th><th>Vol Diminta</th><th>Vol Aktual</th><th>Petugas</th><th>Status</th><th>Mulai</th></tr></thead>
              <tbody>{pagedRows.map((l) => (
                <tr key={l.id}>
                  <td><strong className="mono"><button type="button" className="link-num" onClick={() => setDetail(l)}>{l.spj_nomor}</button></strong></td>
                  <td title={l.customer || ''}>{l.customer}</td>
                  {(() => { const tp = fmtListPlus(l.loading_truk_plat || l.truk_plat || (l.is_self_pickup ? 'Ambil sendiri' : '')); return <td className="mono" title={tp.title}>{tp.text}</td>; })()}
                  {(() => { const tk = fmtListPlus(l.tangki); return <td className="mono" title={tk.title}>{tk.text}</td>; })()}
                  <td title={l.jenis_solar || ''}>{l.jenis_solar || '-'}</td>
                  <td>{fmtNum(l.volume_diminta)} L</td>
                  <td>{l.volume_aktual ? `${fmtNum(l.volume_aktual)} L` : '-'}</td>
                  <td style={{ fontSize: 11.5 }}>{l.jetty_user || '-'}</td>
                  <td><StatusBadge status={l.status} /></td>
                  <td>{l.started_at ? fmtDate(l.started_at) : '-'}</td></tr>
              ))}</tbody>
            </table></div>
          </div>
          <div className="mobile-cards">
            {pagedRows.map((l) => {
              const truk = fmtListPlus(l.loading_truk_plat || l.truk_plat || (l.is_self_pickup ? 'Ambil sendiri' : ''));
              const tangki = fmtListPlus(l.tangki);
              return (
                <div key={l.id} className="mobile-card">
                  <div className="mobile-card-head">
                    <div style={{ minWidth: 0 }}>
                      <div className="mobile-card-title mono"><button type="button" className="link-num" onClick={() => setDetail(l)}>{l.spj_nomor}</button></div>
                      <div className="mobile-card-meta">{l.customer || '-'} ? {l.jenis_solar || '-'}</div>
                    </div>
                    <StatusBadge status={l.status} />
                  </div>
                  <div className="mobile-card-grid">
                    <div><div className="k">Truk</div><div className="v mono" title={truk.title}>{truk.text || '-'}</div></div>
                    <div><div className="k">Tangki</div><div className="v mono" title={tangki.title}>{tangki.text || '-'}</div></div>
                    <div><div className="k">Vol Diminta</div><div className="v">{fmtNum(l.volume_diminta)} L</div></div>
                    <div><div className="k">Vol Aktual</div><div className="v">{l.volume_aktual ? `${fmtNum(l.volume_aktual)} L` : '-'}</div></div>
                  </div>
                </div>
              );
            })}
          </div>
          <Pagination {...pagerProps} label="loading" />
        </div>
      )}

      {show && (
        <div className="modal-overlay open" onClick={() => setShow(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <form className="modal-body" onSubmit={save}>
              <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                <h4>Buat Antrian Loading</h4>
                <button type="button" className="btn btn-ghost" onClick={() => setShow(false)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              <div className="form-grid">
                <div className="span-2"><div className="field"><label>SPJ *</label>
                  <select value={form.spj_id} onChange={(e) => {
                    const s = spjs.find((x) => x.id === e.target.value);
                    const list = Array.isArray(s?.truk_list) ? s.truk_list : [];
                    setForm({ spj_id: e.target.value, tangki_id: '', truk_id: '', volume_diminta: list.length > 1 ? '' : (s ? s.jumlah_perintah : '') });
                  }} required>
                    <option value="">— Pilih SPJ (dijadwalkan) —</option>
                    {queuedSpj.map((s) => <option key={s.id} value={s.id}>{s.nomor} · {s.customer} · {fmtNum(s.jumlah_perintah)} L</option>)}
                  </select>
                </div></div>
                {isMultiTruck && (
                  <div className="span-2"><div className="field"><label>Truk * <span className="faint" style={{ fontWeight: 400 }}>(SPJ multi-truk)</span></label>
                    <select value={form.truk_id} onChange={(e) => {
                      const trukId = e.target.value;
                      const t = trukList.find((x) => x.truk_id === trukId);
                      setForm({ ...form, truk_id: trukId, volume_diminta: t ? t.kapasitas : form.volume_diminta });
                    }} required>
                      <option value="">— Pilih truk —</option>
                      {trukList.map((t) => {
                        const loaded = loadedTrukIds.has(t.truk_id);
                        return <option key={t.truk_id} value={t.truk_id} disabled={loaded}>{t.nomor_polisi} · {fmtNum(t.kapasitas)} L{loaded ? ' (sudah ada antrian/loading)' : ''}</option>;
                      })}
                    </select>
                    {!availableTruks.length && <div className="faint" style={{ fontSize: 11, marginTop: 4, color: 'var(--warning, #b45309)' }}>Semua truk pada SPJ ini sudah memiliki antrian/loading.</div>}
                  </div></div>
                )}
                <div className="span-2"><div className="field"><label>Tangki Sumber *</label>
                  <select value={form.tangki_id} onChange={(e) => setForm({ ...form, tangki_id: e.target.value })} required>
                    <option value="">— Pilih tangki —</option>
                    {tangki.filter((t) => ['normal', 'waspada', 'rendah'].includes(t.status)).map((t) => <option key={t.id} value={t.id}>{t.kode} · {t.jenis_solar || 'kosong'} · stok {fmtNum(t.stok_saat_ini)} L</option>)}
                  </select>
                </div></div>
                <div className="span-2"><div className="field"><label>Volume Diminta (L) <span className="req">*</span></label><input type="number" value={form.volume_diminta} onChange={(e) => setForm({ ...form, volume_diminta: e.target.value })} required /></div></div>
              </div>
              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShow(false)}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detail && (
        <div className="modal-overlay open" onClick={() => setDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 680 }}>
            <div className="modal-head">
              <h4>Detail Loading — {detail.spj_nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12 }}><StatusBadge status={detail.status} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>SPJ</div><div className="mono">{detail.spj_nomor || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Pelanggan</div><div>{detail.customer || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Truk</div><div className="mono">{detail.loading_truk_plat || detail.truk_plat || (detail.is_self_pickup ? 'Ambil sendiri' : '—')}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Supir</div><div>{detail.loading_supir || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tangki Sumber</div><div className="mono">{detail.tangki || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jenis Solar</div><div>{detail.jenis_solar || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Volume Diminta</div><div><strong>{fmtNum(detail.volume_diminta)} L</strong></div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Volume Aktual</div><div><strong>{detail.volume_aktual ? `${fmtNum(detail.volume_aktual)} L` : '—'}</strong></div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Selisih Volume</div><div><strong style={{ color: detail.selisih_volume == null ? undefined : Number(detail.selisih_volume) < 0 ? '#dc2626' : Number(detail.selisih_volume) > 0 ? '#b45309' : '#16a34a' }}>{detail.selisih_volume == null ? '—' : `${Number(detail.selisih_volume) > 0 ? '+' : ''}${fmtNum(detail.selisih_volume)} L`}</strong>{detail.selisih_status ? <span className={`badge ${detail.selisih_status === 'normal' ? 'badge-success' : detail.selisih_status === 'dijelaskan' ? 'badge-info' : 'badge-warning'}`} style={{ marginLeft: 6 }}>{detail.selisih_status}</span> : null}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Alasan Selisih</div><div>{detail.selisih_alasan || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Mulai</div><div>{detail.started_at ? fmtDateTime(detail.started_at) : '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Selesai</div><div>{detail.completed_at ? fmtDateTime(detail.completed_at) : '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Petugas Jetty</div><div>{detail.jetty_user || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal Kirim SPJ</div><div>{detail.tanggal_pengiriman ? fmtDate(detail.tanggal_pengiriman) : '—'}</div></div>
                {detail.is_self_pickup && <div className="span-2"><div className="faint" style={{ fontSize: 11 }}>Kapal/Customer (Ambil Sendiri)</div><div>{detail.customer_vessel || '—'}</div></div>}
              </div>

              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--n-100, #eee)' }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Riwayat Aktivitas</div>
                <Timeline refType="loading" refId={detail.id} />
              </div>
            </div>
            <div className="modal-foot">
              {detail.status === 'selesai' && <button type="button" className="btn btn-danger" disabled={busy} onClick={() => batalLoading(detail)}>Batalkan / Reversal</button>}
              <button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}