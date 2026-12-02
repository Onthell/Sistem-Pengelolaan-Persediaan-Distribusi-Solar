import { useState, useEffect } from 'react';
import { useData, useMutate, fmtNum, fmtDate } from '../../../hooks/useData';
import { api } from '../../../api/client';
import { PageHead, Spinner, EmptyState, Alert, Field } from '../../../components/ui/common';
import { StatusBadge } from '../../../components/ui/Badge';
import { Icon } from '../../../components/ui/Icon';
import Combobox from '../../../components/ui/Combobox';

function DetailModal({ id, onClose, onRefresh }) {
  const { data: t, loading, refresh } = useData(id ? `/api/tugas-pengambilan/${id}` : null, [id]);
  const { busy, run } = useMutate();
  const [jumlahVerifikasi, setJumlahVerifikasi] = useState('');
  const [alasan, setAlasan] = useState('');
  const [verOpen, setVerOpen] = useState(false);
  const [alert, setAlert] = useState(null);

  const verifikasi = async (e) => {
    e.preventDefault();
    try {
      await run('put', `/api/tugas-pengambilan/${id}/verifikasi`, { jumlah_verifikasi: jumlahVerifikasi === '' ? undefined : Number(jumlahVerifikasi), alasan_verifikasi: alasan || null });
      setAlert({ type: 'success', msg: 'Tugas diverifikasi, penerimaan tervalidasi & stok masuk.' });
      await refresh();
      onRefresh?.();
      setVerOpen(false);
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const batal = async () => {
    const alasanB = prompt('Alasan pembatalan (wajib):');
    if (!alasanB || alasanB.trim().length < 3) return;
    try {
      await run('put', `/api/tugas-pengambilan/${id}/batal`, { alasan: alasanB.trim() });
      setAlert({ type: 'success', msg: 'Tugas dibatalkan.' });
      await refresh();
      onRefresh?.();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  if (!id) return null;
  return (
    <div className="modal-overlay open" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620 }}>
        <div className="modal-head">
          <h4>Detail Tugas Pengambilan{t ? ` — ${t.nomor}` : ''}</h4>
          <button type="button" className="btn btn-ghost" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <div className="modal-body">
          {loading ? <Spinner /> : !t ? <EmptyState title="Tidak ditemukan" /> : (
            <div>
              {alert && <Alert type={alert.type}>{alert.msg}</Alert>}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <StatusBadge status={t.status} />
                <span className="faint" style={{ fontSize: 12 }}>Ditugaskan ke {t.assigned_nama} ({t.assigned_role})</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px', marginBottom: 14 }}>
                <div><div className="faint" style={{ fontSize: 11 }}>Tanggal</div><div>{fmtDate(t.tanggal_tugas)}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Unit</div><div>{t.unit || '�'}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Supplier</div><div>{t.supplier_nama}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jenis Solar</div><div>{t.jenis_solar_nama}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tangki Tujuan</div><div>{Array.isArray(t.tangki_detail) ? t.tangki_detail.map((td) => `${td.kode} (${fmtNum(td.jumlah_rencana)} L)`).join(', ') : (t.tangki_nama || '—')}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah Rencana</div><div>{fmtNum(t.jumlah_rencana)} L</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Estimasi Durasi</div><div>{Number(t.estimasi_hari || 0)} hari {Number(t.estimasi_jam || 0)} jam</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah Aktual</div><div>{t.jumlah_aktual ? fmtNum(t.jumlah_aktual) + ' L' : '—'}</div></div>
              </div>
              {t.keterangan_batal && (
                <Alert type="danger">Alasan pembatalan: {t.keterangan_batal}</Alert>
              )}
              {t.bukti_pengambilan_url && (
                <div className="card" style={{ marginBottom: 12 }}>
                  <div className="card-head" style={{ padding: '8px 12px 0' }}><h3 style={{ fontSize: 13 }}>Bukti Pengambilan</h3></div>
                  <div style={{ padding: '6px 12px 12px' }}>
                    {t.bukti_pengambilan_url === 'langsung' ? (
                      <span className="badge badge-info">Langsung verifikasi (tanpa bukti lapangan)</span>
                    ) : (
                      <a className="btn btn-secondary btn-sm" href={t.bukti_pengambilan_url} target="_blank" rel="noreferrer">Lihat Bukti</a>
                    )}
                    {t.catatan_lapangan && <div style={{ marginTop: 8, fontSize: 12 }} className="faint">Catatan: {t.catatan_lapangan}</div>}
                  </div>
                </div>
              )}
              {t.status === 'menunggu_verifikasi_admin' && !verOpen && (
                <button className="btn btn-primary" onClick={() => { setJumlahVerifikasi(t.jumlah_aktual || ''); setAlasan(''); setVerOpen(true); }}><Icon name="check" size={14} />Verifikasi & Buat Penerimaan</button>
              )}
              {verOpen && (
                <form onSubmit={verifikasi} className="card" style={{ padding: 12 }}>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>Verifikasi</div>
                  <div className="form-grid">
                    <Field label="Jumlah Final (L)"><input type="number" step="0.01" value={jumlahVerifikasi} onChange={(e) => setJumlahVerifikasi(e.target.value)} placeholder={t.jumlah_aktual ? `Aktual: ${t.jumlah_aktual}` : ''} /></Field>
                    <Field label="Alasan Koreksi/Keterangan"><input type="text" value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Opsional jika ada koreksi" /></Field>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button className="btn btn-primary" disabled={busy}>Simpan & Buat Penerimaan</button>
                    <button type="button" className="btn btn-secondary" onClick={() => setVerOpen(false)}>Batal</button>
                  </div>
                </form>
              )}
            </div>
          )}
          
        </div>
        <div className="modal-foot">
          {t && ['menunggu_berangkat','berangkat','tiba_supplier'].includes(t.status) && <button className="btn btn-danger" onClick={batal}>Batalkan Tugas</button>}
          <button className="btn btn-secondary" onClick={onClose}>Tutup</button>
        </div>
      </div>
    </div>
  );
}

export default function TugasPengambilanAdmin() {
  const { data, loading, refresh } = useData('/api/tugas-pengambilan');
  const { data: suppliersData, refresh: suppliersRefresh } = useData('/api/master/suppliers');
  const suppliers = Array.isArray(suppliersData) ? suppliersData : (suppliersData?.data || []);
  const { data: jenisData, refresh: jenisRefresh } = useData('/api/master/jenis-solar');
  const jenis = Array.isArray(jenisData) ? jenisData : (jenisData?.data || []);
  const { data: tangki } = useData('/api/master/tangki');
  const { busy, run } = useMutate();
  const [show, setShow] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [alert, setAlert] = useState(null);
  const [form, setForm] = useState({ assigned_to_id: '', supplier_id: '', jenis_solar_id: '', tangki: [{ tangki_id: '', jumlah_rencana: '' }], jumlah_rencana: '', tanggal_tugas: '', langsung_verifikasi: false, unit: '', estimasi_hari: 0, estimasi_jam: 1 });
  const [buktiUrl, setBuktiUrl] = useState('');
  const [uploadingBukti, setUploadingBukti] = useState(false);
  const [supplierText, setSupplierText] = useState('');
  const [assignedText, setAssignedText] = useState('');
  const [assignedTruck, setAssignedTruck] = useState(null);
  const [showJenisModal, setShowJenisModal] = useState(false);
  const [jenisBaru, setJenisBaru] = useState({ kode: '', nama: '' });

  const selectedDate = form.tanggal_tugas || new Date().toLocaleDateString('en-CA');
  const { data: assigneesData } = useData(show ? `/api/tugas-pengambilan/assignees?tanggal=${selectedDate}` : null, [show, selectedDate]);
  const kaptenSupir = (Array.isArray(assigneesData?.data) ? assigneesData.data : []).map((u) => ({
    ...u,
    busy: !!u.busy,
  }));

  useEffect(() => {
    const data = Array.isArray(tangki) ? tangki : (tangki?.data || []);
    const mahkota = data.find((t) => t.kode === 'Oil Barge JBSM Mahkota Oil');
    if (mahkota) {
      setForm((f) => {
        const rows = f.tangki || [];
        if (rows.length && !rows[0].tangki_id) {
          const next = [...rows];
          next[0] = { ...next[0], tangki_id: mahkota.id };
          return { ...f, tangki: next };
        }
        return f;
      });
    }
  }, [tangki]);

  const rows = Array.isArray(data) ? data : data?.data || [];
  const [sortKey, setSortKey] = useState('tanggal_tugas');
  const [sortDir, setSortDir] = useState('desc');
  const toggleSort = (key) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('asc'); }
  };
  const sortIndicator = (key) => (sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '');
  const sortedRows = [...rows].sort((a, b) => {
    let va = a[sortKey]; let vb = b[sortKey];
    if (sortKey === 'tanggal_tugas') { va = va ? new Date(va).getTime() : 0; vb = vb ? new Date(vb).getTime() : 0; }
    else if (typeof va === 'string') { va = va.toLowerCase(); vb = (vb || '').toLowerCase(); }
    if (va < vb) return sortDir === 'asc' ? -1 : 1;
    if (va > vb) return sortDir === 'asc' ? 1 : -1;
    return 0;
  });
  const save = async (e) => {
    e.preventDefault();
    // Resolve supplier_id dari teks
    let sid = form.supplier_id;
    if (!sid) {
      const q = supplierText.trim();
      if (!q) { setAlert({ type: 'danger', msg: 'Supplier wajib diisi.' }); return; }
      let exact = suppliers.find((s) => s.nama.toLowerCase() === q.toLowerCase());
      if (!exact) {
        const cands = suppliers.filter((s) => (s.nama || '').toLowerCase().includes(q.toLowerCase()));
        if (cands.length === 1) exact = cands[0];
        else if (cands.length > 1) {
          setAlert({ type: 'danger', msg: `Beberapa supplier cocok: ${cands.map((s) => s.nama).join(', ')}. Pilih salah satu dari daftar.` });
          return;
        }
      }
      if (exact) sid = exact.id;
      else {
        try {
          const r = await run('post', '/api/master/suppliers', { nama: q });
          suppliersRefresh();
          sid = r.id;
          setAlert({ type: 'success', msg: `Supplier "${r.nama || q}" ditambahkan otomatis.` });
        } catch (err) { setAlert({ type: 'danger', msg: err.message }); return; }
      }
    }
    if (!sid) { setAlert({ type: 'danger', msg: 'Supplier wajib diisi.' }); return; }
    if (!form.assigned_to_id) { setAlert({ type: 'danger', msg: 'Kapten/Supir wajib dipilih dari rekomendasi.' }); return; }
    const tangkiData = Array.isArray(tangki) ? tangki : (tangki?.data || []);
    const mahkota = tangkiData.find((t) => t.kode === 'Oil Barge JBSM Mahkota Oil');
    const spob = tangkiData.find((t) => t.kode === 'SPOB Bintang Samudera 002');
    let adjusted = (form.tangki || []).map((row) => ({ ...row }));
    if (mahkota && spob) {
      for (const row of adjusted) {
        if (row.tangki_id === mahkota.id) {
          const sisa = Number(mahkota.kapasitas) - Number(mahkota.stok_saat_ini);
          if (Number(row.jumlah_rencana) > 0 && Number(row.jumlah_rencana) > sisa) {
            const already = adjusted.some((r) => r.tangki_id === spob.id);
            if (!already) row.tangki_id = spob.id;
          }
        }
      }
    }
    const tangkiPayload = adjusted.filter((t) => t.tangki_id).map((t) => ({ tangki_id: t.tangki_id, jumlah_rencana: Number(t.jumlah_rencana) }));
    if (!tangkiPayload.length) { setAlert({ type: 'danger', msg: 'Minimal satu tangki tujuan wajib dipilih.' }); return; }
    if (tangkiPayload.some((t) => !Number.isFinite(t.jumlah_rencana) || t.jumlah_rencana <= 0)) { setAlert({ type: 'danger', msg: 'Jumlah rencana tiap tangki harus > 0.' }); return; }
    const tangkiIds = tangkiPayload.map((t) => String(t.tangki_id));
    if (new Set(tangkiIds).size !== tangkiIds.length) {
      setAlert({ type: 'danger', msg: 'Tangki tujuan tidak boleh duplikat. Pilih tangki yang berbeda untuk setiap baris.' });
      return;
    }
    const totalTangki = tangkiPayload.reduce((a, t) => a + t.jumlah_rencana, 0);
    const selectedAssignee = kaptenSupir.find((u) => u.id === form.assigned_to_id);
    if (selectedAssignee?.busy) {
      setAlert({ type: 'danger', msg: `${selectedAssignee.nama} sudah memiliki tugas aktif pada tanggal ${selectedDate}. Pilih tanggal lain atau selesaikan/batalkan tugas sebelumnya.` });
      return;
    }
    if (assignedTruck?.kapasitas != null && Number.isFinite(Number(assignedTruck.kapasitas)) && Number(assignedTruck.kapasitas) > 0 && totalTangki > Number(assignedTruck.kapasitas)) {
      const cap = Number(assignedTruck.kapasitas);
      setAlert({ type: 'danger', msg: `Kapasitas truk tidak mencukupi. ${assignedTruck.kode_truk || 'Truk'} (${assignedTruck.nomor_polisi || '-'}, ${fmtNum(cap)} L) tidak dapat mengangkut ${fmtNum(totalTangki)} L. Pecah tugas atau pilih unit lain.` });
      return;
    }
    const jid = form.jenis_solar_id;
    if (!jid) { setAlert({ type: 'danger', msg: 'Jenis solar wajib diisi.' }); return; }
    const estHari = Number(form.estimasi_hari);
    const estJam = Number(form.estimasi_jam);
    if (!Number.isInteger(estHari) || !Number.isInteger(estJam) || estHari < 0 || estJam < 0 || estJam > 23 || (estHari === 0 && estJam === 0)) {
      setAlert({ type: 'danger', msg: 'Estimasi durasi wajib diisi (hari >= 0, jam 0-23, total > 0).' }); return;
    }
    try {
      if (form.langsung_verifikasi && !buktiUrl) { setAlert({ type: 'danger', msg: 'Bukti pengambilan wajib diupload untuk langsung verifikasi.' }); return; }
      const res = await run('post', '/api/tugas-pengambilan', { ...form, supplier_id: sid, jenis_solar_id: jid, tangki: tangkiPayload, jumlah_rencana: totalTangki, estimasi_hari: estHari, estimasi_jam: estJam, langsung_verifikasi: form.langsung_verifikasi, bukti_pengambilan_url: form.langsung_verifikasi ? buktiUrl : undefined });
      if (form.langsung_verifikasi) {
        const pnArr = Array.isArray(res?.penerimaan) ? res.penerimaan : (res?.penerimaan ? [res.penerimaan] : []);
        const pnNomor = pnArr.length > 1
          ? `${pnArr[0].nomor} … ${pnArr[pnArr.length - 1].nomor} (${pnArr.length} penerimaan)`
          : (pnArr[0]?.nomor || '');
        setAlert({ type: 'success', msg: `Tugas dibuat & penerimaan ${pnNomor} divalidasi, stok masuk.` });
      } else {
        setAlert({ type: 'success', msg: 'Tugas pengambilan dibuat.' });
      }
      setShow(false);
      setForm({ assigned_to_id: '', supplier_id: '', jenis_solar_id: '', tangki: [{ tangki_id: '', jumlah_rencana: '' }], jumlah_rencana: '', tanggal_tugas: '', langsung_verifikasi: false, unit: '', estimasi_hari: 0, estimasi_jam: 1 });
      setBuktiUrl('');
      setSupplierText('');
      setAssignedText('');
      setAssignedTruck(null);
      refresh();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const saveJenisBaru = async (e) => {
    e.preventDefault();
    const nama = String(jenisBaru.nama || '').trim();
    const kode = String(jenisBaru.kode || '').trim();
    if (!nama) { setAlert({ type: 'danger', msg: 'Nama jenis solar wajib diisi.' }); return; }
    const existing = jenis.find((j) => (j.nama || '').toLowerCase() === nama.toLowerCase());
    if (existing) {
      setForm((f) => ({ ...f, jenis_solar_id: existing.id }));
      setShowJenisModal(false);
      setAlert({ type: 'success', msg: `Jenis solar "${existing.nama}" sudah ada dan dipilih.` });
      return;
    }
    try {
      const r = await run('post', '/api/master/jenis-solar', { nama, ...(kode ? { kode } : {}) });
      await jenisRefresh();
      const newId = r?.id || r?.data?.id;
      if (newId) setForm((f) => ({ ...f, jenis_solar_id: newId }));
      setShowJenisModal(false);
      setAlert({ type: 'success', msg: `Jenis solar "${r?.nama || nama}" ditambahkan & dipilih.` });
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  return (
    <div>
      <PageHead title="Tugas Pengambilan" subtitle="Buat tugas pengambilan solar untuk Kapten/Supir (Jalur A)" actions={[<button key="add" className="btn btn-primary" onClick={() => { setShow(true); setAlert(null); }}><Icon name="plus" size={14} />Buat Tugas</button>]} />
      {alert && <Alert type={alert.type}>{alert.msg}</Alert>}
      {loading ? <Spinner /> : rows.length === 0 ? <div className="card"><EmptyState title="Belum ada tugas pengambilan" /></div> : (
        <div className="card">
          <div className="table-wrap"><table className="data-table">
            <thead><tr>
              <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('nomor')}>Nomor{sortIndicator('nomor')}</th>
              <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('tanggal_tugas')}>Tanggal{sortIndicator('tanggal_tugas')}</th>
              <th>Ditugaskan</th><th>Unit</th><th>Supplier</th><th>Jenis</th><th>Tangki Tujuan</th><th>Rencana</th><th>Status</th>
            </tr></thead>
            <tbody>{sortedRows.map(t => (
              <tr key={t.id}>
                <td className="mono"><button type="button" className="link-num" onClick={() => setDetailId(t.id)}>{t.nomor}</button></td>
                <td>{fmtDate(t.tanggal_tugas)}</td>
                <td>{t.assigned_nama} <span className="faint">({t.assigned_role})</span></td>
                 <td>{t.unit || '�'}</td>
                <td>{t.supplier_nama}</td>
                <td>{t.jenis_solar_nama}</td>
                <td className="mono" title={t.tangki_nama || ''} style={{ whiteSpace: 'nowrap' }}>
                  {Array.isArray(t.tangki_detail) && t.tangki_detail.length > 1
                    ? `${t.tangki_detail[0].kode} +${t.tangki_detail.length - 1} tangki`
                    : (t.tangki_nama || '—')}
                </td>
                <td>{fmtNum(t.jumlah_rencana)} L</td>
                <td><StatusBadge status={t.status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}

    {show && (
      <div className="modal-overlay open" onClick={() => setShow(false)}>
        <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
          <form className="modal-body" onSubmit={save}>
            <div className="modal-head">
              <h4>Buat Tugas Pengambilan</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setShow(false)}><Icon name="x" size={16} /></button>
            </div>
            <div className="form-grid">
              <Field label="Ditugaskan ke (Kapten/Supir)" required>
                <Combobox
                  options={kaptenSupir}
                  label={(u) => `${u.nama} (${u.role})${u.busy ? ' — sedang bertugas' : ''}`}
                  placeholder="Ketik nama kapten/supir"
                  hint="Tidak ada rekomendasi cocok."
                  onSelect={(u) => {
                    const unitVal = u.unit || (u.role === 'kapten' ? 'SPOB Bintang Samudera 002' : '');
                    const cap = u.kapasitas != null ? Number(u.kapasitas) : null;
                    const trInfo = (u.role === 'supir' && Number.isFinite(cap)) ? { kode_truk: u.kode_truk, nomor_polisi: u.nomor_polisi, kapasitas: cap } : null;
                    setAssignedTruck(trInfo);
                    setAssignedText(`${u.nama} (${u.role})`);
                    setForm((f) => ({ ...f, assigned_to_id: u.id, unit: unitVal || f.unit }));
                  }}
                  onTyping={(t) => { setAssignedText(t); setAssignedTruck(null); setForm((f) => ({ ...f, assigned_to_id: '' })); }}
                />
              </Field>
              <Field label="Unit yang Digunakan">
              <input value={form.unit || ''} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="Otomatis dari petugas (bisa diubah)" />
              {assignedTruck?.kapasitas != null && (
                <div className="faint" style={{ fontSize: 12, marginTop: 4 }}>
                  Kapasitas truk: <strong>{fmtNum(assignedTruck.kapasitas)} L</strong>
                </div>
              )}
            </Field>
            <Field label="Tanggal Tugas"><input type="date" value={form.tanggal_tugas} onChange={(e) => setForm({ ...form, tanggal_tugas: e.target.value })} /></Field>
              <Field label="Estimasi Durasi (Hari)" required>
                <input type="number" min="0" step="1" value={form.estimasi_hari} onChange={(e) => setForm({ ...form, estimasi_hari: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0) })} required />
              </Field>
              <Field label="Estimasi Durasi (Jam)" required>
                <input type="number" min="0" max="23" step="1" value={form.estimasi_jam} onChange={(e) => setForm({ ...form, estimasi_jam: e.target.value === '' ? '' : Math.min(23, Math.max(0, parseInt(e.target.value, 10) || 0)) })} required />
              </Field>
              {(() => { const h = Number(form.estimasi_hari); const j = Number(form.estimasi_jam); const valid = Number.isFinite(h)&&Number.isFinite(j)&&h>=0&&j>=0&&j<=23&&(h>0||j>0); return <div className="span-2" style={{ fontSize: 12, color: valid ? 'var(--text-muted)' : 'var(--danger, #dc2626)' }}>{valid ? <>Estimasi: <strong>{h} hari {j} jam</strong></> : 'Estimasi durasi wajib diisi (total > 0).'}</div>; })()}
              <Field label="Supplier" required>
                <Combobox
                  options={suppliers}
                  label={(s) => `${s.kode_supplier ? s.kode_supplier + ' · ' : ''}${s.nama}`}
                  placeholder="Ketik nama supplier — rekomendasi muncul otomatis"
                  hint="Tidak ada rekomendasi cocok untuk supplier."
                  onSelect={(s) => { setSupplierText(s.nama); setForm((f) => ({ ...f, supplier_id: s.id })); }}
                  onTyping={(t) => { setSupplierText(t); setForm((f) => ({ ...f, supplier_id: '' })); }}
                  onCreate={async (q) => {
                    const existing = suppliers.find((s) => (s.nama || '').toLowerCase() === q.toLowerCase());
                    if (existing) { setSupplierText(existing.nama); setForm((f) => ({ ...f, supplier_id: existing.id })); return; }
                    if (!confirm(`Tambah supplier baru "${q}"?`)) return;
                    try {
                      const r = await run('post', '/api/master/suppliers', { nama: q });
                      suppliersRefresh();
                      setSupplierText(q);
                      setForm((f) => ({ ...f, supplier_id: r.id }));
                      setAlert({ type: 'success', msg: `Supplier "${r.nama || q}" ditambahkan & dipilih.` });
                    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
                  }}
                  createLabel={(t) => `Tambah supplier baru: "${t}"`}
                />
              </Field>
              <Field label="Jenis Solar" required>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select
                    value={form.jenis_solar_id}
                    onChange={(e) => setForm((f) => ({ ...f, jenis_solar_id: e.target.value }))}
                    required
                    style={{ flex: 1 }}
                  >
                    <option value="">Pilih jenis solar...</option>
                    {jenis.map((j) => <option key={j.id} value={j.id}>{j.nama}{j.kode ? ` (${j.kode})` : ''}</option>)}
                  </select>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setJenisBaru({ kode: '', nama: '' }); setShowJenisModal(true); }}>
                    <Icon name="plus" size={12} />Tambah
                  </button>
                </div>
              </Field>
              <div className="span-2">
                <Field label="Tangki Tujuan & Jumlah Rencana (L)" required>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {(() => {
                      const allTangki = Array.isArray(tangki) ? tangki : (tangki?.data || []);
                      const selectedIds = new Set((form.tangki || []).map((r) => String(r.tangki_id || '')).filter(Boolean));
                      const canAddTangki = allTangki.some((tk) => !selectedIds.has(String(tk.id)));
                      return (
                        <>
                          {(form.tangki || []).map((row, idx) => {
                            const otherSelected = new Set((form.tangki || []).filter((_, i) => i !== idx).map((r) => String(r.tangki_id || '')).filter(Boolean));
                            const options = allTangki.filter((tk) => !otherSelected.has(String(tk.id)));
                            return (
                              <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                <select value={row.tangki_id} onChange={(e) => {
                                  const next = [...form.tangki];
                                  next[idx] = { ...next[idx], tangki_id: e.target.value };
                                  setForm({ ...form, tangki: next });
                                }} required style={{ flex: 2 }}>
                                  <option value="">Pilih tangki...</option>
                                  {options.map(tk => <option key={tk.id} value={tk.id}>{tk.kode} (stok: {fmtNum(Number(tk.stok_saat_ini) || 0)} L)</option>)}
                                </select>
                                <input type="number" step="0.01" min="0.01" value={row.jumlah_rencana} placeholder="Jumlah L" onChange={(e) => {
                                  const next = [...form.tangki];
                                  next[idx] = { ...next[idx], jumlah_rencana: e.target.value };
                                  setForm({ ...form, tangki: next });
                                }} required style={{ flex: 1 }} />
                                {(form.tangki || []).length > 1 && (
                                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => {
                                    const next = form.tangki.filter((_, i) => i !== idx);
                                    setForm({ ...form, tangki: next.length ? next : [{ tangki_id: '', jumlah_rencana: '' }] });
                                  }}><Icon name="x" size={12} /></button>
                                )}
                              </div>
                            );
                          })}
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button type="button" className="btn btn-secondary btn-sm" disabled={!canAddTangki} onClick={() => setForm({ ...form, tangki: [...(form.tangki || []), { tangki_id: '', jumlah_rencana: '' }] })}><Icon name="plus" size={12} />Tambah Tangki</button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => {
                        const tangkiData = (Array.isArray(tangki) ? tangki : (tangki?.data || []));
                        const rows = form.tangki || [];
                        const selectedIdx = rows.map((r, i) => r.tangki_id ? i : -1).filter((i) => i >= 0);
                        if (!selectedIdx.length) { setAlert({ type: 'danger', msg: 'Pilih tangki terlebih dahulu.' }); return; }
                        const total = rows.reduce((a, r) => a + (Number(r.jumlah_rencana) || 0), 0);
                        if (total <= 0) { setAlert({ type: 'danger', msg: 'Isi total/jumlah rencana terlebih dahulu.' }); return; }
                        const sisaList = selectedIdx.map((i) => {
                          const tk = tangkiData.find((x) => x.id === rows[i].tangki_id);
                          return Math.max(0, (Number(tk?.kapasitas) || 0) - (Number(tk?.stok_saat_ini) || 0));
                        });
                        const totalSisa = sisaList.reduce((a, b) => a + b, 0);
                        if (totalSisa <= 0) { setAlert({ type: 'danger', msg: 'Sisa kapasitas tangki terpilih 0.' }); return; }
                        const useTotal = Math.min(total, totalSisa);
                        let alloc = sisaList.map((s) => Math.round((useTotal * s / totalSisa) * 100) / 100);
                        const diff = Math.round((useTotal - alloc.reduce((a, b) => a + b, 0)) * 100) / 100;
                        if (alloc.length) alloc[alloc.length - 1] = Math.round((alloc[alloc.length - 1] + diff) * 100) / 100;
                        const next = [...rows];
                        let ai = 0;
                        for (let i = 0; i < next.length; i++) {
                          if (next[i].tangki_id) {
                            next[i] = { ...next[i], jumlah_rencana: String(alloc[ai++]) };
                          }
                        }
                        setForm({ ...form, tangki: next });
                        setAlert({ type: 'success', msg: `Jumlah dibagi otomatis sesuai sisa kapasitas (total ${fmtNum(useTotal)} L).` });
                      }}><Icon name="plus" size={12} />Bagi Otomatis</button>
                    </div>
                        </>
                      );
                    })()}
                    {(() => {
                      const total = (form.tangki || []).reduce((a, t) => a + (Number(t.jumlah_rencana) || 0), 0);
                      const cap = assignedTruck?.kapasitas != null ? Number(assignedTruck.kapasitas) : null;
                      const over = cap != null && Number.isFinite(cap) && cap > 0 && total > cap;
                      return (
                        <div style={{ fontSize: 12, color: over ? 'var(--danger, #dc2626)' : 'var(--text-muted)' }}>
                          Total: {fmtNum(total)} L{over ? ` — melebihi kapasitas truk ${fmtNum(cap)} L` : ''}
                        </div>
                      );
                    })()}
                  </div>
                </Field>
              </div>
              <div className="span-2">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.langsung_verifikasi} onChange={(e) => { setForm({ ...form, langsung_verifikasi: e.target.checked }); if (!e.target.checked) setBuktiUrl(''); }} />
                  Langsung verifikasi (tanpa pengambilan lapangan) — buat penerimaan sekaligus
                </label>
              </div>
                 {form.langsung_verifikasi && (
                   <div style={{ marginTop: 8, padding: 10, border: '1px dashed var(--border)', borderRadius: 6 }}>
                     <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Bukti Pengambilan (opsional)</div>
                     <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                       Wajib upload nota/serah terima dari supplier untuk langsung verifikasi.
                     </div>
                     {buktiUrl ? (
                       <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                         <a className="btn btn-secondary btn-sm" href={buktiUrl} target="_blank" rel="noreferrer">Lihat Bukti</a>
                         <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBuktiUrl('')}>Hapus</button>
                       </div>
                     ) : (
                       <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                         {uploadingBukti ? 'Mengunggah...' : 'Pilih File Bukti'}
                         <input type="file" accept="image/*,.pdf" style={{ display: 'none' }} disabled={uploadingBukti}
                           onChange={async (e) => {
                             const file = e.target.files?.[0];
                             if (!file) return;
                             setUploadingBukti(true);
                             try {
                               const r = await api.upload('/api/upload', file);
                               setBuktiUrl(r.url);
                             } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
                             finally { setUploadingBukti(false); e.target.value = ''; }
                           }} />
                       </label>
                     )}
                   </div>
                 )}
            </div>
            <div className="modal-foot" style={{}}>
              <button type="button" className="btn btn-secondary" onClick={() => setShow(false)}>Batal</button>
              <button className="btn btn-primary" disabled={busy || (form.langsung_verifikasi && !buktiUrl)}>Buat Tugas</button>
            </div>
          </form>
        </div>
      </div>
    )}

    {showJenisModal && (
      <div className="modal-overlay open" onClick={() => setShowJenisModal(false)}>
        <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
          <form className="modal-body" onSubmit={saveJenisBaru}>
            <div className="modal-head">
              <h4>Tambah Jenis Solar</h4>
              <button type="button" className="btn btn-ghost" onClick={() => setShowJenisModal(false)}><Icon name="x" size={16} /></button>
            </div>
            <div className="form-grid">
              <Field label="Nama Jenis Solar" required>
                <input value={jenisBaru.nama} onChange={(e) => setJenisBaru((f) => ({ ...f, nama: e.target.value }))} placeholder="Contoh: Solar Industri" autoFocus />
              </Field>
              <Field label="Kode (opsional)">
                <input value={jenisBaru.kode} onChange={(e) => setJenisBaru((f) => ({ ...f, kode: e.target.value }))} placeholder="Contoh: HSD" />
              </Field>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setShowJenisModal(false)}>Batal</button>
              <button className="btn btn-primary" disabled={busy}>Simpan & Pilih</button>
            </div>
          </form>
        </div>
      </div>
    )}

    <DetailModal id={detailId} onClose={() => setDetailId(null)} onRefresh={refresh} />
  </div>
  );
}


