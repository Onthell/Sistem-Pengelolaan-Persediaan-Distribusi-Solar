import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api, getToken } from '../api/client';
import { NAV } from '../nav';
import { PageHead, Alert } from '../components/ui/common';
import { Icon } from '../components/ui/Icon';
import usePagination from '../hooks/usePagination';
import Pagination from '../components/ui/Pagination';

const ROLE_LABEL = {
  super_admin: 'Super Admin',
  admin: 'Admin Kantor',
  pimpinan: 'Pimpinan / Manajer',
  kapten: 'Kapten Kapal',
  jetty: 'Petugas Jetty',
  supir: 'Supir Truk',
  kernet: 'Kernet',
};

const DEFAULT_SYS = {
  nama_perusahaan: '',
  alamat_perusahaan: '',
  telepon_perusahaan: '',
  npwp_perusahaan: '',
  panjang_password_min: '6',
  session_idle_timeout_minutes: '0',
  max_active_sessions_per_user: '0',
  ttd_dibuat_oleh: '',
  ttd_dibuat_jabatan: 'Admin / Petugas',
  ttd_diketahui_oleh: '',
  ttd_diketahui_jabatan: 'Pimpinan',
  prefix_spj: 'SPJ',
  prefix_req: 'REQ',
  prefix_pn: 'PN',
  notif_stok_min: '1',
  notif_permintaan: '1',
  notif_jadwal: '1',
  notif_spj_terlambat: '1',
  notif_loading_terlambat: '1',
  notif_pengiriman_terlambat: '1',
  notif_tugas_menunggu: '1',
  alert_spj_late_hours: '24',
  alert_loading_wait_hours: '2',
  alert_pengiriman_depart_hours: '24',
  alert_task_pending_hours: '4',
  selisih_toleransi_liter: '0',
  selisih_toleransi_persen: '0',
  selisih_wajib_alasan: '1',
  selisih_wajib_bukti: '0',
  jadwal_buffer_supir_kernet_jam: '2',
};

const fmtBytes = (n) => {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / 1024 / 1024).toFixed(2)} MB`;
};

/** Daftar menu (key + label) untuk sebuah role dari NAV. */
function menuKeys(role) {
  return (NAV[role] || []).flatMap((g) => g.items.map((i) => ({ key: i.key, label: i.label })));
}

export default function Pengaturan() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';
  const [alert, setAlert] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('perusahaan');
  const [health, setHealth] = useState(null);
  const [healthBusy, setHealthBusy] = useState(false);
  const [testBusy, setTestBusy] = useState('');
  const [profil, setProfil] = useState({ nama: user?.nama || '', telepon: user?.telepon || '' });
  const [pass, setPass] = useState({ password_lama: '', password_baru: '', konfirmasi: '' });
  const [sys, setSys] = useState(DEFAULT_SYS);
  const [role, setRole] = useState('jetty');
  const [accessRows, setAccessRows] = useState([]);
  const [matrix, setMatrix] = useState({});
  const [backups, setBackups] = useState([]);
  const [bkBusy, setBkBusy] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState('');
  const [restoreConfirm, setRestoreConfirm] = useState('');
  const [cleanupKeep, setCleanupKeep] = useState('10');
  const [cleanupDays, setCleanupDays] = useState('30');
  const [cleanupConfirm, setCleanupConfirm] = useState('');
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [auditCleanupDays, setAuditCleanupDays] = useState('90');
  const [auditCleanupConfirm, setAuditCleanupConfirm] = useState('');
  const [auditCleanupBusy, setAuditCleanupBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);

  const accessMenuRows = menuKeys(role);
  const accessMenuPager = usePagination(accessMenuRows, { perPage: 25, resetKey: role });
  const backupPager = usePagination(backups, { perPage: 25, resetKey: tab });

  const minPass = Math.max(4, Number(sys.panjang_password_min) || 6);
  const idleMin = Math.max(0, Number(sys.session_idle_timeout_minutes) || 0);
  const maxSessions = Math.max(0, Number(sys.max_active_sessions_per_user) || 0);

  useEffect(() => {
    api.get('/api/settings')
      .then((s) => setSys((prev) => ({ ...DEFAULT_SYS, ...prev, ...(s || {}) })))
      .catch(() => { /* non-admin / offline: gunakan default */ });
  }, []);

  const loadBackups = useCallback(() => {
    api.get('/api/backup').then((r) => setBackups(r.data || [])).catch(() => {});
  }, []);

  const loadHealth = async () => {
    setHealthBusy(true);
    try { setHealth(await api.get('/api/settings/health')); }
    catch (err) { fail(err); }
    finally { setHealthBusy(false); }
  };

  const testSmtp = async () => {
    setTestBusy('smtp');
    try { const r = await api.post('/api/settings/test-smtp', {}); setAlert({ type: 'success', msg: r.message || 'Email uji terkirim.' }); }
    catch (err) { fail(err); }
    finally { setTestBusy(''); }
  };
  const testPush = async () => {
    setTestBusy('push');
    try { const r = await api.post('/api/settings/test-push', {}); setAlert({ type: 'success', msg: r.message || 'Push uji diproses.' }); }
    catch (err) { fail(err); }
    finally { setTestBusy(''); }
  };

  useEffect(() => {
    if (!isSuperAdmin) return;
    api.get('/api/access').then((r) => setAccessRows(r.data || [])).catch(() => {});
    loadBackups();
  }, [isSuperAdmin, loadBackups]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    const rows = accessRows.filter((r) => r.role === role);
    const m = {};
    for (const item of menuKeys(role)) {
      const r = rows.find((x) => x.menu_key === item.key);
      m[item.key] = r
        ? { can_view: r.can_view, can_add: r.can_add, can_edit: r.can_edit, can_delete: r.can_delete, can_print: r.can_print }
        : { can_view: true, can_add: true, can_edit: true, can_delete: true, can_print: true };
    }
    setMatrix(m);
  }, [role, accessRows, isSuperAdmin]);

  const switchTab = (t) => { setTab(t); setAlert(null); if (t === 'kesehatan') loadHealth(); if (t === 'backup') loadBackups(); };

  const flash = (res, msg) => { setAlert({ type: 'success', msg }); if (res && typeof res === 'object') setSys((prev) => ({ ...DEFAULT_SYS, ...prev, ...res })); };
  const fail = (err) => setAlert({ type: 'danger', msg: err.message });

  const saveProfil = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put('/api/auth/profile', profil);
      setAlert({ type: 'success', msg: 'Profil diperbarui.' });
    } catch (err) {
      fail(err);
    } finally { setBusy(false); }
  };

  const savePass = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (pass.password_baru.length < minPass) throw new Error(`Password baru minimal ${minPass} karakter.`);
      if (pass.password_baru !== pass.konfirmasi) throw new Error('Konfirmasi password tidak cocok.');
      await api.put('/api/auth/password', { password_lama: pass.password_lama, password_baru: pass.password_baru });
      setAlert({ type: 'success', msg: 'Password berhasil diubah.' });
      setPass({ password_lama: '', password_baru: '', konfirmasi: '' });
    } catch (err) {
      fail(err);
    } finally { setBusy(false); }
  };

  const savePerusahaan = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.put('/api/settings', {
        nama_perusahaan: sys.nama_perusahaan,
        alamat_perusahaan: sys.alamat_perusahaan,
        telepon_perusahaan: sys.telepon_perusahaan,
        npwp_perusahaan: sys.npwp_perusahaan,
        ttd_dibuat_oleh: sys.ttd_dibuat_oleh,
        ttd_dibuat_jabatan: sys.ttd_dibuat_jabatan,
        ttd_diketahui_oleh: sys.ttd_diketahui_oleh,
        ttd_diketahui_jabatan: sys.ttd_diketahui_jabatan,
      });
      flash(res, 'Profil perusahaan tersimpan.');
    } catch (err) { fail(err); } finally { setBusy(false); }
  };

  const saveKebijakan = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const n = Number(sys.panjang_password_min);
      if (!Number.isInteger(n) || n < 4 || n > 64) throw new Error('Panjang minimal password harus angka 4–64.');
      const res = await api.put('/api/settings', { panjang_password_min: String(n), session_idle_timeout_minutes: String(idleMin), max_active_sessions_per_user: String(maxSessions) });
      flash(res, 'Kebijakan password tersimpan.');
    } catch (err) { fail(err); } finally { setBusy(false); }
  };

  const saveNomor = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const prefs = [sys.prefix_spj, sys.prefix_req, sys.prefix_pn];
      if (prefs.some((p) => !/^[A-Za-z0-9-]{1,8}$/.test(String(p).trim()))) {
        throw new Error('Prefix nomor dokumen: 1–8 karakter huruf/angka/tanda pisah.');
      }
      const res = await api.put('/api/settings', {
        prefix_spj: sys.prefix_spj.trim(),
        prefix_req: sys.prefix_req.trim(),
        prefix_pn: sys.prefix_pn.trim(),
      });
      flash(res, 'Format nomor dokumen tersimpan.');
    } catch (err) { fail(err); } finally { setBusy(false); }
  };

  const togglePerm = (key, field) => {
    setMatrix((m) => ({ ...m, [key]: { ...m[key], [field]: !m[key][field] } }));
  };

  const saveAkses = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const items = Object.entries(matrix).map(([menu_key, v]) => ({ menu_key, ...v }));
      await api.put('/api/access', { role, items });
      setAlert({ type: 'success', msg: `Hak akses ${ROLE_LABEL[role]} tersimpan.` });
      const r = await api.get('/api/access');
      setAccessRows(r.data || []);
    } catch (err) { fail(err); } finally { setBusy(false); }
  };

  const saveNotif = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.put('/api/settings', {
        notif_stok_min: sys.notif_stok_min,
        notif_permintaan: sys.notif_permintaan,
        notif_jadwal: sys.notif_jadwal,
        notif_spj_terlambat: sys.notif_spj_terlambat,
        notif_loading_terlambat: sys.notif_loading_terlambat,
        notif_pengiriman_terlambat: sys.notif_pengiriman_terlambat,
        notif_tugas_menunggu: sys.notif_tugas_menunggu,
        alert_spj_late_hours: String(sys.alert_spj_late_hours || '24'),
        alert_loading_wait_hours: String(sys.alert_loading_wait_hours || '2'),
        alert_pengiriman_depart_hours: String(sys.alert_pengiriman_depart_hours || '24'),
        alert_task_pending_hours: String(sys.alert_task_pending_hours || '4'),
        selisih_toleransi_liter: String(sys.selisih_toleransi_liter ?? '0'),
        selisih_toleransi_persen: String(sys.selisih_toleransi_persen ?? '0'),
        selisih_wajib_alasan: sys.selisih_wajib_alasan,
        selisih_wajib_bukti: sys.selisih_wajib_bukti,
        jadwal_buffer_supir_kernet_jam: String(Math.min(24, Math.max(0, parseInt(sys.jadwal_buffer_supir_kernet_jam, 10) || 0))),
      });
      flash(res, 'Pengaturan notifikasi tersimpan.');
    } catch (err) { fail(err); } finally { setBusy(false); }
  };

  const doBackup = async () => {
    setBkBusy(true);
    setAlert(null);
    try {
      const r = await api.post('/api/backup');
      setAlert({ type: 'success', msg: `Backup berhasil dibuat: ${r.file} (${fmtBytes(r.ukuran)})` });
      loadBackups();
    } catch (err) { fail(err); } finally { setBkBusy(false); }
  };

  const downloadBackup = async (file) => {
    try {
      const res = await fetch(`/api/backup/download/${file}`, { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!res.ok) throw new Error('Gagal mengunduh file backup.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = file; a.click();
      URL.revokeObjectURL(url);
    } catch (err) { fail(err); }
  };

  const cleanupBackups = async () => {
    if (cleanupConfirm !== 'CLEANUP') { setAlert({ type:'danger', msg:'Ketik CLEANUP untuk konfirmasi pembersihan backup.' }); return; }
    const ok = window.confirm('Hapus file backup lama sesuai kriteria? File yang dihapus tidak bisa dikembalikan.');
    if (!ok) return;
    setCleanupBusy(true); setAlert(null);
    try {
      const r = await api.post('/api/backup/cleanup', { keep_latest: Number(cleanupKeep||10), older_than_days: Number(cleanupDays||0), confirm: 'CLEANUP' });
      setAlert({ type:'success', msg: r.message || 'Cleanup backup selesai.' });
      setCleanupConfirm('');
      loadBackups(); loadHealth();
    } catch (err) { fail(err); } finally { setCleanupBusy(false); }
  };

  const cleanupAudit = async () => {
    const days = Number(auditCleanupDays || 0);
    if (days < 30) { setAlert({ type:'danger', msg:'Retensi audit minimal 30 hari.' }); return; }
    if (auditCleanupConfirm !== 'CLEANUP_AUDIT') { setAlert({ type:'danger', msg:'Ketik CLEANUP_AUDIT untuk konfirmasi pembersihan log audit.' }); return; }
    const ok = window.confirm(`Hapus log audit yang lebih lama dari ${days} hari? Aksi ini tidak bisa dibatalkan.`);
    if (!ok) return;
    setAuditCleanupBusy(true); setAlert(null);
    try {
      const r = await api.post('/api/audit/cleanup', { older_than_days: days, confirm: 'CLEANUP_AUDIT' });
      setAlert({ type:'success', msg: r.message || 'Cleanup audit selesai.' });
      setAuditCleanupConfirm('');
      loadHealth();
    } catch (err) { fail(err); } finally { setAuditCleanupBusy(false); }
  };

  const doRestore = async () => {
    if (!restoreTarget) return;
    if (restoreConfirm !== 'RESTORE') {
      setAlert({ type: 'danger', msg: 'Ketik RESTORE (huruf besar) untuk konfirmasi restore.' });
      return;
    }
    const ok = window.confirm(`Restore akan menimpa data saat ini dengan file ${restoreTarget}. Lanjutkan?`);
    if (!ok) return;
    setRestoreBusy(true);
    setAlert(null);
    try {
      const r = await api.post('/api/backup/restore', { file: restoreTarget, confirm: 'RESTORE' });
      setAlert({ type: 'success', msg: `${r.message || 'Restore berhasil.'} Backup pra-restore: ${r.pre_restore_backup || '-'}. ${r.warning || ''}` });
      setRestoreTarget('');
      setRestoreConfirm('');
      loadBackups();
    } catch (err) { fail(err); } finally { setRestoreBusy(false); }
  };

  const TABS = [
    { key: 'perusahaan', label: 'Perusahaan' },
    { key: 'keamanan', label: 'Keamanan' },
    { key: 'nomor', label: 'Nomor Dokumen' },
    { key: 'akses', label: 'Hak Akses' },
    { key: 'notifikasi', label: 'Notifikasi' },
    { key: 'backup', label: 'Backup' },
    { key: 'kesehatan', label: 'Kesehatan Sistem' },
  ];

  const PERM_COLS = [
    { field: 'can_view', label: 'Lihat' },
    { field: 'can_add', label: 'Tambah' },
    { field: 'can_edit', label: 'Ubah' },
    { field: 'can_delete', label: 'Hapus' },
    { field: 'can_print', label: 'Cetak' },
  ];

  return (
    <div style={{ width: '100%' }}>
      <PageHead title="Pengaturan" subtitle="Kelola profil akun, kata sandi, dan pengaturan sistem" />
      {alert && <Alert type={alert.type}>{alert.msg}</Alert>}

      <div className="tabs" style={{ marginBottom: 14 }}>
        {TABS.map((t) => (
          <span key={t.key} className={`tab${tab === t.key ? ' active' : ''}`} onClick={() => switchTab(t.key)}>{t.label}</span>
        ))}
      </div>

      {tab === 'profil' && (
        <div className="card card-pad">
          <div className="card-head">
            <div>
              <h3>Data Akun</h3>
              <div className="desc">Informasi akun login Anda di sistem SPPDS</div>
            </div>
            <span className="badge badge-info">{ROLE_LABEL[user?.role] || user?.role}</span>
          </div>
          <div className="stat-row"><span className="k">Username</span><strong className="mono">{user?.username}</strong></div>
          <div className="stat-row"><span className="k">Role</span><strong>{ROLE_LABEL[user?.role] || user?.role}</strong></div>
          <form onSubmit={saveProfil} style={{ marginTop: 10 }}>
            <div className="form-grid cols-1">
              <div className="field"><label>Nama Lengkap</label><input value={profil.nama} onChange={(e) => setProfil({ ...profil, nama: e.target.value })} /></div>
              <div className="field"><label>Telepon</label><input value={profil.telepon} onChange={(e) => setProfil({ ...profil, telepon: e.target.value })} /></div>
            </div>
            <div className="modal-foot" style={{ margin: '16px -18px -18px', padding: '0 18px 4px' }}>
              <button className="btn btn-primary" disabled={busy} style={{ marginLeft: 'auto' }}>{busy ? 'Menyimpan…' : 'Simpan Profil'}</button>
            </div>
          </form>
        </div>
      )}

      {tab === 'password' && (
        <div className="card card-pad">
          <div className="card-head"><div><h3>Ubah Kata Sandi</h3><div className="desc">Gunakan password baru minimal {minPass} karakter</div></div></div>
          <form onSubmit={savePass}>
            <div className="form-grid cols-1">
              <div className="field span-2"><label>Password Lama *</label><input type="password" required value={pass.password_lama} onChange={(e) => setPass({ ...pass, password_lama: e.target.value })} /></div>
              <div className="field"><label>Password Baru *</label><input type="password" required minLength={minPass} value={pass.password_baru} onChange={(e) => setPass({ ...pass, password_baru: e.target.value })} /></div>
              <div className="field"><label>Konfirmasi Password *</label><input type="password" required value={pass.konfirmasi} onChange={(e) => setPass({ ...pass, konfirmasi: e.target.value })} /></div>
            </div>
            <div className="modal-foot" style={{ margin: '16px -18px -18px', padding: '0 18px 4px' }}>
              <button className="btn btn-primary" disabled={busy} style={{ marginLeft: 'auto' }}>{busy ? 'Menyimpan…' : 'Ubah Password'}</button>
            </div>
          </form>
        </div>
      )}

      {tab === 'perusahaan' && (
        <div className="card card-pad">
          <div className="card-head"><div><h3>Profil Perusahaan</h3><div className="desc">Identitas instansi — tampil sebagai kop di cetak/PDF laporan</div></div></div>
          <form onSubmit={savePerusahaan}>
            <div className="form-grid cols-1">
              <div className="field span-2"><label>Nama Perusahaan / Instansi</label><input value={sys.nama_perusahaan} onChange={(e) => setSys({ ...sys, nama_perusahaan: e.target.value })} placeholder="cth: PT SPPDS Jaya Energi" /></div>
              <div className="field span-2"><label>Alamat</label><input value={sys.alamat_perusahaan} onChange={(e) => setSys({ ...sys, alamat_perusahaan: e.target.value })} /></div>
              <div className="field"><label>Telepon</label><input value={sys.telepon_perusahaan} onChange={(e) => setSys({ ...sys, telepon_perusahaan: e.target.value })} /></div>
              <div className="field"><label>NPWP</label><input value={sys.npwp_perusahaan} onChange={(e) => setSys({ ...sys, npwp_perusahaan: e.target.value })} /></div>
              <div className="field"><label>Penandatangan (Dibuat Oleh)</label><input value={sys.ttd_dibuat_oleh} onChange={(e) => setSys({ ...sys, ttd_dibuat_oleh: e.target.value })} placeholder="Nama (opsional)" /></div>
              <div className="field"><label>Jabatan (Dibuat Oleh)</label><input value={sys.ttd_dibuat_jabatan} onChange={(e) => setSys({ ...sys, ttd_dibuat_jabatan: e.target.value })} placeholder="Admin / Petugas" /></div>
              <div className="field"><label>Penandatangan (Diketahui Oleh)</label><input value={sys.ttd_diketahui_oleh} onChange={(e) => setSys({ ...sys, ttd_diketahui_oleh: e.target.value })} placeholder="Nama (opsional)" /></div>
              <div className="field"><label>Jabatan (Diketahui Oleh)</label><input value={sys.ttd_diketahui_jabatan} onChange={(e) => setSys({ ...sys, ttd_diketahui_jabatan: e.target.value })} placeholder="Pimpinan" /></div>
            </div>
            <div className="modal-foot" style={{ margin: '16px -18px -18px', padding: '0 18px 4px' }}>
              <button className="btn btn-primary" disabled={busy} style={{ marginLeft: 'auto' }}>{busy ? 'Menyimpan…' : 'Simpan Perusahaan'}</button>
            </div>
          </form>
        </div>
      )}

      {tab === 'keamanan' && (
        <div className="card card-pad">
          <div className="card-head"><div><h3>Kebijakan Password</h3><div className="desc">Berlaku untuk Ubah Password & pembuatan/reset user oleh admin</div></div></div>
          <form onSubmit={saveKebijakan}>
            <div className="form-grid cols-1">
              <div className="field"><label>Panjang Minimal Password</label>
                <input type="number" min={4} max={64} value={sys.panjang_password_min}
                  onChange={(e) => setSys({ ...sys, panjang_password_min: e.target.value })} />
                <span className="form-hint">Saat ini: minimal {minPass} karakter</span>
              </div>
              <div className="field"><label>Batas Waktu Idle Sesi (Menit, 0 = tanpa batas)</label>
                <input type="number" min={0} max={43200} value={sys.session_idle_timeout_minutes ?? '0'}
                  onChange={(e) => setSys({ ...sys, session_idle_timeout_minutes: e.target.value })} />
              </div>
              <div className="field"><label>Maksimal Sesi Aktif per User (0 = tanpa batas)</label>
                <input type="number" min={0} max={50} value={sys.max_active_sessions_per_user ?? '0'}
                  onChange={(e) => setSys({ ...sys, max_active_sessions_per_user: e.target.value })} />
              </div>
            </div>
            <div className="modal-foot" style={{ margin: '16px -18px -18px', padding: '0 18px 4px' }}>
              <button className="btn btn-primary" disabled={busy} style={{ marginLeft: 'auto' }}>{busy ? 'Menyimpan…' : 'Simpan Kebijakan'}</button>
            </div>
          </form>
        </div>
      )}

      {tab === 'nomor' && (
        <div className="card card-pad">
          <div className="card-head"><div><h3>Format Nomor Dokumen</h3><div className="desc">Prefix nomor penerimaan, permintaan, dan SPJ (nomor baru memakai prefix ini)</div></div></div>
          <form onSubmit={saveNomor}>
            <div className="form-grid cols-1">
              <div className="field"><label>Prefix Penerimaan</label><input value={sys.prefix_pn} onChange={(e) => setSys({ ...sys, prefix_pn: e.target.value })} placeholder="PN" /></div>
              <div className="field"><label>Prefix Permintaan</label><input value={sys.prefix_req} onChange={(e) => setSys({ ...sys, prefix_req: e.target.value })} placeholder="REQ" /></div>
              <div className="field"><label>Prefix SPJ</label><input value={sys.prefix_spj} onChange={(e) => setSys({ ...sys, prefix_spj: e.target.value })} placeholder="SPJ" /></div>
            </div>
            <div className="form-hint" style={{ marginTop: 4 }}>Contoh: prefix <b>PPP</b> → nomor <b>PPP-2609-001</b> / <b>PPP-2026-09-001</b></div>
            <div className="modal-foot" style={{ margin: '14px -18px -18px', padding: '0 18px 4px' }}>
              <button className="btn btn-primary" disabled={busy} style={{ marginLeft: 'auto' }}>{busy ? 'Menyimpan…' : 'Simpan Nomor'}</button>
            </div>
          </form>
        </div>
      )}

      {tab === 'akses' && (
        <div className="card card-pad">
          <div className="card-head">
            <div><h3>Hak Akses per Menu</h3><div className="desc">Atur menu dan tombol yang bisa dipakai tiap peran. Menu yang tidak dicentang akan disembunyikan.</div></div>
            <select value={role} onChange={(e) => setRole(e.target.value)} style={{ maxWidth: 200 }}>
              {Object.entries(ROLE_LABEL).filter(([k]) => k !== 'super_admin').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <form onSubmit={saveAkses}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Menu</th>{PERM_COLS.map((c) => <th key={c.field} style={{ textAlign: 'center' }}>{c.label}</th>)}</tr>
                </thead>
                <tbody>
                  {accessMenuPager.paged.map((m) => (
                    <tr key={m.key}>
                      <td>{m.label}</td>
                      {PERM_COLS.map((c) => (
                        <td key={c.field} style={{ textAlign: 'center' }}>
                          <input type="checkbox" checked={matrix[m.key]?.[c.field] !== false}
                            onChange={() => togglePerm(m.key, c.field)} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination {...accessMenuPager.pagerProps} label="menu" />
            <div className="form-hint" style={{ marginTop: 8 }}>Perubahan berlaku setelah pengguna login ulang / memuat ulang halaman.</div>
            <div className="modal-foot" style={{ margin: '14px -18px -18px', padding: '0 18px 4px' }}>
              <button className="btn btn-primary" disabled={busy} style={{ marginLeft: 'auto' }}>{busy ? 'Menyimpan…' : 'Simpan Hak Akses'}</button>
            </div>
          </form>
        </div>
      )}

      {tab === 'notifikasi' && (
        <div className="card card-pad">
          <div className="card-head"><div><h3>Pengaturan Notifikasi</h3><div className="desc">Aktifkan/nonaktifkan notifikasi otomatis dan atur ambang keterlambatan</div></div></div>
          <form onSubmit={saveNotif}>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: 'var(--text-muted)' }}>Kategori Notifikasi</div>
            {[
              { key: 'notif_stok_min', label: 'Peringatan stok minimum', desc: 'Notifikasi saat stok tangki turun di bawah batas minimum.' },
              { key: 'notif_permintaan', label: 'Permintaan baru', desc: 'Notifikasi saat ada permintaan solar baru dari pelanggan.' },
              { key: 'notif_jadwal', label: 'Jadwal pengiriman', desc: 'Notifikasi saat jadwal pengiriman/SPJ dibuat.' },
              { key: 'notif_spj_terlambat', label: 'SPJ terlambat', desc: 'Alert saat SPJ aktif melewati jadwal pengiriman.' },
              { key: 'notif_loading_terlambat', label: 'Loading terlambat', desc: 'Alert saat antrian/proses loading menunggu terlalu lama.' },
              { key: 'notif_pengiriman_terlambat', label: 'Pengiriman terlambat', desc: 'Alert saat pengiriman belum berangkat atau belum selesai melewati ambang.' },
              { key: 'notif_tugas_menunggu', label: 'Tugas menunggu aksi', desc: 'Pengingat tugas operasional yang menunggu tindakan (validasi, loading, berangkat, selesai).' },
            ].map((n) => (
              <label key={n.key} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 0', borderBottom: '1px solid var(--n-100)' }}>
                <input type="checkbox" checked={sys[n.key] !== '0'}
                  onChange={(e) => setSys({ ...sys, [n.key]: e.target.checked ? '1' : '0' })} style={{ marginTop: 3 }} />
                <span>
                  <div style={{ fontWeight: 600 }}>{n.label}</div>
                  <div className="faint" style={{ fontSize: 12 }}>{n.desc}</div>
                </span>
              </label>
            ))}

            <div style={{ fontSize: 12, fontWeight: 700, margin: '16px 0 8px', color: 'var(--text-muted)' }}>Ambang Alert (jam)</div>
            <div className="form-grid cols-1">
              <div className="field"><label>SPJ terlambat setelah (jam)</label><input type="number" min="1" value={sys.alert_spj_late_hours} onChange={(e) => setSys({ ...sys, alert_spj_late_hours: e.target.value })} /></div>
              <div className="field"><label>Loading menunggu/proses (jam)</label><input type="number" min="1" value={sys.alert_loading_wait_hours} onChange={(e) => setSys({ ...sys, alert_loading_wait_hours: e.target.value })} /></div>
              <div className="field"><label>Pengiriman terlambat (jam)</label><input type="number" min="1" value={sys.alert_pengiriman_depart_hours} onChange={(e) => setSys({ ...sys, alert_pengiriman_depart_hours: e.target.value })} /></div>
              <div className="field"><label>Tugas menunggu aksi (jam)</label><input type="number" min="1" value={sys.alert_task_pending_hours} onChange={(e) => setSys({ ...sys, alert_task_pending_hours: e.target.value })} /></div>
            </div>
            <div className="form-hint" style={{ marginTop: 8 }}>Scheduler mengecek alert secara berkala. Notifikasi duplikat untuk entitas yang sama dibatasi per hari.</div>

            <div style={{ fontSize: 12, fontWeight: 700, margin: '16px 0 8px', color: 'var(--text-muted)' }}>Jadwal & Penugasan</div>
            <div className="form-grid cols-1">
              <div className="field"><label>Jeda penugasan supir/kernet setelah estimasi selesai (jam)</label><input type="number" min="0" max="24" step="1" value={sys.jadwal_buffer_supir_kernet_jam} onChange={(e) => setSys({ ...sys, jadwal_buffer_supir_kernet_jam: e.target.value })} /></div>
            </div>
            <div className="form-hint" style={{ marginTop: 8 }}>Supir/kernet yang sama tidak dapat ditugaskan pada SPJ lain sampai jeda ini berakhir setelah estimasi selesai SPJ sebelumnya. Isi 0 untuk hanya mencegah jadwal yang overlap.</div>

            <div style={{ fontSize: 12, fontWeight: 700, margin: '16px 0 8px', color: 'var(--text-muted)' }}>Selisih Volume</div>
            <div className="form-grid cols-1">
              <div className="field"><label>Toleransi selisih (liter)</label><input type="number" min="0" step="any" value={sys.selisih_toleransi_liter} onChange={(e) => setSys({ ...sys, selisih_toleransi_liter: e.target.value })} /></div>
              <div className="field"><label>Toleransi selisih (%)</label><input type="number" min="0" step="any" value={sys.selisih_toleransi_persen} onChange={(e) => setSys({ ...sys, selisih_toleransi_persen: e.target.value })} /></div>
            </div>
            <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 0', borderBottom: '1px solid var(--n-100)' }}>
              <input type="checkbox" checked={sys.selisih_wajib_alasan !== '0'} onChange={(e) => setSys({ ...sys, selisih_wajib_alasan: e.target.checked ? '1' : '0' })} style={{ marginTop: 3 }} />
              <span><div style={{ fontWeight: 600 }}>Alasan wajib saat selisih melewati toleransi</div><div className="faint" style={{ fontSize: 12 }}>Transaksi tetap diizinkan, tetapi ditandai perlu penjelasan.</div></span>
            </label>
            <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 0', borderBottom: '1px solid var(--n-100)' }}>
              <input type="checkbox" checked={sys.selisih_wajib_bukti !== '0'} onChange={(e) => setSys({ ...sys, selisih_wajib_bukti: e.target.checked ? '1' : '0' })} style={{ marginTop: 3 }} />
              <span><div style={{ fontWeight: 600 }}>Bukti wajib saat selisih melewati toleransi</div><div className="faint" style={{ fontSize: 12 }}>Jika aktif, bukti selisih harus dilampirkan saat ada selisih besar.</div></span>
            </label>

            <div className="modal-foot" style={{ margin: '14px -18px -18px', padding: '0 18px 4px' }}>
              <button className="btn btn-primary" disabled={busy} style={{ marginLeft: 'auto' }}>{busy ? 'Menyimpan…' : 'Simpan Notifikasi'}</button>
            </div>
          </form>
        </div>
      )}

      {tab === 'backup' && (
        <div className="card card-pad">
          <div className="card-head">
            <div><h3>Backup Data</h3><div className="desc">Buat salinan seluruh data transaksi dan pengaturan sistem</div></div>
            <button type="button" className="btn btn-primary" onClick={doBackup} disabled={bkBusy}>
              <Icon name="download" size={14} /> {bkBusy ? 'Memproses…' : 'Backup Sekarang'}
            </button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Nama File</th><th>Ukuran</th><th>Waktu</th><th></th></tr></thead>
              <tbody>
                {backups.length === 0 ? (
                  <tr><td colSpan={4} className="faint" style={{ textAlign: 'center', padding: 18 }}>Belum ada file backup.</td></tr>
                ) : backupPager.paged.map((b) => (
                  <tr key={b.file}>
                    <td className="mono" style={{ fontSize: 12 }}>{b.file}</td>
                    <td>{fmtBytes(b.ukuran)}</td>
                    <td>{new Date(b.waktu).toLocaleString('id-ID')}</td>
                    <td>
                      <div className="td-actions">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadBackup(b.file)}>Unduh</button>
                        {String(b.file).endsWith('.sql') && (
                          <button type="button" className="btn btn-secondary btn-sm" style={{ color: 'var(--danger)' }} onClick={() => { setRestoreTarget(b.file); setRestoreConfirm(''); }}>
                            Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...backupPager.pagerProps} label="backup" />

          {restoreTarget && (
            <div style={{ marginTop: 16, padding: 14, border: '1px solid rgba(220,38,38,0.25)', borderRadius: 10, background: 'rgba(220,38,38,0.03)' }}>
              <div style={{ fontWeight: 700, color: 'var(--danger)', marginBottom: 6 }}>Restore Backup</div>
              <div className="faint" style={{ fontSize: 12, marginBottom: 10, lineHeight: 1.6 }}>
                Restore akan menimpa data saat ini dengan file <span className="mono">{restoreTarget}</span>.
                Sistem akan mencoba membuat backup otomatis sebelum restore. Setelah restore, semua user disarankan login ulang.
              </div>
              <div className="field" style={{ maxWidth: 360 }}>
                <label>Ketik <strong>RESTORE</strong> untuk konfirmasi</label>
                <input value={restoreConfirm} onChange={(e) => setRestoreConfirm(e.target.value)} placeholder="RESTORE" />
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => { setRestoreTarget(''); setRestoreConfirm(''); }} disabled={restoreBusy}>Batal</button>
                <button type="button" className="btn btn-primary" style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={doRestore} disabled={restoreBusy || restoreConfirm !== 'RESTORE'}>
                  {restoreBusy ? 'Memproses restore...' : 'Jalankan Restore'}
                </button>
              </div>
            </div>
          )}

          <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
            <h4 style={{ marginBottom: 4 }}>Retensi / Cleanup (Manual)</h4>
            <div className="faint" style={{ fontSize: 12, marginBottom: 12 }}>Pembersihan manual dengan konfirmasi. Tidak ada penghapusan otomatis.</div>

            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))', gap:14 }}>
              <div style={{ border:'1px solid var(--line)', borderRadius:10, padding:14 }}>
                <div style={{ fontWeight:700, marginBottom:6 }}>Cleanup Backup Lama</div>
                <div className="faint" style={{ fontSize:12, marginBottom:10 }}>Hapus file backup lama di folder backup. File yang dihapus tidak bisa dikembalikan.</div>
                <div className="field"><label>Simpan minimal (file terbaru)</label><input type="number" min="1" value={cleanupKeep} onChange={(e)=>setCleanupKeep(e.target.value)} /></div>
                <div className="field" style={{ marginTop:8 }}><label>Hanya yang lebih lama dari (hari, 0 = abaikan umur)</label><input type="number" min="0" value={cleanupDays} onChange={(e)=>setCleanupDays(e.target.value)} /></div>
                <div className="field" style={{ marginTop:8 }}><label>Ketik <strong>CLEANUP</strong> untuk konfirmasi</label><input value={cleanupConfirm} onChange={(e)=>setCleanupConfirm(e.target.value)} placeholder="CLEANUP" /></div>
                <button type="button" className="btn btn-secondary" style={{ marginTop:10, color:'var(--danger)', borderColor:'rgba(220,38,38,0.35)' }} disabled={cleanupBusy || cleanupConfirm !== 'CLEANUP'} onClick={cleanupBackups}>{cleanupBusy ? 'Memproses...' : 'Bersihkan Backup Lama'}</button>
              </div>

              <div style={{ border:'1px solid rgba(220,38,38,0.2)', borderRadius:10, padding:14, background:'rgba(220,38,38,0.02)' }}>
                <div style={{ fontWeight:700, marginBottom:6, color:'var(--danger)' }}>Cleanup Log Audit Lama</div>
                <div className="faint" style={{ fontSize:12, marginBottom:10 }}>Hapus log audit yang lebih lama dari batas retensi. Minimal 30 hari. Aksi cleanup tetap dicatat ke audit.</div>
                <div className="field"><label>Hapus log lebih lama dari (hari, min 30)</label><input type="number" min="30" value={auditCleanupDays} onChange={(e)=>setAuditCleanupDays(e.target.value)} /></div>
                <div className="field" style={{ marginTop:8 }}><label>Ketik <strong>CLEANUP_AUDIT</strong> untuk konfirmasi</label><input value={auditCleanupConfirm} onChange={(e)=>setAuditCleanupConfirm(e.target.value)} placeholder="CLEANUP_AUDIT" /></div>
                <button type="button" className="btn btn-primary" style={{ marginTop:10, background:'var(--danger)', borderColor:'var(--danger)' }} disabled={auditCleanupBusy || auditCleanupConfirm !== 'CLEANUP_AUDIT'} onClick={cleanupAudit}>{auditCleanupBusy ? 'Memproses...' : 'Bersihkan Log Audit'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'kesehatan' && (
        <div className="card card-pad">
          <div className="card-head" style={{ alignItems:'flex-start', gap:10, flexWrap:'wrap' }}>
            <div><h3>Kesehatan Sistem</h3><div className="desc">Diagnostik konfigurasi dan status layanan (tanpa menampilkan secret). Khusus Super Admin.</div></div>
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              <button type="button" className="btn btn-secondary" onClick={testSmtp} disabled={!!testBusy}>{testBusy==='smtp' ? 'Menguji...' : 'Tes SMTP'}</button>
              <button type="button" className="btn btn-secondary" onClick={testPush} disabled={!!testBusy}>{testBusy==='push' ? 'Menguji...' : 'Tes Push'}</button>
              <button type="button" className="btn btn-secondary" onClick={loadHealth} disabled={healthBusy || !!testBusy}><Icon name="history" size={14} /> {healthBusy ? 'Memuat...' : 'Muat Ulang'}</button>
            </div>
          </div>
          {!health ? <div className="faint" style={{ fontSize:12 }}>{healthBusy ? 'Memuat diagnostik...' : 'Klik muat ulang untuk melihat status sistem.'}</div> : (
            <>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))', gap:12, marginBottom:14 }}>
                {[
                  { label:'Database', ok: health.checks?.db?.ok, detail: health.checks?.db?.ok ? 'Terhubung' : (health.checks?.db?.error || 'Error') },
                  { label:'SMTP Email', ok: health.checks?.smtp?.configured, detail: health.checks?.smtp?.configured ? (health.checks.smtp.host || 'Terkonfigurasi') : 'Belum dikonfigurasi' },
                  { label:'Web Push (VAPID)', ok: health.checks?.push?.vapid_configured, detail: health.checks?.push?.vapid_configured ? 'VAPID aktif' : 'VAPID belum diset' },
                  { label:'APP_URL', ok: health.checks?.app_url?.ok, detail: health.checks?.app_url?.value || 'Belum diset' },
                  { label:'Backup Folder', ok: health.checks?.backup?.ok, detail: (health.checks?.backup?.sql_files ?? 0) + ' file SQL' },
                  { label:'Sesi Aktif', ok: true, detail: ((health.checks?.sessions?.active ?? 0) + ' aktif / ' + (health.checks?.sessions?.total ?? 0) + ' total') },
                ].map((c) => (
                  <div key={c.label} style={{ border:'1px solid var(--line)', borderRadius:10, padding:'12px 14px', background:'#fff' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', gap:8, alignItems:'center' }}>
                      <div style={{ fontSize:12, color:'var(--text-muted)', fontWeight:600 }}>{c.label}</div>
                      <span className={c.ok ? 'badge badge-success' : 'badge badge-warning'}>{c.ok ? 'OK' : 'Perlu Cek'}</span>
                    </div>
                    <div style={{ marginTop:6, fontSize:13, fontWeight:600, wordBreak:'break-word' }}>{c.detail}</div>
                  </div>
                ))}
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <tbody>
                    <tr><td style={{ width:260, color:'var(--text-muted)' }}>Waktu server</td><td className="mono">{health.server_time || '-'}</td></tr>
                    <tr><td style={{ color:'var(--text-muted)' }}>Uptime</td><td>{Math.floor((health.uptime_seconds||0)/3600)} jam {Math.floor(((health.uptime_seconds||0)%3600)/60)} menit</td></tr>
                    <tr><td style={{ color:'var(--text-muted)' }}>Node / Platform</td><td className="mono">{health.node_version || '-'} / {health.platform || '-'} ({health.hostname || '-'})</td></tr>
                    <tr><td style={{ color:'var(--text-muted)' }}>Push subscription</td><td>{health.checks?.push_subscriptions?.total ?? 0} subscription ({health.checks?.push_subscriptions?.users ?? 0} user)</td></tr>
                    <tr><td style={{ color:'var(--text-muted)' }}>Backup terbaru</td><td className="mono">{health.checks?.backup?.latest || '-'}</td></tr>
                    <tr><td style={{ color:'var(--text-muted)' }}>Folder backup</td><td className="mono" style={{ fontSize:12 }}>{health.checks?.backup?.dir || '-'}</td></tr>
                    <tr><td style={{ color:'var(--text-muted)' }}>Kebijakan auth</td><td>Legacy JWT tanpa jti: <strong>{health.checks?.auth_policy?.allow_legacy_jwt_without_jti ? 'Diizinkan (tidak disarankan)' : 'Ditolak'}</strong></td></tr>
                    <tr><td style={{ color:'var(--text-muted)' }}>Batas sesi idle</td><td>{health.settings_summary?.session_idle_timeout_minutes || '-'} menit</td></tr>
                    <tr><td style={{ color:'var(--text-muted)' }}>Maks sesi aktif/user</td><td>{health.settings_summary?.max_active_sessions_per_user || '-'}</td></tr>
                    <tr><td style={{ color:'var(--text-muted)' }}>Panjang password min</td><td>{health.settings_summary?.panjang_password_min || '-'}</td></tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      <div className="card card-pad" style={{ marginTop: 14, background: 'var(--n-50)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text-muted)' }}>
          <Icon name="history" size={15} />
          <span>
            SPDS v1.0 — Sistem Pendistribusian Solar. Login terakhir disimpan di perangkat ini.
            {sys.nama_perusahaan ? <> · <strong style={{ color: 'var(--text)' }}>{sys.nama_perusahaan}</strong></> : null}
          </span>
        </div>
      </div>
    </div>
  );
}