import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { Icon } from '../components/ui/Icon';

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin Kantor' },
  { value: 'pimpinan', label: 'Pimpinan / Manajer' },
  { value: 'kapten', label: 'Kapten Kapal' },
  { value: 'jetty', label: 'Petugas Jetty' },
  { value: 'supir', label: 'Supir Truk' },
  { value: 'kernet', label: 'Kernet' },
];

const initial = {
  nama: '',
  username: '',
  password: '',
  confirmPassword: '',
  role: 'admin',
  telepon: '',
  email: '',
  catatan: '',
};

export default function RequestAccount() {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showCatatan, setShowCatatan] = useState(false);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (form.password !== form.confirmPassword) {
      setError('Konfirmasi password tidak sama.');
      return;
    }

    setBusy(true);
    try {
      const res = await api.post('/api/auth/account-requests', {
        nama: form.nama.trim(),
        username: form.username.trim(),
        password: form.password,
        role: form.role,
        telepon: form.telepon.trim(),
        email: form.email.trim(),
        catatan: form.catatan.trim(),
      });
      setSuccess(res?.message || 'Permintaan akun berhasil dikirim.');
      setForm(initial);
      setShowCatatan(false);
    } catch (err) {
      setError(err.message || 'Gagal mengirim permintaan akun.');
    } finally {
      setBusy(false);
    }
  };

  if (success) {
    return (
      <div className="login-page">
        <div className="login-card" style={{ maxWidth: 560 }}>
          <div className="login-head">
            <div className="logo">
              <img src="/logo-jbsm.png" alt="Logo JBSM" className="brand-avatar" />
              <div>
                <h1>SPPDS</h1>
              </div>
            </div>
            <p>Permintaan Akun Baru</p>
          </div>

          <div className="login-body" style={{ textAlign: 'center', paddingTop: 28, paddingBottom: 28 }}>
            <div style={{
              width: 56, height: 56, borderRadius: '50%',
              background: 'rgba(22, 163, 74, 0.12)', color: '#16a34a',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              marginBottom: 16,
            }}>
              <Icon name="check" size={28} />
            </div>
            <h2 style={{ margin: '0 0 8px', fontSize: 22 }}>Permintaan Akun Terkirim</h2>
            <p style={{ margin: '0 0 6px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
              {success}
            </p>
            <p className="faint" style={{ margin: '0 0 20px', fontSize: 13, lineHeight: 1.6 }}>
              Status persetujuan atau penolakan akan dikirim ke email yang Anda daftarkan.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link to="/login" className="btn btn-primary">Kembali ke Login</Link>
              <button type="button" className="btn btn-secondary" onClick={() => { setSuccess(''); setError(''); }}>
                Ajukan Akun Lain
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="login-page ra-page">
      <div className="login-card ra-card" style={{ maxWidth: 560 }}>
        <div className="login-head">
          <div className="logo">
            <img src="/logo-jbsm.png" alt="Logo JBSM" className="brand-avatar" />
            <div>
              <h1>SPPDS</h1>
            </div>
          </div>
          <p>Permintaan Akun Baru</p>
        </div>

        <form className="login-body" onSubmit={submit}>
          {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}><Icon name="alert" size={16} />{error}</div>}

          <div className="form-grid ra-form">
            <div className="field span-2">
              <label>Nama Lengkap *</label>
              <input value={form.nama} onChange={(e) => set('nama', e.target.value)} placeholder="Nama sesuai identitas" required />
            </div>
            <div className="field">
              <label>Username *</label>
              <input value={form.username} onChange={(e) => set('username', e.target.value)} placeholder="contoh: budi.jetty" required autoComplete="username" />
            </div>
            <div className="field">
              <label>Role yang Diminta *</label>
              <select value={form.role} onChange={(e) => set('role', e.target.value)}>
                {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Password *</label>
              <input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="Minimal sesuai kebijakan sistem" required autoComplete="new-password" />
            </div>
            <div className="field">
              <label>Konfirmasi Password *</label>
              <input type="password" value={form.confirmPassword} onChange={(e) => set('confirmPassword', e.target.value)} placeholder="Ulangi password" required autoComplete="new-password" />
            </div>
            <div className="field">
              <label>Email *</label>
              <input type="email" aria-describedby="ra-email-hint" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="nama@email.com" required />
            </div>
            <div className="field">
              <label>Telepon</label>
              <input value={form.telepon} onChange={(e) => set('telepon', e.target.value)} placeholder="08..." />
            </div>
            <div className="span-2 ra-hint" id="ra-email-hint">Untuk notifikasi persetujuan/penolakan akun. Satu email hanya untuk satu akun.</div>
            <div className="field span-2 ra-optional">
              <button
                type="button"
                className="pl-optional-head ra-optional-head"
                aria-expanded={showCatatan}
                aria-controls="ra-catatan-body"
                onClick={() => setShowCatatan((v) => !v)}
              >
                <span className="pl-optional-label"><Icon name="chevronDown" size={14} />Catatan tambahan (opsional)</span>
                <span className={`pl-optional-state${(showCatatan || form.catatan.trim()) ? ' has-val' : ''}`}>
                  {showCatatan ? 'Sembunyikan' : form.catatan.trim() ? 'Terisi' : 'Tidak wajib'}
                </span>
              </button>
              <div className={`ra-optional-body${showCatatan ? ' open' : ''}`} id="ra-catatan-body">
                <label htmlFor="ra-catatan">Catatan (opsional)</label>
                <textarea id="ra-catatan" rows={3} aria-label="Catatan (opsional)" value={form.catatan} onChange={(e) => set('catatan', e.target.value)} placeholder="Contoh: permintaan akun untuk petugas jetty shift pagi" />
              </div>
            </div>
          </div>

          <button className="btn btn-primary btn-lg btn-block ra-submit" type="submit" disabled={busy} style={{ marginTop: 8 }}>
            {busy ? 'Mengirim...' : 'Kirim Permintaan Akun'}
          </button>

          <div className="ra-login-link" style={{ marginTop: 14, textAlign: 'center', fontSize: 13 }}>
            <span className="faint">Sudah punya akun? </span>
            <Link to="/login">Kembali ke login</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
