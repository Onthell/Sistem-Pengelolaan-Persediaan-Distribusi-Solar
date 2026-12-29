import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { PageHead, Alert } from '../components/ui/common';
import { Icon } from '../components/ui/Icon';
import usePagination from '../hooks/usePagination';
import Pagination from '../components/ui/Pagination';
import { askAndSubscribePush, ensurePushSubscription } from '../lib/push';

const ROLE_LABEL = {
  super_admin: 'Super Admin',
  admin: 'Admin Kantor',
  pimpinan: 'Pimpinan / Manajer',
  kapten: 'Kapten Kapal',
  jetty: 'Petugas Jetty',
  supir: 'Supir Truk',
  kernet: 'Kernet',
};

const PREF_KEY = 'sppds_profile_prefs';

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    const p = raw ? JSON.parse(raw) : {};
    return { compactTable: !!p.compactTable, showTips: p.showTips !== false };
  } catch (_) {
    return { compactTable: false, showTips: true };
  }
}

function applyPrefs(prefs) {
  document.body.classList.toggle('compact-table', !!prefs.compactTable);
}

function fmtDateTime(v) {
  if (!v) return '—';
  try { return new Date(v).toLocaleString('id-ID', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return String(v); }
}

function uaLabel(ua) {
  if (!ua) return '—';
  const s = String(ua);
  if (s.includes('Edg/')) return 'Edge · ' + (s.includes('Windows') ? 'Windows' : s.includes('Android') ? 'Android' : 'Desktop');
  if (s.includes('Chrome/')) return 'Chrome · ' + (s.includes('Windows') ? 'Windows' : s.includes('Android') ? 'Android' : 'Desktop');
  if (s.includes('Firefox/')) return 'Firefox · ' + (s.includes('Windows') ? 'Windows' : s.includes('Android') ? 'Android' : 'Desktop');
  if (s.includes('Safari/') && !s.includes('Chrome')) return 'Safari';
  return s.length > 60 ? s.slice(0, 60) + '…' : s;
}

export default function Profil() {
  const { user, refreshUser, logout } = useAuth();
  const [alert, setAlert] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('akun');
  const [me, setMe] = useState(user || {});
  const [profil, setProfil] = useState({ nama: user?.nama || '', telepon: user?.telepon || '', email: user?.email || '' });
  const [pass, setPass] = useState({ password_lama: '', password_baru: '', konfirmasi: '' });
  const [prefs, setPrefs] = useState(loadPrefs);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [loginHistory, setLoginHistory] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [sessionMeta, setSessionMeta] = useState({ legacy_session: false });
  const [notifPrefs, setNotifPrefs] = useState([]);
  const [pushSubs, setPushSubs] = useState([]);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushPerm, setPushPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const [notifBusy, setNotifBusy] = useState(false);
  const [deactOpen, setDeactOpen] = useState(false);
  const [deactPass, setDeactPass] = useState('');
  const [deactBusy, setDeactBusy] = useState(false);

  const loginHistoryPager = usePagination(loginHistory, { perPage: 10, resetKey: tab });
  const pushSubsPager = usePagination(pushSubs, { perPage: 25, resetKey: tab });
  const sessionsPager = usePagination(sessions, { perPage: 25, resetKey: tab });

  useEffect(() => { applyPrefs(prefs); }, [prefs]);
  useEffect(() => {
    api.get('/api/auth/me').then((r) => {
      const u = r?.user || r;
      if (u?.id) { setMe(u); setProfil({ nama: u.nama || '', telepon: u.telepon || '', email: u.email || '' }); }
    }).catch(() => {});
    api.get('/api/auth/login-history').then((r) => setLoginHistory(r?.data || [])).catch(() => {});
    api.get('/api/auth/sessions').then((r) => { setSessions(r?.data || []); setSessionMeta({ legacy_session: !!r?.legacy_session }); }).catch(() => {});
    api.get('/api/auth/notification-prefs').then((r) => setNotifPrefs(r?.data || [])).catch(() => {});
    api.get('/api/notifications/push/subscriptions').then((r) => setPushSubs(r?.data || [])).catch(() => {});
  }, []);

  const switchTab = (t) => { setTab(t); setAlert(null); };
  const refreshPushSubs = () => {
    setPushBusy(true);
    api.get('/api/notifications/push/subscriptions').then((r) => setPushSubs(r?.data || [])).catch(() => {}).finally(() => setPushBusy(false));
  };

  const enablePushHere = async () => {
    setPushBusy(true);
    setAlert(null);
    try {
      const r = await askAndSubscribePush();
      setPushPerm(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
      if (!r?.ok) {
        if (r?.reason === 'denied') setAlert({ type: 'danger', msg: 'Izin notifikasi diblokir browser. Aktifkan izin situs ini dari pengaturan browser.' });
        else if (r?.reason === 'no_key') setAlert({ type: 'danger', msg: 'Push server belum dikonfigurasi (VAPID).' });
        else if (r?.reason === 'unsupported') setAlert({ type: 'danger', msg: 'Browser/perangkat ini tidak mendukung push notifikasi.' });
        else if (r?.reason === 'not_granted') setAlert({ type: 'warning', msg: 'Izin notifikasi belum diberikan.' });
        else setAlert({ type: 'danger', msg: 'Gagal mengaktifkan push notifikasi.' });
        return;
      }
      const list = await api.get('/api/notifications/push/subscriptions').catch(() => ({ data: [] }));
      setPushSubs(list?.data || []);
      setAlert({ type: 'success', msg: 'Push notifikasi berhasil diaktifkan di perangkat ini.' });
    } catch (err) {
      setPushPerm(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
      setAlert({ type: 'danger', msg: err.message || 'Gagal mengaktifkan push notifikasi.' });
    } finally {
      setPushBusy(false);
    }
  };

  const saveProfil = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.put('/api/auth/profile', profil);
      const u = r?.user || r;
      if (u?.id) setMe((m) => ({ ...m, ...u }));
      if (refreshUser) await refreshUser();
      setAlert({ type: 'success', msg: r?.message || 'Profil diperbarui.' });
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    } finally { setBusy(false); }
  };

  const uploadAvatar = async (file) => {
    if (!file) return;
    setAvatarBusy(true);
    try {
      const up = await api.upload('/api/upload', file);
      const r = await api.put('/api/auth/profile', { avatar_url: up.url });
      const u = r?.user || r;
      setMe((m) => ({ ...m, ...(u || {}), avatar_url: up.url }));
      if (refreshUser) await refreshUser();
      setAlert({ type: 'success', msg: 'Foto profil diperbarui.' });
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    } finally { setAvatarBusy(false); }
  };

  const savePass = async (e) => {
    e.preventDefault();
    if (pass.password_baru !== pass.konfirmasi) { setAlert({ type: 'danger', msg: 'Konfirmasi password tidak cocok.' }); return; }
    setBusy(true);
    try {
      await api.put('/api/auth/password', { password_lama: pass.password_lama, password_baru: pass.password_baru });
      setAlert({ type: 'success', msg: 'Password berhasil diubah.' });
      setPass({ password_lama: '', password_baru: '', konfirmasi: '' });
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    } finally { setBusy(false); }
  };

  const savePrefs = (next) => {
    setPrefs(next);
    try { localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch (_) {}
    applyPrefs(next);
    setAlert({ type: 'success', msg: 'Preferensi pribadi disimpan.' });
  };

  const saveNotifPrefs = async () => {
    setNotifBusy(true);
    try {
      await api.put('/api/auth/notification-prefs', { items: notifPrefs });
      setAlert({ type: 'success', msg: 'Preferensi notifikasi pribadi disimpan.' });
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    } finally { setNotifBusy(false); }
  };

  const logoutOthers = async () => {
    if (!window.confirm('Keluarkan semua perangkat lain dari akun ini?')) return;
    try {
      const r = await api.post('/api/auth/sessions/logout-others', {});
      setAlert({ type: 'success', msg: r?.message || 'Perangkat lain dikeluarkan.' });
      const s = await api.get('/api/auth/sessions');
      setSessions(s?.data || []); setSessionMeta({ legacy_session: !!s?.legacy_session });
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    }
  };

  const revokeSession = async (id) => {
    try {
      await api.del('/api/auth/sessions/' + id);
      const s = await api.get('/api/auth/sessions');
      setSessions(s?.data || []); setSessionMeta({ legacy_session: !!s?.legacy_session });
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message });
    }
  };

  const deactivateSelf = async (e) => {
    e.preventDefault();
    if (!deactPass) { setAlert({ type: 'danger', msg: 'Password wajib diisi untuk konfirmasi.' }); return; }
    const ok = window.confirm('Yakin nonaktifkan akun Anda sendiri? Setelah ini Anda tidak bisa login sampai admin mengaktifkan kembali.');
    if (!ok) return;
    setDeactBusy(true);
    try {
      await api.post('/api/auth/deactivate-account', { password: deactPass });
      // Sesi sudah tidak valid; bersihkan lokal dan arahkan ke login.
      localStorage.removeItem('sppds_token');
      window.location.assign('/login');
    } catch (err) {
      setAlert({ type: 'danger', msg: err.message || 'Gagal menonaktifkan akun.' });
      setDeactBusy(false);
    }
  };

  const initials = (me?.nama || me?.username || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div>
      <PageHead title="Profil" subtitle="Info akun, keamanan, preferensi, dan sesi perangkat Anda" />
      {alert && <Alert type={alert.type}>{alert.msg}</Alert>}

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ padding: 18, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative' }}>
            {me?.avatar_url ? (
              <img src={me.avatar_url} alt="Avatar" style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border)' }} />
            ) : (
              <div className="avatar" style={{ width: 64, height: 64, fontSize: 20 }}>{initials}</div>
            )}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{me?.nama || me?.username || '-'}</div>
            <div className="faint" style={{ marginTop: 2 }}>@{me?.username || '-'} · {ROLE_LABEL[me?.role] || me?.role || '-'}</div>
            <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                {avatarBusy ? 'Mengunggah...' : (me?.avatar_url ? 'Ganti Foto' : 'Upload Foto')}
                <input type="file" accept="image/*" style={{ display: 'none' }} disabled={avatarBusy} onChange={(e) => uploadAvatar(e.target.files?.[0])} />
              </label>
              <button type="button" className="btn btn-secondary btn-sm" onClick={logout} style={{ color: 'var(--danger)' }}>
                <Icon name="logout" size={14} /> Keluar
              </button>
            </div>
          </div>        </div>
        <div className="detail-tabs" style={{ paddingLeft: 18, paddingRight: 18 }}>
          {[
            { key: 'akun', label: 'Info Akun' },
            { key: 'keamanan', label: 'Keamanan' },
            { key: 'notifikasi', label: 'Notifikasi' },
            { key: 'sesi', label: 'Sesi Perangkat' },
            { key: 'preferensi', label: 'Preferensi Pribadi' },
          ].map((t) => (
            <span key={t.key} className={`tab${tab === t.key ? ' active' : ''}`} onClick={() => switchTab(t.key)}>{t.label}</span>
          ))}
        </div>
      </div>

      {tab === 'akun' && (
        <div className="card card-pad">
          <div className="card-head"><div><h3>Info Akun</h3><div className="desc">Informasi dasar akun Anda</div></div></div>
          <form onSubmit={saveProfil}>
            <div className="form-grid">
              <div className="field"><label>Nama Lengkap</label><input value={profil.nama} onChange={(e) => setProfil((p) => ({ ...p, nama: e.target.value }))} required /></div>
              <div className="field"><label>Telepon</label><input value={profil.telepon} onChange={(e) => setProfil((p) => ({ ...p, telepon: e.target.value }))} placeholder="Nomor telepon (opsional)" /></div>
              <div className="field"><label>Email</label><input type="email" value={profil.email} onChange={(e) => setProfil((p) => ({ ...p, email: e.target.value }))} placeholder="Email (opsional)" /></div>
              <div className="field"><label>Username</label><input value={me?.username || ''} disabled /></div>
              <div className="field"><label>Role</label><input value={ROLE_LABEL[me?.role] || me?.role || ''} disabled /></div>
              <div className="field"><label>Terakhir Login</label><input value={fmtDateTime(me?.last_login_at)} disabled /></div>
              <div className="field"><label>Akun Dibuat</label><input value={fmtDateTime(me?.created_at)} disabled /></div>
            </div>
            <div className="faint" style={{ fontSize: 12, marginTop: 10 }}>Username dan role hanya dapat diubah oleh superadmin.</div>
            <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
              <button className="btn btn-primary" disabled={busy}><Icon name="check" size={14} />{busy ? 'Menyimpan...' : 'Simpan Profil'}</button>
            </div>
          </form>
        </div>
      )}

      {tab === 'keamanan' && (
        <div style={{ display: 'grid', gap: 14 }}>
          <div className="card card-pad">
            <div className="card-head"><div><h3>Keamanan</h3><div className="desc">Kelola password akun Anda</div></div></div>
            <form onSubmit={savePass}>
              <div className="form-grid">
                <div className="field span-2"><label>Password Lama</label><input type="password" value={pass.password_lama} onChange={(e) => setPass((p) => ({ ...p, password_lama: e.target.value }))} required /></div>
                <div className="field"><label>Password Baru</label><input type="password" value={pass.password_baru} onChange={(e) => setPass((p) => ({ ...p, password_baru: e.target.value }))} required /></div>
                <div className="field"><label>Konfirmasi Password Baru</label><input type="password" value={pass.konfirmasi} onChange={(e) => setPass((p) => ({ ...p, konfirmasi: e.target.value }))} required /></div>
              </div>
              <div className="faint" style={{ fontSize: 12, marginTop: 10 }}>Gunakan password yang kuat dan jangan bagikan akun Anda.</div>
              <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
                <button className="btn btn-primary" disabled={busy}><Icon name="check" size={14} />{busy ? 'Menyimpan...' : 'Ubah Password'}</button>
              </div>
            </form>
          </div>

          <div className="card card-pad">
            <div className="card-head"><div><h3>Riwayat Login</h3><div className="desc">10 aktivitas login terakhir akun Anda</div></div></div>
            {!loginHistory.length ? <div className="faint" style={{ fontSize: 12 }}>Belum ada riwayat login.</div> : (
              <>
                <div className="table-wrap"><table className="data-table">
                  <thead><tr><th>Waktu</th><th>Status</th><th>IP</th><th>Perangkat</th></tr></thead>
                  <tbody>{loginHistoryPager.paged.map((h) => (
                    <tr key={h.id}>
                      <td>{fmtDateTime(h.created_at)}</td>
                      <td><span className={`badge ${h.sukses ? 'badge-success' : 'badge-danger'}`}>{h.sukses ? 'Berhasil' : 'Gagal'}</span></td>
                      <td className="mono" style={{ fontSize: 11.5 }}>{h.ip_address || '—'}</td>
                      <td style={{ fontSize: 11.5, maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={h.user_agent || ''}>{h.user_agent || '—'}</td>
                    </tr>
                  ))}</tbody>
                </table></div>
                <Pagination {...loginHistoryPager.pagerProps} perPageOptions={[10, 25, 50, 100]} label="riwayat login" />
              </>
            )}
          </div>

          <div className="card card-pad" style={{ borderColor: 'rgba(220,38,38,0.25)' }}>
            <div className="card-head">
              <div>
                <h3 style={{ color: 'var(--danger)' }}>Nonaktifkan Akun Saya</h3>
                <div className="desc">Akun akan dinonaktifkan sehingga Anda tidak bisa login lagi. Riwayat data tetap aman. Hubungi admin untuk mengaktifkan kembali.</div>
              </div>
            </div>

            {!deactOpen ? (
              <button className="btn btn-secondary" style={{ color: 'var(--danger)', borderColor: 'rgba(220,38,38,0.35)' }} onClick={() => { setDeactOpen(true); setDeactPass(''); setAlert(null); }}>
                <Icon name="x" size={14} /> Nonaktifkan Akun Saya
              </button>
            ) : (
              <form onSubmit={deactivateSelf} style={{ maxWidth: 420 }}>
                <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                  <Icon name="alert" size={16} />
                  <span>Aksi ini akan menonaktifkan akun Anda sendiri. Anda akan langsung keluar dari sistem.</span>
                </div>
                <div className="field">
                  <label>Masukkan Password untuk Konfirmasi *</label>
                  <input type="password" value={deactPass} onChange={(e) => setDeactPass(e.target.value)} placeholder="Password akun Anda" required autoComplete="current-password" />
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => { setDeactOpen(false); setDeactPass(''); }} disabled={deactBusy}>Batal</button>
                  <button type="submit" className="btn btn-primary" style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }} disabled={deactBusy}>
                    {deactBusy ? 'Memproses...' : 'Ya, Nonaktifkan Akun Saya'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === 'notifikasi' && (
        <>
        <div className="card card-pad">
          <div className="card-head"><div><h3>Notifikasi Pribadi</h3><div className="desc">Atur notifikasi yang ingin Anda terima di akun ini (server-side)</div></div></div>
          {!notifPrefs.length ? <div className="faint" style={{ fontSize: 12 }}>Preferensi notifikasi tidak tersedia.</div> : (
            <div style={{ display: 'grid', gap: 12 }}>
              {notifPrefs.map((n) => (
                <label key={n.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
                  <input type="checkbox" checked={n.enabled !== false} onChange={(e) => setNotifPrefs((prev) => prev.map((x) => x.key === n.key ? { ...x, enabled: e.target.checked } : x))} style={{ marginTop: 3 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{n.label}</div>
                    <div className="faint" style={{ fontSize: 12 }}>Kunci: <span className="mono">{n.key}</span></div>
                  </div>
                </label>
              ))}
            </div>
          )}
          <div className="modal-foot" style={{ margin: '16px -16px -16px' }}>
            <button className="btn btn-primary" disabled={notifBusy} onClick={saveNotifPrefs}><Icon name="check" size={14} />{notifBusy ? 'Menyimpan...' : 'Simpan Preferensi Notifikasi'}</button>
          </div>
        </div>

        <div className="card" style={{ marginTop: 14 }}>
          <div className="card-head" style={{ alignItems:'flex-start', gap:10, flexWrap:'wrap' }}>
            <div>
              <h3>Perangkat Push Notifikasi</h3>
              <div className="desc">Daftar perangkat/browser yang terdaftar menerima push notifikasi. Push berguna untuk petugas lapangan saat aplikasi tidak dibuka.</div>
            </div>
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              <button className="btn btn-secondary btn-sm" disabled={pushBusy} onClick={refreshPushSubs}>Muat Ulang</button>
              <button className="btn btn-primary btn-sm" disabled={pushBusy} onClick={enablePushHere}><Icon name="bell" size={14} />{pushBusy ? 'Memproses...' : 'Aktifkan di Perangkat Ini'}</button>
            </div>
          </div>
          <div className="card-body">
            <div style={{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap', marginBottom:10, fontSize:12 }}>
              <span className="faint">Status izin browser:</span>
              <span className={pushPerm === 'granted' ? 'badge badge-success' : pushPerm === 'denied' ? 'badge badge-danger' : 'badge badge-warning'}>
                {pushPerm === 'granted' ? 'Diizinkan' : pushPerm === 'denied' ? 'Diblokir' : pushPerm === 'default' ? 'Belum dipilih' : 'Tidak didukung'}
              </span>
              {pushPerm === 'denied' && <span className="faint">Ubah izin notifikasi situs ini dari pengaturan browser, lalu klik "Aktifkan di Perangkat Ini".</span>}
            </div>
            {!pushSubs.length ? <div className="faint" style={{ fontSize: 12 }}>Belum ada perangkat push terdaftar untuk akun ini.</div> : (
              <>
                <div className="table-wrap"><table className="data-table">
                  <thead><tr><th>Terdaftar</th><th>Terakhir aktif</th><th>Perangkat</th><th>Aksi</th></tr></thead>
                  <tbody>{pushSubsPager.paged.map((p) => (
                    <tr key={p.id}>
                      <td>{fmtDateTime(p.created_at)}</td>
                      <td>{fmtDateTime(p.last_seen_at || p.created_at)}</td>
                      <td style={{ fontSize: 11, maxWidth: 320, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }} title={p.user_agent || ''}>{p.user_agent || '-'}</td>
                      <td><button className="btn btn-secondary btn-sm" disabled={pushBusy} onClick={async ()=>{ if(!confirm('Hapus perangkat push ini?')) return; setPushBusy(true); try{ await api.del('/api/notifications/push/subscriptions/'+p.id); setPushSubs((prev)=>prev.filter(x=>x.id!==p.id)); } catch(err){ alert(err.message); } finally{ setPushBusy(false); } }}>Hapus</button></td>
                    </tr>
                  ))}</tbody>
                </table></div>
                <Pagination {...pushSubsPager.pagerProps} label="perangkat" />
              </>
            )}
          </div>
        </div>
        </>
      )}

      {tab === 'sesi' && (
        <div className="card card-pad">
          <div className="card-head" style={{ alignItems: 'flex-start' }}>
            <div><h3>Sesi Perangkat</h3><div className="desc">Daftar perangkat/sesi login akun Anda. Anda bisa mengeluarkan perangkat lain.</div></div>
            <button className="btn btn-secondary btn-sm" onClick={logoutOthers}>Keluarkan Perangkat Lain</button>
          </div>
          {sessionMeta.legacy_session && <div className="faint" style={{ fontSize: 12, marginBottom: 10 }}>Sesi saat ini adalah sesi lama (sebelum pelacakan sesi aktif). Login ulang untuk menandai perangkat ini sebagai sesi saat ini.</div>}
          {!sessions.length ? <div className="faint" style={{ fontSize: 12 }}>Belum ada data sesi perangkat (sesi akan tercatat setelah login berikutnya).</div> : (
            <>
              <div className="table-wrap"><table className="data-table">
                <thead><tr><th>Perangkat</th><th>IP</th><th>Login</th><th>Terakhir Aktif</th><th>Status</th><th></th></tr></thead>
                <tbody>{sessionsPager.paged.map((s) => (
                  <tr key={s.id}>
                    <td style={{ fontSize: 12.5 }}>
                      <div>{uaLabel(s.user_agent)} {s.is_current ? <span className="badge badge-success" style={{ marginLeft: 6 }}>Perangkat ini</span> : null}</div>
                      <div className="faint" style={{ fontSize: 11, maxWidth: 340, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={s.user_agent || ''}>{s.user_agent || '—'}</div>
                    </td>
                    <td className="mono" style={{ fontSize: 11.5 }}>{s.ip_address || '—'}</td>
                    <td style={{ fontSize: 12 }}>{fmtDateTime(s.created_at)}</td>
                    <td style={{ fontSize: 12 }}>{fmtDateTime(s.last_seen_at)}</td>
                    <td>{s.is_active ? <span className="badge badge-success">Aktif</span> : <span className="badge badge-muted">Dicabut</span>}</td>
                    <td>{s.is_active && !s.is_current ? <button className="btn btn-secondary btn-sm" onClick={() => revokeSession(s.id)}>Cabut</button> : null}</td>
                  </tr>
                ))}</tbody>
              </table></div>
              <Pagination {...sessionsPager.pagerProps} label="sesi" />
            </>
          )}
        </div>
      )}

      {tab === 'preferensi' && (
        <div className="card card-pad">
          <div className="card-head"><div><h3>Preferensi Pribadi</h3><div className="desc">Pengaturan tampilan pribadi untuk akun ini (tersimpan di perangkat ini)</div></div></div>
          <div style={{ display: 'grid', gap: 12 }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={prefs.compactTable} onChange={(e) => savePrefs({ ...prefs, compactTable: e.target.checked })} style={{ marginTop: 3 }} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>Mode tabel padat</div>
                <div className="faint" style={{ fontSize: 12 }}>Kurangi jarak baris tabel agar lebih banyak data terlihat.</div>
              </div>
            </label>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={prefs.showTips} onChange={(e) => savePrefs({ ...prefs, showTips: e.target.checked })} style={{ marginTop: 3 }} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>Tampilkan tips/bantuan singkat</div>
                <div className="faint" style={{ fontSize: 12 }}>Tampilkan keterangan bantuan kecil di beberapa halaman.</div>
              </div>
            </label>
          </div>
          <div className="faint" style={{ fontSize: 12, marginTop: 14 }}>Preferensi ini bersifat pribadi dan tidak mengubah pengaturan sistem global.</div>
        </div>
      )}
    </div>
  );
}
