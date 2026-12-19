import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { dashboardPath } from '../nav';
import { Icon } from '../components/ui/Icon';

export default function WajibGantiPassword() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ password_lama: '', password_baru: '', konfirmasi: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!user) return <Navigate to="/login" replace />;
  if (!user.must_change_password) return <Navigate to={dashboardPath(user.role)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password_baru !== form.konfirmasi) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }
    setBusy(true);
    try {
      await api.put('/api/auth/password', {
        password_lama: form.password_lama,
        password_baru: form.password_baru,
      });
      await refreshUser();
      navigate(dashboardPath(user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Gagal mengganti password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card" style={{ maxWidth: 520 }}>
        <div className="login-head">
          <div className="logo">
            <img src="/logo-jbsm.png" alt="Logo JBSM" className="brand-avatar" />
            <div><h1>SPPDS</h1></div>
          </div>
          <p>Ganti Password Wajib</p>
        </div>
        <form className="login-body" onSubmit={submit}>
          <div className="alert alert-warning" style={{ marginBottom: 14 }}>
            <Icon name="alert" size={16} />
            <span>Password Anda baru direset atau perlu diperbarui. Silakan ganti password sebelum melanjutkan.</span>
          </div>
          {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}><Icon name="alert" size={16} />{error}</div>}

          <div className="field">
            <label>Password Lama *</label>
            <input type="password" value={form.password_lama} onChange={(e) => setForm({ ...form, password_lama: e.target.value })} required autoComplete="current-password" />
          </div>
          <div className="field">
            <label>Password Baru *</label>
            <input type="password" value={form.password_baru} onChange={(e) => setForm({ ...form, password_baru: e.target.value })} required autoComplete="new-password" />
          </div>
          <div className="field">
            <label>Konfirmasi Password Baru *</label>
            <input type="password" value={form.konfirmasi} onChange={(e) => setForm({ ...form, konfirmasi: e.target.value })} required autoComplete="new-password" />
          </div>

          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy} style={{ marginTop: 8 }}>
            {busy ? 'Menyimpan...' : 'Simpan Password Baru'}
          </button>
          <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 10 }} onClick={logout} disabled={busy}>
            Keluar
          </button>
        </form>
      </div>
    </div>
  );
}
