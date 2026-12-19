import { useState } from 'react';
import { api } from '../../api/client';
import BuktiPreview from './BuktiPreview';

export default function BuktiUpload({ value, onChange, label = 'Bukti', accept = 'image/*,application/pdf', disabled = false, hint, allowClear = false }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const upload = async (file) => {
    if (!file) return;
    setErr('');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const r = await api.upload('/api/upload', fd);
      onChange?.(r.url, r);
    } catch (e) {
      setErr(e.message || 'Gagal upload bukti.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {label && <div className="faint" style={{ fontSize: 11, marginBottom: 4 }}>{label}</div>}
      {value ? <BuktiPreview url={value} label={label} /> : <span className="faint">Belum ada</span>}
      {hint && <div className="faint" style={{ fontSize: 11, marginTop: 4 }}>{hint}</div>}
      {err && <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>{err}</div>}
      {!disabled && (
        <div style={{ marginTop: 6, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="btn btn-secondary btn-sm" style={{ cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1 }}>
            {busy ? 'Mengunggah...' : (value ? 'Ganti Bukti' : 'Upload Bukti')}
            <input type="file" accept={accept} style={{ display: 'none' }} disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value=''; }} />
          </label>
          {value && allowClear && <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange?.('')}>Hapus</button>}
        </div>
      )}
    </div>
  );
}
