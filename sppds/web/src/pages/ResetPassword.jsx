import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon } from '../components/ui/Icon';

export default function ResetPassword() {
  const location = useLocation();
  const token = useMemo(() => new URLSearchParams(location.search).get('token') || '', [location.search]);
  const [password, setPassword] = useState('');
  const [konfirmasi, setKonfirmasi] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!token) return setError('Token reset password tidak ditemukan. Gunakan tautan dari email.');
    if (password.length < 6) return setError('Password minimal 6 karakter dan harus mengandung huruf serta angka.');
    if (password !== konfirmasi) return setError('Konfirmasi password tidak cocok.');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password_baru: password, konfirmasi }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Gagal reset password.');
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-head">
          <div className="logo">
            <img src="/logo-jbsm.png" alt="Logo JBSM" className="brand-avatar" />
            <div><h1>SPPDS</h1></div>
          </div>
          <p>Buat password baru</p>
        </div>
        <div className="login-body">
          {done ? (
            <div>
              <div className="alert alert-success" style={{ marginBottom: 14 }}>
                <Icon name="check" size={16} />
                Password berhasil direset. Silakan login dengan password baru.
              </div>
              <Link className="btn btn-primary btn-block" to="/login">Ke Login</Link>
            </div>
          ) : (
            <form onSubmit={submit}>
              {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}><Icon name="alert" size={16} />{error}</div>}
              {!token && (
                <div className="alert alert-danger" style={{ marginBottom: 14 }}>
                  <Icon name="alert" size={16} />
                  Tautan reset tidak valid (token tidak ditemukan).
                </div>
              )}
              <div className="field field-password">
                <label>Password baru</label>
                <div style={{ position: 'relative' }}>
                  <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password baru" style={{ paddingRight: 38 }} autoFocus />
                  <button type="button" className="toggle-eye" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                    <Icon name={showPassword ? 'eye-off' : 'eye'} size={15} />
                  </button>
                </div>
              </div>
              <div className="field">
                <label>Konfirmasi password baru</label>
                <input type={showPassword ? 'text' : 'password'} value={konfirmasi} onChange={(e) => setKonfirmasi(e.target.value)} placeholder="Ulangi password baru" />
              </div>
              <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy || !token}>
                {busy ? 'Menyimpan...' : 'Simpan password baru'}
              </button>
              <div style={{ marginTop: 14, textAlign: 'center', fontSize: 13 }}>
                <Link to="/login">Kembali ke login</Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
