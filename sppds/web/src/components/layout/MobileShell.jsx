import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NAV, ROLE_LABEL, rolePath } from '../../nav';
import { Icon } from '../ui/Icon';
import { api } from '../../api/client';
import { ensurePushSubscription, askAndSubscribePush } from '../../lib/push';

const BOTTOM_NAV = {
  kapten: [
    { key: 'dashboard', label: 'Beranda', path: '/kapten/dashboard', icon: 'dashboard' },
    { key: 'tugas-saya', label: 'Tugas', path: '/kapten/tugas-saya', icon: 'inbox' },
    { key: 'riwayat', label: 'Riwayat', path: '/kapten/riwayat', icon: 'history' },
  ],
  jetty: [
    { key: 'dashboard', label: 'Beranda', path: '/jetty/dashboard', icon: 'dashboard' },
    { key: 'penerimaan-langsung', label: 'Terima', path: '/jetty/penerimaan-langsung', icon: 'inbox' },
    { key: 'antrian', label: 'Antrian', path: '/jetty/antrian', icon: 'loading' },
    { key: 'riwayat', label: 'Riwayat', path: '/jetty/riwayat', icon: 'history' },
  ],
  supir: [
    { key: 'dashboard', label: 'Beranda', path: '/supir/dashboard', icon: 'dashboard' },
    { key: 'tugas-pengambilan', label: 'Ambil', path: '/supir/tugas-pengambilan', icon: 'inbox' },
    { key: 'tugas', label: 'Tugas', path: '/supir/tugas', icon: 'delivery' },
    { key: 'riwayat', label: 'Riwayat', path: '/supir/riwayat', icon: 'history' },
  ],
  kernet: [
    { key: 'dashboard', label: 'Beranda', path: '/kernet/dashboard', icon: 'dashboard' },
    { key: 'tugas', label: 'Tugas', path: '/kernet/tugas', icon: 'delivery' },
    { key: 'riwayat', label: 'Riwayat', path: '/kernet/riwayat', icon: 'history' },
  ],
};

function notifTime(v) {
  if (!v) return '';
  try { return new Date(v).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}

export default function MobileShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [notif, setNotif] = useState({ data: [], unread: 0 });
  const [openNotif, setOpenNotif] = useState(false);
  const [pushPerm, setPushPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  const role = user?.role;
  const bottomNav = BOTTOM_NAV[role] || [];
  const allItems = (NAV[role] || []).flatMap((g) => g.items);
  const current = allItems.find((i) => location.pathname.startsWith(i.path));
  const isRoot = bottomNav.some((b) => b.path === location.pathname);

  useEffect(() => {
    if (!user) return;
    let t;
    const load = () => { api.get('/api/notifications').then(setNotif).catch(() => {}); };
    load();
    ensurePushSubscription().catch(() => {});
    t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [user]);

  useEffect(() => { setOpenNotif(false); }, [location.pathname]);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);

  const initials = (user?.nama || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className="mobile-frame mobile-frame-full">
      <header className="m-appbar">
        {!isRoot ? (
          <button className="m-back" onClick={() => navigate(-1)} aria-label="Kembali">
            <Icon name="back" size={18} />
          </button>
        ) : (
          <div style={{ width: 30, height: 30 }} />
        )}
        <div className="m-appbar-title">
          <strong>{current?.label || ROLE_LABEL[role] || 'SPPDS'}</strong>
          <span>{ROLE_LABEL[role] || role}</span>
        </div>
        <div className="m-appbar-spacer" />
        <button className="m-appbar-icon" onClick={() => setOpenNotif((v) => !v)} aria-label="Notifikasi" style={{ background: 'none', border: 'none', position: 'relative' }}>
          <Icon name="bell" size={17} />
          {notif.unread > 0 && <span style={{ position:'absolute', top:-2, right:-2, minWidth:16, height:16, borderRadius:999, background:'#dc2626', color:'#fff', fontSize:9, lineHeight:'16px', textAlign:'center', padding:'0 3px', fontWeight:700 }}>{notif.unread > 99 ? '99+' : notif.unread}</span>}
        </button>
        <button type="button" className="m-appbar-icon" onClick={() => navigate('/' + rolePath(role) + '/profil')} aria-label="Buka profil" title="Profil" style={{ background: 'none', border: 'none', padding: 0 }}>
          <div style={{ width: 28, height: 28, borderRadius: '50%', overflow: 'hidden', background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, border: '1px solid rgba(255,255,255,0.28)' }}>
            {user?.avatar_url ? <img src={user.avatar_url} alt="Profil" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : initials}
          </div>
        </button>

      </header>
      {!online && (
        <div style={{ background:'#b45309', color:'#fff', fontSize:12, padding:'8px 12px', textAlign:'center', fontWeight:600 }}>
          Mode offline ? koneksi terputus. Beberapa data mungkin tidak terbaru.
        </div>
      )}

      {openNotif && (
        <>
          <div onClick={() => setOpenNotif(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.18)', zIndex: 40 }} />
          <div className="card" style={{ margin: 0, position: 'fixed', top: 62, left: 10, right: 10, zIndex: 50, maxHeight: 'min(56vh, 420px)', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-2)' }}>
            <div className="notif-head" style={{ gap: 8 }}>
              <strong>Notifikasi</strong>
              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
                {('Notification' in window && pushPerm === 'default') && <button onClick={async () => { const r = await askAndSubscribePush().catch(e=>({ok:false,reason:e.message})); setPushPerm(typeof Notification!=='undefined'?Notification.permission:'unsupported'); if(!r?.ok && r?.reason==='denied') alert('Izin notifikasi diblokir browser. Aktifkan dari pengaturan browser situs ini.'); else if(!r?.ok && r?.reason==='no_key') alert('Push server belum dikonfigurasi (VAPID).'); }} style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: 11, fontWeight: 600, padding: '4px 0' }}>Aktifkan Push</button>}
                {('Notification' in window && pushPerm === 'denied') && <span style={{ fontSize: 11, color: '#b45309' }}>Push diblokir browser</span>}
                <button onClick={() => api.put('/api/notifications/read-all').then(() => api.get('/api/notifications').then(setNotif).catch(() => {}))} style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: 11, fontWeight: 600, padding: '4px 0' }}>Tandai dibaca</button>
                <button onClick={() => setOpenNotif(false)} aria-label="Tutup notifikasi" style={{ border: 'none', background: 'none', color: 'var(--text-muted)', fontSize: 18, lineHeight: 1, padding: '2px 4px', cursor: 'pointer' }}>&times;</button>
              </div>
            </div>
            <div style={{ overflowY: 'auto', minHeight: 0, WebkitOverflowScrolling: 'touch' }}>
              {notif.data.length > 0 && <div style={{ padding: '6px 12px', fontSize: 11, color: 'var(--text-faint)', borderBottom: '1px solid var(--line)' }}>{notif.unread} belum dibaca</div>}
              {notif.data.length === 0 && <div style={{ padding: 14, fontSize: 12, color: 'var(--text-faint)' }}>Tidak ada notifikasi.</div>}
              {notif.data.map((n) => {
                const refreshNotif = () => api.get('/api/notifications').then(setNotif).catch(() => {});
                const klikNotif = () => {
                  setOpenNotif(false);
                  if (!n.is_read) api.put(`/api/notifications/${n.id}/read`).catch(() => {}).finally(refreshNotif);
                  else refreshNotif();
                  if (n.link) navigate(n.link);
                };
                return (
                  <div key={n.id} className={`notif-item${n.is_read ? '' : ' unread'}`} onClick={klikNotif} role="button" tabIndex={0}
                    onKeyDown={(e) => { if (e.target !== e.currentTarget) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); klikNotif(); } }}
                    style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong>{n.judul}</strong>
                      <span>{n.pesan}</span>
                      <div className="faint" style={{ fontSize: 10, marginTop: 3 }}>{notifTime(n.created_at)}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
                      <button title="Hapus" aria-label="Hapus notifikasi" onClick={(e) => { e.stopPropagation(); api.del(`/api/notifications/${n.id}`).then(refreshNotif).catch(() => {}); }} style={{ border: 'none', background: 'none', color: 'var(--text-faint)', fontSize: 16, padding: '4px 6px', cursor: 'pointer', lineHeight: 1 }}>&times;</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      <main className="m-content">
        <Outlet />
      </main>

      <nav className="m-bottomnav">
        {bottomNav.map((item) => (
          <NavLink key={item.key} to={item.path} className={({ isActive }) => `m-nav-item${isActive ? ' active' : ''}`}>
            <Icon name={item.icon} size={20} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
