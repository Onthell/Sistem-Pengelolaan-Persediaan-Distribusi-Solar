import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/ui/Icon';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Gagal mengirim permintaan reset password.');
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
          <p>Lupa password akun</p>
        </div>
        <div className="login-body">
          {done ? (
            <div>
              <div className="alert alert-success" style={{ marginBottom: 14 }}>
                <Icon name="check" size={16} />
                Jika akun terdaftar dan email valid, tautan reset password telah dikirim. Silakan cek inbox/spam email Anda.
              </div>
              <Link className="btn btn-primary btn-block" to="/login">Kembali ke Login</Link>
            </div>
          ) : (
            <form onSubmit={submit}>
              {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}><Icon name="alert" size={16} />{error}</div>}
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>
                Masukkan email akun Anda. Kami akan mengirim tautan untuk membuat password baru.
              </p>
              <div className="field">
                <label>Email</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" autoFocus required />
              </div>
              <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
                {busy ? 'Mengirim...' : 'Kirim tautan reset'}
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
