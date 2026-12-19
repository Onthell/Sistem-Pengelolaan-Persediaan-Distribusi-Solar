import { Link } from 'react-router-dom';
import { useData } from '../../hooks/useData';
import { PageHead, Spinner } from '../../components/ui/common';
import { Icon } from '../../components/ui/Icon';

const ROLE_LABEL = {
  super_admin: 'Super Admin',
  admin: 'Admin Kantor',
  pimpinan: 'Pimpinan',
  kapten: 'Kapten',
  jetty: 'Petugas Jetty',
  supir: 'Supir',
};

const AKSES = [
  { to: '/superadmin/jenis-solar', label: 'Jenis Solar', icon: 'inbox', desc: 'Kategori produk solar' },
  { to: '/superadmin/supplier', label: 'Supplier', icon: 'supplier', desc: 'Pemasok solar' },
  { to: '/superadmin/jetty-tangki', label: 'Jetty & Tangki', icon: 'tank', desc: 'Titik terima dan tangki timbun' },
  { to: '/superadmin/customer', label: 'Pelanggan & Lokasi', icon: 'customer', desc: 'Tujuan pengiriman' },
  { to: '/superadmin/armada', label: 'Truk, Supir & Kernet', icon: 'truck', desc: 'Armada distribusi' },
  { to: '/superadmin/users', label: 'Pengguna', icon: 'user', desc: 'Akun dan peran login' },
  { to: '/superadmin/permintaan-akun', label: 'Permintaan Akun', icon: 'user', desc: 'Tinjau self-request akun baru' },
  { to: '/superadmin/pengaturan', label: 'Hak Akses & Sistem', icon: 'settings', desc: 'Matriks izin, kop, backup' },
  { to: '/superadmin/audit', label: 'Log Aktivitas', icon: 'history', desc: 'Jejak audit sistem' },
];

export default function SuperAdminDashboard() {
  const { data, loading } = useData('/api/master/users');
  const { data: health } = useData('/api/settings/health');
  const { data: sens } = useData('/api/audit?sensitive=1');
  const users = data?.data || [];
  const sensitiveRows = (sens?.data || []).slice(0, 5);
  const aktif = users.filter((u) => u.is_active).length;
  const perRole = users.reduce((m, u) => {
    m[u.role] = (m[u.role] || 0) + 1;
    return m;
  }, {});

  return (
    <div>
      <PageHead
        title="Dashboard Super Admin"
        subtitle="Kewenangan sistem: data master, pengguna, hak akses, pengaturan, dan log aktivitas"
      />

      {health && (!health.checks?.smtp?.configured || !health.checks?.push?.vapid_configured || !health.checks?.app_url?.ok) && (
        <div className="card card-pad" style={{ marginBottom: 16, borderColor: 'rgba(245,158,11,0.35)', background: '#fffbeb' }}>
          <div className="card-head" style={{ marginBottom: 8 }}>
            <div>
              <h3 style={{ color: '#92400e' }}>Perhatian Konfigurasi Sistem</h3>
              <div className="desc">Beberapa fitur butuh konfigurasi agar berjalan optimal.</div>
            </div>
            <Link className="btn btn-secondary btn-sm" to="/superadmin/pengaturan">Buka Pengaturan</Link>
          </div>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            {!health.checks?.smtp?.configured && <span className="badge badge-warning">SMTP email belum dikonfigurasi</span>}
            {!health.checks?.push?.vapid_configured && <span className="badge badge-warning">Web Push (VAPID) belum dikonfigurasi</span>}
            {!health.checks?.app_url?.ok && <span className="badge badge-warning">APP_URL belum diset</span>}
            {health.checks?.auth_policy?.allow_legacy_jwt_without_jti && <span className="badge badge-danger">Legacy JWT tanpa jti masih diizinkan</span>}
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
        <div className="card card-pad">
          <div className="faint" style={{ fontSize: 12 }}>Total Pengguna</div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{loading ? '…' : users.length}</div>
        </div>
        <div className="card card-pad">
          <div className="faint" style={{ fontSize: 12 }}>Akun Aktif</div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{loading ? '…' : aktif}</div>
        </div>
        <div className="card card-pad">
          <div className="faint" style={{ fontSize: 12 }}>Akun Nonaktif</div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{loading ? '…' : users.length - aktif}</div>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="card-head">
          <div>
            <h3>Aksi Admin Sensitif (Terbaru)</h3>
            <div className="desc">Reset password, cabut sesi, restore, hapus, perubahan pengaturan/akun.</div>
          </div>
          <Link className="btn btn-secondary btn-sm" to="/superadmin/audit">Buka Log Aktivitas</Link>
        </div>
        {!sensitiveRows.length ? <div className="faint" style={{ fontSize:12 }}>Belum ada aksi sensitif tercatat.</div> : (
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Target</th><th>Status</th></tr></thead>
            <tbody>{sensitiveRows.map((r) => (
              <tr key={r.id}>
                <td style={{ fontSize:12 }}>{r.waktu ? new Date(r.waktu).toLocaleString('id-ID') : '-'}</td>
                <td>{r.pengguna || r.user_nama || '-'}</td>
                <td><span className="badge badge-warning">{r.aksi || '-'}</span></td>
                <td>{r.target || '-'}</td>
                <td>{r.sukses === false ? <span className="badge badge-danger">Gagal</span> : <span className="badge badge-success">OK</span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="card-head">
          <div>
            <h3>Pengguna per Peran</h3>
            <div className="desc">Jumlah akun aktif dan nonaktif menurut peran</div>
          </div>
        </div>
        {loading ? <Spinner /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Peran</th><th style={{ textAlign: 'right' }}>Jumlah</th></tr></thead>
              <tbody>
                {Object.keys(ROLE_LABEL).map((r) => (
                  <tr key={r}>
                    <td>{ROLE_LABEL[r]}</td>
                    <td style={{ textAlign: 'right' }}>{perRole[r] || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card card-pad">
        <div className="card-head">
          <div>
            <h3>Akses Cepat</h3>
            <div className="desc">Seluruh kewenangan yang tidak dimiliki Admin Kantor</div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
          {AKSES.map((a) => (
            <Link key={a.to} to={a.to} className="card card-pad" style={{ textDecoration: 'none', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <Icon name={a.icon} size={18} />
              <span>
                <strong style={{ display: 'block' }}>{a.label}</strong>
                <span className="faint" style={{ fontSize: 12 }}>{a.desc}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
