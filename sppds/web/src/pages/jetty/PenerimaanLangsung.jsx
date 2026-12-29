import { useState } from 'react';
import { useData, useMutate, fmtNum } from '../../hooks/useData';
import { api } from '../../api/client';
import Combobox from '../../components/ui/Combobox';
import { PageHead, Spinner, EmptyState, Alert, Field } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import { useAuth } from '../../context/AuthContext';
import usePagination from '../../hooks/usePagination';
import Pagination from '../../components/ui/Pagination';

export default function JettyPenerimaanLangsung() {
  const { data: jenisData, refresh: jenisRefresh } = useData('/api/master/jenis-solar');
  const { data: tangkiData } = useData('/api/master/tangki');
  const { data: histData, loading: histLoading, refresh: refreshHist } = useData('/api/penerimaan');
  const { busy, run } = useMutate();
  const { user } = useAuth();
  const jenis = Array.isArray(jenisData) ? jenisData : (jenisData?.data || []);
  const tangki = Array.isArray(tangkiData) ? tangkiData : (tangkiData?.data || []);
  const history = (histData?.data || []).filter((p) => p.sumber_penerimaan === 'sumber_tidak_resmi');
  const historyPager = usePagination(history, { perPage: 25 });
  const [form, setForm] = useState({ tanggal: new Date().toISOString().slice(0,10), asal_kapal: '', nama_pemilik_kapal: '', jenis_solar_id: '', tangki_id: '', jumlah: '', nomor_dokumen: '', keterangan: '' });
  const [jenisText, setJenisText] = useState('');
  const [showOptional, setShowOptional] = useState(false);
  const [alert, setAlert] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const optionalFilled = [form.nama_pemilik_kapal, form.nomor_dokumen, form.keterangan]
    .filter((v) => String(v || '').trim()).length;

  const submit = async (e) => {
    e.preventDefault();
    setAlert(null);
    let jid = form.jenis_solar_id;
    if (!jid && jenisText.trim()) {
      const exact = jenis.find((j) => j.nama.toLowerCase() === jenisText.trim().toLowerCase());
      if (exact) jid = exact.id;
      else { setAlert({ type: 'danger', msg: `Jenis solar "${jenisText.trim()}" tidak cocok. Pilih dari rekomendasi atau tambah baru.` }); return; }
    }
    if (!jid) { setAlert({ type: 'danger', msg: 'Jenis solar wajib diisi.' }); return; }
    try {
      await run('post', '/api/penerimaan/langsung', { ...form, jenis_solar_id: jid, jumlah: Number(form.jumlah) });
      setAlert({ type: 'success', msg: 'Penerimaan langsung tercatat, menunggu validasi Admin Kantor.' });
      setForm({ tanggal: new Date().toISOString().slice(0,10), asal_kapal: '', nama_pemilik_kapal: '', jenis_solar_id: '', tangki_id: '', jumlah: '', nomor_dokumen: '', keterangan: '' });
      setJenisText('');
      setShowOptional(false);
      refreshHist();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const batalLangsung = async (p) => {
    if (!confirm(`Batalkan penerimaan ${p.nomor}? Tindakan ini hanya bisa dilakukan sebelum divalidasi admin.`)) return;
    const alasan = window.prompt('Alasan pembatalan (opsional):', '') || '';
    try {
      await run('put', `/api/penerimaan/${p.id}/batal-langsung`, { alasan: alasan.trim() || undefined });
      setAlert({ type: 'success', msg: `Penerimaan ${p.nomor} dibatalkan.` });
      refreshHist();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  return (
    <div>
      <PageHead title="Penerimaan Langsung" subtitle="Jalur B — catat penerimaan dari kapal tidak resmi, pilih tangki tujuan (menunggu validasi admin)" />
      {alert && <Alert type={alert.type}>{alert.msg}</Alert>}
      <div className="card">
        <form className="form-grid pl-form" onSubmit={submit}>
          <Field label="Tanggal" required><input type="date" value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} required /></Field>
          <Field label="Jumlah (Liter)" required><input type="number" step="0.01" min="0.01" inputMode="decimal" value={form.jumlah} onChange={(e) => setForm({ ...form, jumlah: e.target.value })} required /></Field>
          <div className="span-2"><Field label="Asal Kapal" required><input value={form.asal_kapal} onChange={(e) => setForm({ ...form, asal_kapal: e.target.value })} required placeholder="Nama kapal" /></Field></div>
          <div className="span-2">
            <Field label="Jenis Solar" required>
              <Combobox
                options={jenis}
                label={(j) => j.nama}
                placeholder="Ketik nama jenis solar — rekomendasi muncul otomatis"
                hint="Tidak ada rekomendasi cocok untuk jenis solar."
                onSelect={(j) => { setJenisText(j.nama); setForm((f) => ({ ...form, jenis_solar_id: j.id })); }}
                onTyping={(t) => { setJenisText(t); setForm((f) => ({ ...form, jenis_solar_id: '' })); }}
                onCreate={async (q) => {
                  const existing = jenis.find((j) => (j.nama || '').toLowerCase() === q.toLowerCase());
                  if (existing) { setJenisText(existing.nama); setForm((f) => ({ ...form, jenis_solar_id: existing.id })); return; }
                  if (!confirm(`Tambah jenis solar baru "${q}"?`)) return;
                  try {
                    const r = await run('post', '/api/master/jenis-solar', { nama: q });
                    jenisRefresh();
                    setJenisText(q);
                    setForm((f) => ({ ...form, jenis_solar_id: r.id }));
                    setAlert({ type: 'success', msg: `Jenis solar "${r.nama || q}" ditambahkan & dipilih.` });
                  } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
                }}
                createLabel={(t) => `Tambah jenis solar baru: "${t}"`}
              />
            </Field>
          </div>
          <div className="span-2">
            <Field label="Tangki Tujuan" required>
              <select value={form.tangki_id} onChange={(e) => setForm({ ...form, tangki_id: e.target.value })} required>
                <option value="">Pilih tangki...</option>
                {tangki.map(tk => <option key={tk.id} value={tk.id}>{tk.kode} (stok: {fmtNum(tk.stok_saat_ini)} / {fmtNum(tk.kapasitas)})</option>)}
              </select>
            </Field>
          </div>
          <div className="span-2 pl-optional">
            <button
              type="button"
              className="pl-optional-head"
              aria-expanded={showOptional}
              aria-controls="pl-optional-fields"
              onClick={() => setShowOptional((v) => !v)}
            >
              <span className="pl-optional-label"><Icon name="chevronDown" size={14} />Detail Tambahan (opsional)</span>
              <span className={`pl-optional-state${(showOptional || optionalFilled) ? ' has-val' : ''}`}>{showOptional ? 'Sembunyikan' : optionalFilled ? `${optionalFilled} terisi` : 'Pemilik kapal, no. dokumen, keterangan'}</span>
            </button>
            {showOptional && (
              <div className="pl-optional-body" id="pl-optional-fields">
                <Field label="Nama Pemilik Kapal"><input value={form.nama_pemilik_kapal} onChange={(e) => setForm({ ...form, nama_pemilik_kapal: e.target.value })} /></Field>
                <Field label="Nomor Dokumen"><input value={form.nomor_dokumen} onChange={(e) => setForm({ ...form, nomor_dokumen: e.target.value })} /></Field>
                <div className="span-2"><Field label="Keterangan"><input value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} /></Field></div>
              </div>
            )}
          </div>
          <div className="pl-actions">
            <button className="btn btn-primary" disabled={busy}><Icon name="plus" size={14} />Catat Penerimaan Langsung</button>
          </div>
        </form>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <div style={{ padding: 16 }}>
          <h3 style={{ fontSize: 14, marginBottom: 10 }}>Riwayat Penerimaan Langsung Saya</h3>
          {histLoading ? <Spinner /> : !history.length ? <EmptyState title="Belum ada riwayat penerimaan langsung" /> : (
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>Nomor</th><th>Tanggal</th><th>Asal Kapal</th><th>Jenis</th><th>Tangki</th><th>Jumlah</th><th>Dicatat Oleh</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>{historyPager.paged.map((p) => {
                const canCancel = p.status === 'menunggu_validasi_admin' && String(p.dicatat_oleh_jetty_id) === String(user?.id);
                return (
                  <tr key={p.id}>
                    <td className="mono"><button type="button" className="link-num" onClick={() => { setDetail(p); api.get(`/api/penerimaan/${p.id}`).then((r) => setDetail(r?.data || r)).catch((e) => setAlert({ type: 'danger', msg: e.message })); }}>{p.nomor}</button></td>
                    <td>{new Date(p.tanggal).toLocaleDateString('id-ID')}</td>
                    <td>{p.asal_kapal}</td>
                    <td>{p.jenis_solar}</td>
                    <td className="mono">{p.tangki}</td>
                    <td>{Number(p.jumlah).toLocaleString('id-ID')} L</td>
                    <td>{p.petugas_jetty_name || '-'}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td>
                      {canCancel
                        ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => batalLangsung(p)}>Batal</button>
                        : <span className="faint">-</span>}
                    </td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
          <Pagination {...historyPager.pagerProps} label="riwayat" />
        </div>
      </div>

      {detail && (
        <div className="modal-overlay open" onClick={() => setDetail(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="modal-head">
              <h4>Detail Penerimaan ? {detail.nomor}</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} style={{ padding: 4 }}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12 }}><StatusBadge status={detail.status} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px 16px' }}>
                <div><div className="faint" style={{ fontSize: 11 }}>Nomor</div><div className="mono">{detail.nomor || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal</div><div>{new Date(detail.tanggal).toLocaleDateString('id-ID')}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Asal Kapal</div><div>{detail.asal_kapal || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Pemilik Kapal</div><div>{detail.nama_pemilik_kapal || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jenis Solar</div><div>{detail.jenis_solar || detail.jenis_solar_nama || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tangki</div><div className="mono">{detail.tangki || detail.tangki_nama || detail.tangki_kode || '-'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah</div><div>{Number(detail.jumlah || 0).toLocaleString('id-ID')} L</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Dicatat Oleh</div><div>{detail.petugas_jetty_name || '-'}</div></div>
                <div className="span-2"><div className="faint" style={{ fontSize: 11 }}>Keterangan</div><div>{detail.keterangan || '-'}</div></div>
              </div>
            </div>
            <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Tutup</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
