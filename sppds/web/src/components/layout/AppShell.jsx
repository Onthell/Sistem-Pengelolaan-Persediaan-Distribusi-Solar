import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { usePerm } from '../../context/PermContext';
import { NAV, ROLE_LABEL, rolePath } from '../../nav';
import { Icon } from '../ui/Icon';
import { api } from '../../api/client';
import { ensurePushSubscription, askAndSubscribePush } from '../../lib/push';

function buildNav(nav, unreadPermintaan) {
  return nav.map((group) => ({
    ...group,
    items: group.items.map((item) => {
      if (item.key === 'permintaan' && unreadPermintaan) return { ...item, badge: String(unreadPermintaan) };
      return item;
    }),
  }));
}

function notifTime(v) {
  if (!v) return '';
  try { return new Date(v).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}
const SEV_COLOR = { info: 'var(--primary)', warning: '#b45309', critical: '#dc2626' };
const SEV_BG = { info: '#eef2ff', warning: '#fef3c7', critical: '#fee2e2' };

export default function AppShell() {
  const { user, logout } = useAuth();
  const { perm } = usePerm();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notif, setNotif] = useState({ data: [], unread: 0, unread_permintaan: 0 });
  const [permintaanBaru, setPermintaanBaru] = useState(0);
  const [openNotif, setOpenNotif] = useState(false);
  const [pushPerm, setPushPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const [installPrompt, setInstallPrompt] = useState(null);
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const handler = (e) => { e.preventDefault(); setInstallPrompt(e); };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const installApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch (_) {}
    setInstallPrompt(null);
  };
  const navData = buildNav(NAV[user?.role] || [], permintaanBaru)
    .map((g) => ({ ...g, items: g.items.filter((it) => perm(it.key, 'view')) }))
    .filter((g) => g.items.length);

  useEffect(() => {
    if (!user) return;
    let t;
    const hasPermintaanMenu = (NAV[user?.role] || []).some((g) => g.items.some((it) => it.key === 'permintaan'));
    const load = () => {
      api.get('/api/notifications').then(setNotif).catch(() => {});
      if (hasPermintaanMenu) api.get('/api/permintaan/badge').then((r) => setPermintaanBaru(Number(r?.baru) || 0)).catch(() => {});
    };
    load();
    ensurePushSubscription().catch(() => {});
    t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [user]);

  // Tutup drawer mobile saat pindah halaman, Escape, atau layar membesar
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  useEffect(() => {
    const onResize = () => { if (window.innerWidth > 900) setMobileOpen(false); };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const initials = (user?.nama || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className="app-shell">
      <aside id="app-sidebar" className={`sidebar ${collapsed ? 'collapsed' : ''}${mobileOpen ? ' open' : ''}`}>
        <div className="sidebar-brand" onClick={() => { if (window.innerWidth > 900) setCollapsed(!collapsed); }} style={{ cursor: 'pointer' }} title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}>
          <img src="/logo-jbsm.png" alt="Logo JBSM" className="brand-avatar" />
          <div className="brand-text">
            <strong>SPPDS</strong>
            <span>SISTEM SOLAR DISTRIBUSI</span>
          </div>
          <button className="sidebar-collapse-btn" onClick={(e) => { e.stopPropagation(); setCollapsed(!collapsed); }}>
            <Icon name="menu" size={14} />
          </button>
        </div>
        <nav className="sidebar-nav">
          {navData.map((group, gi) => (
            <div className="nav-section" key={gi}>
              {group.section && <div className="nav-section-label">{group.section}</div>}
              {group.items.map((item) => (
                item.disabled ? (
                  <span key={item.key} className="nav-item disabled" title={`${item.label} (Segera hadir)`} aria-disabled="true">
                    <Icon name={item.icon} size={16} />
                    <span>{item.label}</span>
                  </span>
                ) : (
                  <NavLink key={item.key} to={item.path} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`} title={item.label}>
                    <Icon name={item.icon} size={16} />
                    <span>{item.label}</span>
                    {item.badge && <span className="nav-badge">{item.badge}</span>}
                  </NavLink>
                )
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-user">
          <div className="avatar" style={{ overflow: 'hidden', padding: 0 }}>{user?.avatar_url ? <img src={user.avatar_url} alt="Profil" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : initials}</div>
          <div className="who">
            <strong>{user?.nama}</strong>
            <span>{ROLE_LABEL[user?.role] || user?.role}</span>
          </div>
          <button className="logout" title="Keluar" onClick={logout} style={{ background: 'none', border: 'none' }}>
            <Icon name="logout" size={15} />
          </button>
        </div>
      </aside>

      {mobileOpen && <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} />}

      <div className="main-col">
        <header className="topbar">
          <button className="menu-toggle" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Buka menu navigasi">
            <Icon name="menu" size={16} />
          </button>
          <div className="topbar-page-name">
            <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', marginRight: 6 }}><Icon name="back" size={14} /></button>
            Panel {ROLE_LABEL[user?.role] || ''}
          </div>
          <div className="topbar-spacer" />
          <div className="topbar-actions" style={{ position: 'relative' }}>
            {installPrompt && (
              <button className="topbar-icon-btn" onClick={installApp} title="Install aplikasi" style={{ fontSize: 11, fontWeight: 700, width: 'auto', padding: '0 10px' }}>
                Install
              </button>
            )}
            <button className="topbar-icon-btn" onClick={() => setOpenNotif(!openNotif)} title="Notifikasi" style={{ position:'relative' }}>
              <Icon name="bell" size={15} />
              {notif.unread > 0 && <span style={{ position:'absolute', top:-4, right:-4, minWidth:16, height:16, borderRadius:999, background:'#dc2626', color:'#fff', fontSize:9, lineHeight:'16px', textAlign:'center', padding:'0 3px', fontWeight:700 }}>{notif.unread > 99 ? '99+' : notif.unread}</span>}
            </button>
            {openNotif && (
              <div className="notif-panel open">
                <div className="notif-head">
                  <strong>Notifikasi</strong>
                  <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                    {('Notification' in window && pushPerm === 'default') && <button onClick={async () => { const r = await askAndSubscribePush().catch(e=>({ok:false,reason:e.message})); setPushPerm(typeof Notification!=='undefined'?Notification.permission:'unsupported'); if(!r?.ok && r?.reason==='denied') alert('Izin notifikasi diblokir browser. Aktifkan dari pengaturan browser situs ini.'); else if(!r?.ok && r?.reason==='no_key') alert('Push server belum dikonfigurasi (VAPID).'); }} style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: 11, fontWeight: 600 }}>Aktifkan Push</button>}
                    {('Notification' in window && pushPerm === 'denied') && <span style={{ fontSize: 11, color: '#b45309' }}>Push diblokir browser</span>}
                    <button onClick={() => api.put('/api/notifications/read-all').then(() => api.get('/api/notifications').then(setNotif).catch(() => {}))} style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: 11, fontWeight: 600 }}>Tandai semua dibaca</button>
                  </div>
                </div>
                <div className="notif-list">
                  {notif.data.length === 0 && <div style={{ padding: 14, fontSize: 12, color: 'var(--text-faint)' }}>Tidak ada notifikasi.</div>}
                  {notif.data.length > 0 && <div style={{ padding: '6px 12px', fontSize: 11, color: 'var(--text-faint)', borderBottom: '1px solid var(--line)' }}>{notif.unread} belum dibaca</div>}
                  {notif.data.map((n) => {
                    const sev = n.severity || 'info';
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
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                            <strong style={{ flex: 1 }}>{n.judul}</strong>
                            {n.type && <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 999, background: SEV_BG[sev] || SEV_BG.info, color: SEV_COLOR[sev] || SEV_COLOR.info, fontWeight: 700, whiteSpace: 'nowrap' }}>{sev}</span>}
                          </div>
                          <span>{n.pesan}</span>
                          <div className="faint" style={{ fontSize: 10, marginTop: 3 }}>{notifTime(n.created_at)}</div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
                          <button title="Hapus" onClick={(e) => { e.stopPropagation(); api.del(`/api/notifications/${n.id}`).then(refreshNotif).catch(() => {}); }} style={{ border: 'none', background: 'none', color: 'var(--text-faint)', fontSize: 11, padding: 2, cursor: 'pointer' }}>×</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            <button type="button" className="topbar-avatar" title="Profil" onClick={() => navigate(`/${user?.role === 'super_admin' ? 'superadmin' : (user?.role || '')}/profil`)} style={{ cursor: 'pointer', border: 'none', padding: 0, overflow: 'hidden' }}>
              {user?.avatar_url ? <img src={user.avatar_url} alt="Profil" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : initials}
            </button>
          </div>
        </header>

        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}