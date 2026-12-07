import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NAV, ROLE_LABEL } from '../../nav';
import { Icon } from '../ui/Icon';
import { api } from '../../api/client';

const BOTTOM_NAV = {
  kapten: [
    { key: 'dashboard', label: 'Beranda', path: '/kapten/dashboard', icon: 'dashboard' },
    { key: 'tugas-pengambilan', label: 'Ambil', path: '/kapten/tugas-pengambilan', icon: 'inbox' },
    { key: 'tugas', label: 'Tugas', path: '/kapten/tugas', icon: 'inbox' },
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
    t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [user]);

  useEffect(() => { setOpenNotif(false); }, [location.pathname]);

  const initials = (user?.nama || '??').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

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
        <button className="m-appbar-icon" onClick={() => setOpenNotif((v) => !v)} aria-label="Notifikasi" style={{ background: 'none', border: 'none' }}>
          <Icon name="bell" size={17} />
          {notif.unread > 0 && <span className="dot" />}
        </button>
        <button type="button" className="m-appbar-icon" onClick={() => navigate('/' + role + '/profil')} aria-label="Buka profil" title="Profil" style={{ background: 'none', border: 'none', padding: 0 }}>
          <div style={{ width: 28, height: 28, borderRadius: '50%', overflow: 'hidden', background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, border: '1px solid rgba(255,255,255,0.28)' }}>
            {user?.avatar_url ? <img src={user.avatar_url} alt="Profil" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : initials}
          </div>
        </button>

      </header>

      {openNotif && (
        <>
          <div onClick={() => setOpenNotif(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.18)', zIndex: 40 }} />
          <div className="card" style={{ margin: 0, position: 'fixed', top: 62, left: 10, right: 10, zIndex: 50, maxHeight: 'min(56vh, 420px)', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-2)' }}>
            <div className="notif-head" style={{ gap: 8 }}>
              <strong>Notifikasi</strong>
              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
                <button onClick={() => api.put('/api/notifications/read-all').then(() => api.get('/api/notifications').then(setNotif).catch(() => {}))} style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: 11, fontWeight: 600, padding: '4px 0' }}>Tandai dibaca</button>
                <button onClick={() => setOpenNotif(false)} aria-label="Tutup notifikasi" style={{ border: 'none', background: 'none', color: 'var(--text-muted)', fontSize: 18, lineHeight: 1, padding: '2px 4px', cursor: 'pointer' }}>�</button>
              </div>
            </div>
            <div style={{ overflowY: 'auto', minHeight: 0, WebkitOverflowScrolling: 'touch' }}>
              {notif.data.length === 0 && <div style={{ padding: 14, fontSize: 12, color: 'var(--text-faint)' }}>Tidak ada notifikasi.</div>}
              {notif.data.map((n) => {
                const refreshNotif = () => api.get('/api/notifications').then(setNotif).catch(() => {});
                const go = () => { refreshNotif(); setOpenNotif(false); if (n.link) navigate(n.link); };
                const klikNotif = () => { if (!n.is_read) api.put(`/api/notifications/${n.id}/read`).catch(() => {}).finally(go); else go(); };
                return (
                  <div key={n.id} className={`notif-item${n.is_read ? '' : ' unread'}`} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <div onClick={klikNotif} style={{ flex: 1, minWidth: 0 }}>
                      <strong>{n.judul}</strong>
                      <span>{n.pesan}</span>
                      <div className="faint" style={{ fontSize: 10, marginTop: 3 }}>{notifTime(n.created_at)}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
                      <button title="Hapus" aria-label="Hapus notifikasi" onClick={(e) => { e.stopPropagation(); api.del(`/api/notifications/${n.id}`).then(refreshNotif).catch(() => {}); }} style={{ border: 'none', background: 'none', color: 'var(--text-faint)', fontSize: 16, padding: '4px 6px', cursor: 'pointer', lineHeight: 1 }}>�</button>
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
