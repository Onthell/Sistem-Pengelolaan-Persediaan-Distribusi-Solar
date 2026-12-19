import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dashboardPath } from '../nav';
import { Icon } from '../components/ui/Icon';

export default function Login() {
  const { user, login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (user) return <Navigate to={user.must_change_password ? '/wajib-ganti-password' : dashboardPath(user.role)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const u = await login(username.trim(), password);
      // Muat ulang penuh (bukan navigasi SPA) agar browser mengambil bundle
      // terbaru. Ini mencegah tab lama menjalankan versi usang setelah deploy.
      window.location.assign(u.must_change_password ? '/wajib-ganti-password' : dashboardPath(u.role));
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
            <div>
              <h1>SPPDS</h1>
            </div>
          </div>
          <p>Sistem Pengelolaan Persediaan &amp; Distribusi Solar</p>
        </div>
        <form className="login-body" onSubmit={submit}>
          {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}><Icon name="alert" size={16} />{error}</div>}
          <div className="field">
            <label>Username</label>
            <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="contoh: admin" autoFocus />
          </div>
          <div className="field field-password">
            <label>Password</label>
            <div style={{ position: 'relative' }}>
              <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" style={{ paddingRight: 38 }} />
              <button type="button" className="toggle-eye" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                <Icon name={showPassword ? 'eye-off' : 'eye'} size={15} />
              </button>
            </div>
          <div style={{ marginTop: 8, textAlign: 'right', fontSize: 13 }}>
            <Link to="/lupa-password">Lupa password?</Link>
          </div>
          </div>
          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
            {busy ? 'Memproses…' : 'Masuk'}
          </button>
          <div style={{ marginTop: 14, textAlign: 'center', fontSize: 13 }}>
            <span className="faint">Belum punya akun? </span>
            <Link to="/minta-akun">Minta akun</Link>
          </div>
        </form>
      </div>
    </div>
  );
}