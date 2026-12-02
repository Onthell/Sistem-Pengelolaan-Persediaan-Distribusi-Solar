import { useState } from 'react';
import { useData, useMutate, fmtNum } from '../../hooks/useData';
import Combobox from '../../components/ui/Combobox';
import { PageHead, Spinner, EmptyState, Alert, Field } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';

export default function JettyPenerimaanLangsung() {
  const { data: jenisData, refresh: jenisRefresh } = useData('/api/master/jenis-solar');
  const { data: tangkiData } = useData('/api/master/tangki');
  const { data: histData, loading: histLoading } = useData('/api/penerimaan');
  const { busy, run } = useMutate();
  const jenis = Array.isArray(jenisData) ? jenisData : (jenisData?.data || []);
  const tangki = Array.isArray(tangkiData) ? tangkiData : (tangkiData?.data || []);
  const history = (histData?.data || []).filter((p) => p.sumber_penerimaan === 'sumber_tidak_resmi');
  const [form, setForm] = useState({ tanggal: new Date().toISOString().slice(0,10), asal_kapal: '', nama_pemilik_kapal: '', jenis_solar_id: '', tangki_id: '', jumlah: '', nomor_dokumen: '', keterangan: '' });
  const [jenisText, setJenisText] = useState('');
  const [alert, setAlert] = useState(null);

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
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  return (
    <div>
      <PageHead title="Penerimaan Langsung" subtitle="Jalur B — catat penerimaan dari kapal tidak resmi, pilih tangki tujuan (menunggu validasi admin)" />
      {alert && <Alert type={alert.type}>{alert.msg}</Alert>}
      <div className="card">
        <form className="form-grid" onSubmit={submit} style={{ padding: 16 }}>
          <Field label="Tanggal" required><input type="date" value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} required /></Field>
          <Field label="Asal Kapal" required><input value={form.asal_kapal} onChange={(e) => setForm({ ...form, asal_kapal: e.target.value })} required placeholder="Nama kapal" /></Field>
          <Field label="Nama Pemilik Kapal"><input value={form.nama_pemilik_kapal} onChange={(e) => setForm({ ...form, nama_pemilik_kapal: e.target.value })} /></Field>
          <Field label="Nomor Dokumen"><input value={form.nomor_dokumen} onChange={(e) => setForm({ ...form, nomor_dokumen: e.target.value })} /></Field>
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
          <Field label="Tangki Tujuan" required>
            <select value={form.tangki_id} onChange={(e) => setForm({ ...form, tangki_id: e.target.value })} required>
              <option value="">Pilih tangki...</option>
              {tangki.map(tk => <option key={tk.id} value={tk.id}>{tk.kode} (stok: {fmtNum(tk.stok_saat_ini)} / {fmtNum(tk.kapasitas)})</option>)}
            </select>
          </Field>
          <div className="span-2"><Field label="Jumlah (Liter)" required><input type="number" step="0.01" min="0.01" value={form.jumlah} onChange={(e) => setForm({ ...form, jumlah: e.target.value })} required /></Field></div>
          <div className="span-2"><Field label="Keterangan"><input value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} /></Field></div>
          <div className="span-2" style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn btn-primary" disabled={busy}><Icon name="plus" size={14} />Catat Penerimaan Langsung</button>
          </div>
        </form>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <div style={{ padding: 16 }}>
          <h3 style={{ fontSize: 14, marginBottom: 10 }}>Riwayat Penerimaan Langsung Saya</h3>
          {histLoading ? <Spinner /> : !history.length ? <EmptyState title="Belum ada riwayat penerimaan langsung" /> : (
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>Nomor</th><th>Tanggal</th><th>Asal Kapal</th><th>Jenis</th><th>Tangki</th><th>Jumlah</th><th>Status</th></tr></thead>
              <tbody>{history.map((p) => (
                <tr key={p.id}>
                  <td className="mono"><strong>{p.nomor}</strong></td>
                  <td>{new Date(p.tanggal).toLocaleDateString('id-ID')}</td>
                  <td>{p.asal_kapal}</td>
                  <td>{p.jenis_solar}</td>
                  <td className="mono">{p.tangki}</td>
                  <td>{Number(p.jumlah).toLocaleString('id-ID')} L</td>
                  <td><StatusBadge status={p.status} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
      </div>
    </div>
  );
}
