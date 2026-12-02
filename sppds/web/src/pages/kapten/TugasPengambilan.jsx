import { useState } from 'react';
import { useData, useMutate, fmtNum, fmtDate } from '../../hooks/useData';
import { PageHead, Spinner, EmptyState, Alert, Field } from '../../components/ui/common';
import { StatusBadge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import { api } from '../../api/client';

function DetailModal({ id, onClose, onRefresh }) {
  const { data: t, loading, refresh } = useData(id ? `/api/tugas-pengambilan/${id}` : null, [id]);
  const { busy, run } = useMutate();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({ bukti_pengambilan_url: '', jumlah_aktual: '', catatan_lapangan: '' });
  const [alert, setAlert] = useState(null);

  const uploadFile = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const r = await api.upload('/api/upload', file);
      setForm((f) => ({ ...f, bukti_pengambilan_url: r.url }));
      setAlert({ type: 'success', msg: 'File bukti berhasil diupload.' });
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
    finally { setUploading(false); }
  };

  const berangkat = async () => {
    try {
      await run('put', `/api/tugas-pengambilan/${id}/berangkat`);
      setAlert({ type: 'success', msg: 'Status: Berangkat.' });
      await refresh(); onRefresh?.();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const tiba = async () => {
    try {
      await run('put', `/api/tugas-pengambilan/${id}/tiba`);
      setAlert({ type: 'success', msg: 'Status: Tiba di supplier.' });
      await refresh(); onRefresh?.();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  const upload = async (e) => {
    e.preventDefault();
    try {
      await run('put', `/api/tugas-pengambilan/${id}/upload-bukti`, { ...form, jumlah_aktual: Number(form.jumlah_aktual) });
      setAlert({ type: 'success', msg: 'Bukti & jumlah aktual terkirim, menunggu verifikasi admin.' });
      setUploadOpen(false);
      await refresh(); onRefresh?.();
    } catch (err) { setAlert({ type: 'danger', msg: err.message }); }
  };

  if (!id) return null;
  return (
    <div className="modal-overlay open" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620 }}>
        <div className="modal-head">
          <h4>Detail Tugas {t ? `— ${t.nomor}` : ''}</h4>
          <button className="btn btn-ghost" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <div className="modal-body">
          {loading ? <Spinner /> : !t ? <EmptyState title="Tidak ditemukan" /> : (
            <div>
              {alert && <Alert type={alert.type}>{alert.msg}</Alert>}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <StatusBadge status={t.status} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px', marginBottom: 14 }}>
                <div><div className="faint" style={{ fontSize: 11 }}>Supplier</div><div>{t.supplier_nama}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jenis Solar</div><div>{t.jenis_solar_nama}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Tangki Tujuan</div><div>{t.tangki_nama}</div></div>
                <div><div className="faint" style={{ fontSize: 11 }}>Jumlah Rencana</div><div>{fmtNum(t.jumlah_rencana)} L</div></div>
              </div>
              {t.keterangan_batal && (
                <Alert type="danger">Alasan pembatalan: {t.keterangan_batal}</Alert>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                {t.status === 'menunggu_berangkat' && <button className="btn btn-primary" disabled={busy} onClick={berangkat}>Berangkat</button>}
                {t.status === 'berangkat' && <button className="btn btn-primary" disabled={busy} onClick={tiba}>Tiba di Supplier</button>}
                {t.status === 'tiba_supplier' && !uploadOpen && <button className="btn btn-primary" onClick={() => setUploadOpen(true)}>Upload Bukti & Jumlah Aktual</button>}
              </div>
              {uploadOpen && (
                <form onSubmit={upload} className="card" style={{ padding: 12 }}>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>Upload Bukti Pengambilan</div>
                  <div className="form-grid">
                    <Field label="Upload File Bukti (JPG/PNG/PDF, max 5MB)">
                      <input type="file" accept="image/*,application/pdf" disabled={uploading} onChange={(e) => uploadFile(e.target.files?.[0])} />
                      {uploading && <div className="faint" style={{ fontSize: 12, marginTop: 4 }}>Mengupload...</div>}
                    </Field>
                    <Field label="URL Bukti (otomatis dari upload atau tempel link)" required><input value={form.bukti_pengambilan_url} onChange={(e) => setForm({ ...form, bukti_pengambilan_url: e.target.value })} required placeholder="https://... atau /uploads/..." /></Field>
                    <Field label="Jumlah Aktual (L)" required><input type="number" step="0.01" value={form.jumlah_aktual} onChange={(e) => setForm({ ...form, jumlah_aktual: e.target.value })} required /></Field>
                    <div className="span-2"><Field label="Catatan Lapangan"><input value={form.catatan_lapangan} onChange={(e) => setForm({ ...form, catatan_lapangan: e.target.value })} /></Field></div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button className="btn btn-primary" disabled={busy}>Kirim</button>
                    <button type="button" className="btn btn-secondary" onClick={() => setUploadOpen(false)}>Batal</button>
                  </div>
                </form>
              )}
              {t.status === 'menunggu_verifikasi_admin' && <div className="faint" style={{ fontSize: 12 }}>Menunggu verifikasi Admin Kantor.</div>}
              {t.status === 'diverifikasi' && <div className="faint" style={{ fontSize: 12 }}>Sudah diverifikasi, penerimaan telah dibuat.</div>}
            </div>
          )}
          
        </div>
        <div className="modal-foot">
          <button className="btn btn-secondary" onClick={onClose}>Tutup</button>
        </div>
      </div>
    </div>
  );
}

export default function KaptenTugasPengambilan() {
  const { data, loading, refresh } = useData('/api/tugas-pengambilan');
  const [detailId, setDetailId] = useState(null);
  const rows = Array.isArray(data) ? data : data?.data || [];

  return (
    <div>
      <PageHead title="Tugas Pengambilan Saya" subtitle="Jalur A — pengambilan solar dari supplier" />
      {loading ? <Spinner /> : rows.length === 0 ? <div className="card"><EmptyState title="Belum ada tugas pengambilan" /></div> : (
        <div className="card">
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Nomor</th><th>Tanggal</th><th>Supplier</th><th>Jenis</th><th>Tangki Tujuan</th><th>Rencana</th><th>Status</th></tr></thead>
            <tbody>{rows.map(t => (
              <tr key={t.id}>
                <td className="mono"><button type="button" className="link-num" onClick={() => setDetailId(t.id)}>{t.nomor}</button></td>
                <td>{fmtDate(t.tanggal_tugas)}</td>
                <td>{t.supplier_nama}</td>
                <td>{t.jenis_solar_nama}</td>
                <td className="mono">{t.tangki_nama}</td>
                <td>{fmtNum(t.jumlah_rencana)} L</td>
                <td><StatusBadge status={t.status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
      <DetailModal id={detailId} onClose={() => setDetailId(null)} onRefresh={refresh} />
    </div>
  );
}


