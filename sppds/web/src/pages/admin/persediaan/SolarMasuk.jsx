import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useData, useMutate, fmtNum, fmtDate } from '../../../hooks/useData';
import usePagination from '../../../hooks/usePagination';
import Pagination from '../../../components/ui/Pagination';
import { PageHead, Spinner, EmptyState, Alert, Field } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import Timeline from '../../../components/ui/Timeline';
import { Icon } from '../../../components/ui/Icon';
import { api } from '../../../api/client';
import BuktiPreview from '../../../components/ui/BuktiPreview';
import { canValidasiPenerimaan, canValidasiLangsung, canTolakLangsung, canBatalValidasiPenerimaan } from '../../../utils/statusPolicy';
import TugasPengambilanAdmin from './TugasPengambilan';

function highlightMatch(text, q) {
  const t = String(text || '');
  const qq = (q || '').trim();
  const i = t.toLowerCase().indexOf(qq.toLowerCase());
  if (i < 0) return t;
  return (<>{t.slice(0, i)}<strong style={{ fontWeight: 700 }}>{t.slice(i, i + qq.length)}</strong>{t.slice(i + qq.length)}</>);
}

export default function SolarMasuk() {
  const { data, loading, refresh } = useData('/api/penerimaan');
  const { data: suppliersData } = useData('/api/master/suppliers');
  const { data: jenisData } = useData('/api/master/jenis-solar');
  const { data: tangkiData } = useData('/api/master/tangki');
  const { data: kaptenData } = useData('/api/penerimaan/kapten-options');
  const { busy, run } = useMutate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'tugas' ? 'tugas' : 'penerimaan';
  const [pendingCreate, setPendingCreate] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [mode, setMode] = useState('tugas');
  const [alert, setAlert] = useState(null);
  const [show, setShow] = useState(false);
  const [detail, setDetail] = useState(null);
  const [tolakAlasan, setTolakAlasan] = useState('');
  const [batalAlasan, setBatalAlasan] = useState('');
  const [form, setForm] = useState({ tanggal: new Date().toISOString().slice(0, 10), supplier_id: '', jenis_solar_id: '', tangki_id: '', jumlah: '', nomor_dokumen: '', keterangan: '' });
  const [supplierText, setSupplierText] = useState('');
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [supplierActive, setSupplierActive] = useState(0);

  const rows = data?.data || [];
  const { paged: pagedRows, pagerProps } = usePagination(rows, { perPage: 25, resetKey: tab });
  const suppliers = (suppliersData?.data || []).filter((s) => s.is_active !== false);
  const jenis = jenisData?.data || [];
  const tangki = tangkiData?.data || [];
  const kaptens = kaptenData?.data || [];
  /** Penerimaan yang dicatat admin tanpa tugas pengambilan (bukan Jalur B Jetty). */
  const isTanpaTugas = (p) => !p.tugas_pengambilan_id && p.sumber_penerimaan !== 'sumber_tidak_resmi';

  const setTab = (next) => {
    setAlert(null);
    const p = new URLSearchParams(searchParams);
    if (next === 'tugas') p.set('tab', 'tugas'); else p.delete('tab');
    setSearchParams(p, { replace: true });
  };

  const openModeChooser = () => {
    setMode('tugas');
    setModeOpen(true);
    setAlert(null);
  };

  const proceedMode = () => {
    setModeOpen(false);
    if (mode === 'tugas') {
      setPendingCreate(true);
      setTab('tugas');
      return;
    }
    setShow(true);
    setAlert(null);
    setSupplierText('');
    setSupplierOpen(false);
    setSupplierActive(0);
  };

  const save = async (e) => {
    e.preventDefault();
    if (!String(form.keterangan || '').trim()) {
      setAlert({ type: 'danger', msg: 'Keterangan/alasan wajib diisi untuk penerimaan tanpa tugas (audit).' });
      return;
    }
    let sid = form.supplier_id;
    if (!sid) {
      const q = supplierText.trim();
      const nama = q.toLowerCase();
      const exact = suppliers.find((s) => s.nama.toLowerCase() === nama);
      if (exact) sid = exact.id;
      else {
        setAlert({ type: 'danger', msg: q ? `Supplier "${q}" tidak cocok dengan rekomendasi. Pilih salah satu dari daftar yang muncul.` : 'Supplier wajib diisi.' });
        setSupplierOpen(true);
        return;
      }
    }
    try {
      const kaptenId = form.kapten_id || null;
      await run('post', '/api/penerimaan', { ...form, supplier_id: sid, jumlah: Number(form.jumlah), kapten_id: kaptenId });
      setShow(false);
      setAlert({
        type: 'success',
        msg: kaptenId
          ? 'Penerimaan dicatat, menunggu konfirmasi kapten. Diberi label "Tanpa Tugas".'
          : 'Penerimaan dicatat. Klik Validasi pada detail untuk menambah stok tangki. Diberi label "Tanpa Tugas".',
      });
      setForm({ tanggal: new Date().toISOString().slice(0, 10), supplier_id: '', jenis_solar_id: '', tangki_id: '', jumlah: '', nomor_dokumen: '', keterangan: '' });
      setSupplierText(''); setSupplierOpen(false); setSupplierActive(0);
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const supplierSuggestions = (() => {
    const q = supplierText.trim().toLowerCase();
    if (!q) return [];
    return suppliers
      .filter((s) => s.nama.toLowerCase().includes(q) || (s.kode_supplier || '').toLowerCase().includes(q))
      .slice(0, 6);
  })();
  const showSupplierSugg = supplierOpen && !!supplierText.trim();
  const selectSupplier = (s) => {
    setForm((f) => ({ ...f, supplier_id: s.id }));
    setSupplierText(s.nama); setSupplierOpen(false); setSupplierActive(0);
  };
  const onSupplierKey = (e) => {
    if (!showSupplierSugg || !supplierSuggestions.length) {
      if (e.key === 'Escape') setSupplierOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setSupplierActive((a) => Math.min(a + 1, supplierSuggestions.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSupplierActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); selectSupplier(supplierSuggestions[supplierActive]); }
    else if (e.key === 'Escape') { setSupplierOpen(false); }
  };

  const act = async (fn, row, successMsg) => {
    try { await run(...fn(row.id)); setAlert({ type: 'success', msg: successMsg }); refresh(); }
    catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const validate = async (p) => {
    if (!confirm(`Validasi penerimaan ${p.nomor}? Stok tangki akan bertambah.`)) return;
    try {
      await run('put', `/api/penerimaan/${p.id}/validasi`);
      setAlert({ type: 'success', msg: 'Penerimaan divalidasi, stok bertambah.' });
      setDetail(null);
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const validasiLangsung = async (p) => {
    if (!confirm(`Validasi penerimaan langsung ${p.nomor}? Stok tangki akan bertambah.`)) return;
    try {
      await run('put', `/api/penerimaan/${p.id}/validasi-langsung`);
      setAlert({ type: 'success', msg: 'Penerimaan langsung divalidasi, stok bertambah.' });
      setDetail(null);
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const batalValidasi = async (p) => {
    const alasan = batalAlasan.trim();
    if (alasan.length < 5) { setAlert({ type: 'danger', msg: 'Alasan pembatalan/koreksi wajib diisi (minimal 5 karakter).' }); return; }
    if (!confirm(`Batalkan penerimaan ${p.nomor}? Stok tangki akan dikembalikan (reversal mutasi).`)) return;
    try {
      await run('put', `/api/penerimaan/${p.id}/batal-validasi`, { alasan });
      setAlert({ type: 'success', msg: 'Penerimaan dibatalkan dan stok dikembalikan.' });
      setDetail(null);
      setBatalAlasan('');
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const tolakLangsung = async (p) => {
    const alasan = tolakAlasan.trim();
    if (alasan.length < 3) { setAlert({ type: 'danger', msg: 'Alasan penolakan wajib diisi (minimal 3 karakter).' }); return; }
    if (!confirm(`Tolak penerimaan langsung ${p.nomor}?`)) return;
    try {
      await run('put', `/api/penerimaan/${p.id}/tolak-langsung`, { alasan });
      setAlert({ type: 'success', msg: 'Penerimaan langsung ditolak.' });
      setDetail(null);
      setTolakAlasan('');
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  return (
    <div>
      <PageHead title="Solar Masuk" subtitle="Penerimaan solar dari supplier — tugas pengambilan Kapten/Supir, catat & validasi penerimaan (stok masuk)"
        actions={tab === 'penerimaan'
          ? [<button key="add" className="btn btn-primary" onClick={openModeChooser}><Icon name="plus" size={14} />Tambah Penerimaan</button>]
          : [<button key="add" className="btn btn-primary" onClick={() => setPendingCreate(true)}><Icon name="plus" size={14} />Buat Tugas Pengambilan</button>]} />
      <div className="tabs" role="tablist" aria-label="Jenis data solar masuk" style={{ marginBottom: 14 }}>
        <button type="button" role="tab" aria-selected={tab === 'penerimaan'} className={`tab${tab === 'penerimaan' ? ' active' : ''}`} onClick={() => setTab('penerimaan')}>Daftar Penerimaan</button>
        <button type="button" role="tab" aria-selected={tab === 'tugas'} className={`tab${tab === 'tugas' ? ' active' : ''}`} onClick={() => setTab('tugas')}>Tugas Pengambilan</button>
      </div>
      {tab === 'tugas' ? (
        <TugasPengambilanAdmin embedded autoOpenCreate={pendingCreate} onAutoOpenConsumed={() => setPendingCreate(false)} />
      ) : (
        <>
          {alert && <Alert type={alert.type}>{alert.msg}</Alert>}
          {loading ? <Spinner /> : !rows.length ? <div className="card"><EmptyState title="Belum ada penerimaan" /></div> : (
        <div className="card">
          <div className="desktop-table">
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>Nomor</th><th>Tanggal</th><th>Supplier / Asal Kapal</th><th>Jenis</th><th>Tangki</th><th>Jumlah</th><th>Petugas</th><th>Status</th></tr></thead>
              <tbody>{pagedRows.map((p) => (
                <tr key={p.id}>
                  <td><strong className="mono"><button type="button" className="link-num" onClick={() => { setDetail(p); setTolakAlasan(''); setBatalAlasan(''); setAlert(null); }}>{p.nomor}</button></strong></td>
                  <td>{fmtDate(p.tanggal)}</td>
                  <td>{p.sumber_penerimaan === 'sumber_tidak_resmi' ? (p.asal_kapal || p.keterangan || '-') : (p.supplier || '-')}{p.sumber_penerimaan === 'sumber_tidak_resmi' && p.nama_pemilik_kapal ? <div className="faint" style={{ fontSize: 11 }}>{p.nama_pemilik_kapal}</div> : null}</td>
                  <td>{p.jenis_solar}</td>
                  <td className="mono">{p.tangki}</td><td>{fmtNum(p.jumlah)} L</td>
                  <td style={{ fontSize: 11.5 }}>
                    <div>{p.petugas_jetty_name || p.created_by || '-'}</div>
                    {p.diverifikasi_oleh_nama ? <div className="faint">Validasi: {p.diverifikasi_oleh_nama}</div> : null}
                  </td>
                  <td>
                    <StatusBadge status={p.status} />
                    {isTanpaTugas(p) && <div style={{ marginTop: 4 }}><span className="badge badge-warning" title="Dicatat langsung tanpa tugas pengambilan">Tanpa Tugas</span></div>}
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>

          <div className="mobile-cards">
            {pagedRows.map((p) => (
              <div key={p.id} className="mobile-card">
                <div className="mobile-card-head">
                  <div style={{ minWidth: 0 }}>
                    <div className="mobile-card-title mono"><button type="button" className="link-num" onClick={() => { setDetail(p); setTolakAlasan(''); setAlert(null); }}>{p.nomor}</button></div>
                    <div className="mobile-card-meta">{fmtDate(p.tanggal)} ? {p.jenis_solar || '-'}</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                    <StatusBadge status={p.status} />
                    {isTanpaTugas(p) && <span className="badge badge-warning">Tanpa Tugas</span>}
                  </div>
                </div>
                <div className="mobile-card-grid">
                  <div><div className="k">Supplier / Asal</div><div className="v">{p.sumber_penerimaan === 'sumber_tidak_resmi' ? (p.asal_kapal || p.keterangan || '-') : (p.supplier || '-')}</div></div>
                  <div><div className="k">Jumlah</div><div className="v">{fmtNum(p.jumlah)} L</div></div>
                  <div><div className="k">Tangki</div><div className="v mono">{p.tangki || '-'}</div></div>
                  <div><div className="k">Petugas</div><div className="v">{p.petugas_jetty_name || p.created_by || '-'}{p.diverifikasi_oleh_nama ? <div className="faint" style={{ fontSize: 11 }}>Validasi: {p.diverifikasi_oleh_nama}</div> : null}</div></div>
                </div>
              </div>
            ))}
          </div>
          <Pagination {...pagerProps} label="penerimaan" />
        </div>
          )}
        </>
      )}
      {modeOpen && (
        <div className="modal-overlay open" onClick={() => setModeOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-head">
              <h4>Tambah Penerimaan</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setModeOpen(false)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="faint" style={{ fontSize: 12, marginBottom: 10 }}>Pilih cara pencatatan sesuai kondisi solar di lapangan.</div>
              <div className="mode-options" role="radiogroup" aria-label="Cara pencatatan penerimaan">
                <button type="button" role="radio" aria-checked={mode === 'tugas'} className={`mode-option${mode === 'tugas' ? ' selected' : ''}`} onClick={() => setMode('tugas')}>
                  <span className="mode-radio" aria-hidden="true" />
                  <span className="mode-copy">
                    <span className="mode-title">Tugaskan Kapten/Supir <span className="mode-badge primary">Utama</span></span>
                    <span className="mode-desc">Solar belum diterima. Buat tugas pengambilan: kapten/supir berangkat ke supplier, mengunggah bukti &amp; jumlah aktual, lalu admin verifikasi.</span>
                  </span>
                </button>
                <button type="button" role="radio" aria-checked={mode === 'langsung'} className={`mode-option${mode === 'langsung' ? ' selected' : ''}`} onClick={() => setMode('langsung')}>
                  <span className="mode-radio" aria-hidden="true" />
                  <span className="mode-copy">
                    <span className="mode-title">Sudah Diterima — Catat Langsung <span className="mode-badge">Pengecualian</span></span>
                    <span className="mode-desc">Solar sudah tiba/diterima (mis. diantar supplier atau tanpa tugas). Penerimaan dicatat sekarang dan diberi label “Tanpa Tugas”.</span>
                  </span>
                </button>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setModeOpen(false)}>Batal</button>
              <button type="button" className="btn btn-primary" onClick={proceedMode}><Icon name="check" size={14} />Lanjut</button>
            </div>
          </div>
        </div>
      )}
      {show && (
        <div className="modal-overlay open" onClick={() => setShow(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 600 }}>
            <form className="modal-body" onSubmit={save}>
              <div className="modal-head" style={{ margin: '-16px -16px 16px' }}>
                <h4>Catat Penerimaan — Sudah Diterima</h4>
                <button type="button" className="btn btn-ghost" onClick={() => setShow(false)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
              </div>
              <div className="faint" style={{ fontSize: 12, marginBottom: 10 }}>Form ini untuk penerimaan yang sudah tiba/diterima tanpa tugas pengambilan. Data akan diberi label “Tanpa Tugas”.</div>
              <div className="form-grid">
                <Field label="Tanggal Terima" required><input type="date" value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} required /></Field>
                <Field label="Nomor Dokumen"><input type="text" value={form.nomor_dokumen} onChange={(e) => setForm({ ...form, nomor_dokumen: e.target.value })} placeholder="DO/Bill of Lading" /></Field>
                <div className="span-2"><Field label="Supplier" required>
                  <div className="autocomplete-wrap">
                    <input
                      type="text"
                      value={supplierText}
                      onChange={(e) => { setSupplierText(e.target.value); setForm((f) => ({ ...f, supplier_id: '' })); setSupplierOpen(true); setSupplierActive(0); }}
                      onFocus={() => setSupplierOpen(true)}
                      onBlur={() => setTimeout(() => setSupplierOpen(false), 120)}
                      onKeyDown={onSupplierKey}
                      placeholder="Ketik nama supplier — rekomendasi muncul otomatis"
                      autoComplete="off"
                    />
                    {showSupplierSugg && (
                      <div className="autocomplete-list">
                        {supplierSuggestions.length ? supplierSuggestions.map((s, i) => (
                          <div key={s.id} className={`ac-item${i === supplierActive ? ' active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => selectSupplier(s)}>
                            {highlightMatch(s.nama, supplierText)}
                            {s.kode_supplier && <div className="ac-sub">{s.kode_supplier}</div>}
                          </div>
                        )) : (
                          <div className="ac-empty">Tidak ada rekomendasi cocok untuk "{supplierText}"</div>
                        )}
                      </div>
                    )}
                  </div>
                </Field></div>
                <Field label="Jenis Solar" required>
                  <select value={form.jenis_solar_id} onChange={(e) => setForm({ ...form, jenis_solar_id: e.target.value })} required>
                    <option value="">— Pilih —</option>{jenis.map((j) => <option key={j.id} value={j.id}>{j.nama}</option>)}
                  </select>
                </Field>
                <Field label="Tangki Tujuan" required>
                  <select value={form.tangki_id} onChange={(e) => setForm({ ...form, tangki_id: e.target.value })} required>
                    <option value="">— Pilih —</option>{tangki.map((t) => <option key={t.id} value={t.id}>{t.kode} · {t.jenis_solar || 'kosong'}</option>)}
                  </select>
                </Field>
                <Field label="Jumlah (L)" required><input type="number" value={form.jumlah} onChange={(e) => setForm({ ...form, jumlah: e.target.value })} required /></Field>
                <Field label="Penugasan Kapten"><select value={form.kapten_id || ''} onChange={(e) => setForm({ ...form, kapten_id: e.target.value })}>
                  <option value="">— Otomatis untuk Anda —</option>{kaptens.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
                </select></Field>
                <div className="span-2"><Field label="Keterangan / Alasan (wajib)" required><textarea value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} required placeholder="Contoh: solar diantar supplier langsung / kondisi di lapangan" /></Field></div>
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
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <div className="modal-head">
              <h4>Detail Penerimaan — {detail.nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                <StatusBadge status={detail.status} />
                {detail.sumber_penerimaan === 'sumber_tidak_resmi' && <span className="badge badge-info">Jalur B — Langsung</span>}
                {isTanpaTugas(detail) && <span className="badge badge-warning" title="Dicatat langsung tanpa tugas pengambilan">Tanpa Tugas</span>}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal</div><div>{fmtDate(detail.tanggal)}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Nomor Dokumen</div><div>{detail.nomor_dokumen || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>{detail.sumber_penerimaan === 'sumber_tidak_resmi' ? 'Asal Kapal' : 'Supplier'}</div><div>{detail.sumber_penerimaan === 'sumber_tidak_resmi' ? (detail.asal_kapal || '—') : (detail.supplier || '—')}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>{detail.sumber_penerimaan === 'sumber_tidak_resmi' ? 'Nama Pemilik Kapal' : 'Kapten'}</div><div>{detail.sumber_penerimaan === 'sumber_tidak_resmi' ? (detail.nama_pemilik_kapal || '—') : (detail.kapten_name || '—')}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jenis Solar</div><div>{detail.jenis_solar || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tangki Tujuan</div><div className="mono">{detail.tangki || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah</div><div><strong>{fmtNum(detail.jumlah)} L</strong></div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Dicatat Oleh</div><div>{detail.petugas_jetty_name || detail.created_by || '—'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Divalidasi Oleh</div><div>{detail.diverifikasi_oleh_nama || '-'}</div></div>
                <div className="span-2"><div className="faint" style={{ fontSize: 11 }}>Keterangan</div><div>{detail.keterangan || '—'}</div></div>
                {detail.bukti_pembelian && <div className="span-2"><div className="faint" style={{ fontSize: 11 }}>Bukti Pembelian</div><BuktiPreview url={detail.bukti_pembelian} label="Bukti pembelian" /></div>}
              </div>

              {canValidasiLangsung(detail.status, detail.sumber_penerimaan) && (
                <div style={{ marginTop: 16, padding: 12, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--n-50)' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Validasi Jalur B (Admin)</div>
                  <Field label="Alasan penolakan (wajib jika ditolak)">
                    <textarea value={tolakAlasan} onChange={(e) => setTolakAlasan(e.target.value)} placeholder="Isi alasan jika penerimaan akan ditolak" />
                  </Field>
                </div>
              )}

              {canBatalValidasiPenerimaan(detail.status, !!detail.tugas_pengambilan_id) && (
                <div style={{ marginTop: 16, padding: 12, border: '1px solid rgba(220,38,38,0.2)', borderRadius: 8, background: 'rgba(220,38,38,0.03)' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: 'var(--danger)' }}>Batalkan / Reversal Penerimaan</div>
                  <div className="faint" style={{ fontSize: 12, marginBottom: 8 }}>Aksi ini akan membuat mutasi keluar (reversal) dan mengembalikan stok tangki. Riwayat lama tidak dihapus.</div>
                  <Field label="Alasan pembatalan/koreksi (wajib)">
                    <textarea value={batalAlasan} onChange={(e) => setBatalAlasan(e.target.value)} placeholder="Contoh: data penerimaan salah input / bukti tidak valid" />
                  </Field>
                </div>
              )}

              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--n-100, #eee)' }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Riwayat Aktivitas</div>
                <Timeline refType="penerimaan" refId={detail.id} />
              </div>
            </div>
            <div className="modal-foot" style={{ justifyContent: 'space-between' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Tutup</button>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {canTolakLangsung(detail.status, detail.sumber_penerimaan) && (
                  <>
                    <button type="button" className="btn btn-danger" disabled={busy} onClick={() => tolakLangsung(detail)}><Icon name="x" size={14} />Tolak</button>
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => validasiLangsung(detail)}><Icon name="check" size={14} />Validasi</button>
                  </>
                )}
                {canValidasiPenerimaan(detail.status, detail.sumber_penerimaan) && (
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => validate(detail)}><Icon name="check" size={14} />Validasi</button>
                )}
                {detail.status === 'tervalidasi' && !detail.tugas_pengambilan_id && (
                  <button type="button" className="btn btn-danger" disabled={busy} onClick={() => batalValidasi(detail)}><Icon name="x" size={14} />Batalkan / Reversal</button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}