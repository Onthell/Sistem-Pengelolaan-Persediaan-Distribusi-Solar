import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { dashboardPath } from './nav';
import AppShell from './components/layout/AppShell';
import FieldShell from './components/layout/FieldShell';
import Login from './pages/Login';
import RequestAccount from './pages/RequestAccount';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import WajibGantiPassword from './pages/WajibGantiPassword';

// Admin pages
import AdminDashboard from './pages/admin/Dashboard';
import MasterJenisSolar from './pages/admin/master/JenisSolar';
import MasterSupplier from './pages/admin/master/Supplier';
import MasterJettyTangki from './pages/admin/master/JettyTangki';
import MasterCustomer from './pages/admin/master/Customer';
import MasterArmada from './pages/admin/master/Armada';
import MasterUser from './pages/admin/master/User';
import MonitoringStok from './pages/admin/persediaan/MonitoringStok';
import SolarMasuk from './pages/admin/persediaan/SolarMasuk';
import MutasiStok from './pages/admin/persediaan/MutasiStok';

import Permintaan from './pages/admin/distribusi/Permintaan';
import Spj from './pages/admin/distribusi/Spj';
import Jadwal from './pages/admin/distribusi/Jadwal';
import Loading from './pages/admin/distribusi/Loading';
import Pengiriman from './pages/admin/distribusi/Pengiriman';
import MonitoringDistribusi from './pages/admin/monitoring/MonitoringDistribusi';
import MonitoringArmada from './pages/admin/monitoring/MonitoringArmada';
import MonitoringSupirKernet from './pages/admin/monitoring/MonitoringSupirKernet';

import Laporan from './pages/admin/monitoring/Laporan';
// import Peta from './pages/admin/monitoring/Peta'; // dinonaktifkan sementara - dilanjutkan proyek mendatang
import AuditTrail from './pages/admin/AuditTrail';

// Super admin
import SuperAdminDashboard from './pages/superadmin/Dashboard';
import AccountRequests from './pages/superadmin/AccountRequests';

// Pimpinan
import PimpinanDashboard from './pages/pimpinan/Dashboard';
import PimpinanMonitoringDistribusi from './pages/pimpinan/MonitoringDistribusi';
import PimpinanMonitoringArmada from './pages/pimpinan/MonitoringArmada';

import PimpinanLaporan from './pages/pimpinan/Laporan';
import PimpinanReorder from './pages/pimpinan/Reorder';
import PimpinanDokumen from './pages/pimpinan/Dokumen';
// import PimpinanPeta from './pages/pimpinan/Peta'; // dinonaktifkan sementara - dilanjutkan proyek mendatang

// Kapten
import KaptenDashboard from './pages/kapten/Dashboard';
import KaptenTugasSaya from './pages/kapten/TugasSaya';
import KaptenRiwayat from './pages/kapten/Riwayat';

// Jetty
import JettyDashboard from './pages/jetty/Dashboard';
import JettyAntrian from './pages/jetty/Antrian';
import JettyPenerimaanLangsung from './pages/jetty/PenerimaanLangsung';
import JettyRiwayat from './pages/jetty/Riwayat';

// Supir
import SupirDashboard from './pages/supir/Dashboard';
import SupirTugas from './pages/supir/Tugas';
import SupirTugasPengambilan from './pages/supir/TugasPengambilan';
import SupirRiwayat from './pages/supir/Riwayat';

// Kernet
import KernetDashboard from './pages/kernet/Dashboard';
import KernetTugas from './pages/kernet/Tugas';
import KernetRiwayat from './pages/kernet/Riwayat';

import Pengaturan from './pages/Pengaturan';
import Profil from './pages/Profil';

/** Guard: redirect bukan role-nya */
function Guard({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.must_change_password) return <Navigate to="/wajib-ganti-password" replace />;
  if (user.role !== role) return <Navigate to={dashboardPath(user.role)} replace />;
  return children;
}

function Splash() {
  return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--n-900)', color: '#fff' }}><div style={{ textAlign: 'center' }}><div className="spinner" /><span style={{ fontSize: 13 }}>Memuat…</span></div></div>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/minta-akun" element={<RequestAccount />} />
      <Route path="/lupa-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/wajib-ganti-password" element={<WajibGantiPassword />} />

      <Route path="/superadmin" element={<Guard role="super_admin"><AppShell /></Guard>}>
        <Route index element={<Navigate to="/superadmin/dashboard" replace />} />
        <Route path="dashboard" element={<SuperAdminDashboard />} />
        <Route path="jenis-solar" element={<MasterJenisSolar />} />
        <Route path="supplier" element={<MasterSupplier />} />
        <Route path="jetty-tangki" element={<MasterJettyTangki />} />
        <Route path="customer" element={<MasterCustomer />} />
        <Route path="armada" element={<MasterArmada />} />
        <Route path="users" element={<MasterUser />} />
        <Route path="permintaan-akun" element={<AccountRequests />} />
        <Route path="audit" element={<AuditTrail />} />
        <Route path="pengaturan" element={<Pengaturan />} />
        <Route path="profil" element={<Profil />} />
        <Route path="*" element={<HomeRedirect />} />
      </Route>

      <Route path="/admin" element={<Guard role="admin"><AppShell /></Guard>}>
        <Route index element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="monitoring-stok" element={<MonitoringStok />} />
        <Route path="tugas-pengambilan" element={<Navigate to="/admin/solar-masuk?tab=tugas" replace />} />

        <Route path="solar-masuk" element={<SolarMasuk />} />
        <Route path="solar-masuk/:id" element={<SolarMasuk />} />
        <Route path="mutasi-stok" element={<MutasiStok />} />
        <Route path="permintaan" element={<Permintaan />} />
        <Route path="permintaan/:id" element={<Permintaan />} />
        <Route path="spj" element={<Spj />} />
        <Route path="spj/:id" element={<Spj />} />
        <Route path="jadwal" element={<Jadwal />} />
        <Route path="loading" element={<Loading />} />
        <Route path="loading/:id" element={<Loading />} />
        <Route path="pengiriman" element={<Pengiriman />} />
        <Route path="pengiriman/:id" element={<Pengiriman />} />
        <Route path="monitoring-distribusi" element={<MonitoringDistribusi />} />
        <Route path="monitoring-armada" element={<MonitoringArmada />} />
        <Route path="monitoring-supir-kernet" element={<MonitoringSupirKernet />} />

        <Route path="laporan" element={<Laporan />} />
        {/* <Route path="peta" element={<Peta />} /> dinonaktifkan sementara - dilanjutkan proyek mendatang */}
        <Route path="profil" element={<Profil />} />
        <Route path="*" element={<HomeRedirect />} />
      </Route>

      <Route path="/pimpinan" element={<Guard role="pimpinan"><AppShell /></Guard>}>
        <Route index element={<Navigate to="/pimpinan/dashboard" replace />} />
        <Route path="dashboard" element={<PimpinanDashboard />} />
        <Route path="monitoring-distribusi" element={<PimpinanMonitoringDistribusi />} />
        <Route path="monitoring-armada" element={<PimpinanMonitoringArmada />} />

        <Route path="laporan" element={<PimpinanLaporan />} />
        <Route path="reorder" element={<PimpinanReorder />} />
        <Route path="monitoring-stok" element={<Navigate to="/pimpinan/reorder" replace />} />
        <Route path="dokumen" element={<PimpinanDokumen />} />
        {/* <Route path="peta" element={<PimpinanPeta />} /> dinonaktifkan sementara - dilanjutkan proyek mendatang */}
        <Route path="audit" element={<AuditTrail />} />
        <Route path="profil" element={<Profil />} />
        <Route path="*" element={<HomeRedirect />} />
      </Route>

      <Route path="/kapten" element={<Guard role="kapten"><FieldShell /></Guard>}>
        <Route index element={<Navigate to="/kapten/dashboard" replace />} />
        <Route path="dashboard" element={<KaptenDashboard />} />
        <Route path="tugas-saya" element={<KaptenTugasSaya />} />
        <Route path="tugas-pengambilan" element={<Navigate to="/kapten/tugas-saya?tab=ambil" replace />} />
        <Route path="tugas" element={<Navigate to="/kapten/tugas-saya?tab=konfirmasi" replace />} />
        <Route path="riwayat" element={<KaptenRiwayat />} />
        <Route path="profil" element={<Profil />} />
        <Route path="*" element={<HomeRedirect />} />
      </Route>

      <Route path="/jetty" element={<Guard role="jetty"><FieldShell /></Guard>}>
        <Route index element={<Navigate to="/jetty/dashboard" replace />} />
        <Route path="dashboard" element={<JettyDashboard />} />
        <Route path="penerimaan-langsung" element={<JettyPenerimaanLangsung />} />
        <Route path="antrian" element={<JettyAntrian />} />
        <Route path="riwayat" element={<JettyRiwayat />} />
        <Route path="profil" element={<Profil />} />
        <Route path="*" element={<HomeRedirect />} />
      </Route>

      <Route path="/supir" element={<Guard role="supir"><FieldShell /></Guard>}>
        <Route index element={<Navigate to="/supir/dashboard" replace />} />
        <Route path="dashboard" element={<SupirDashboard />} />
        <Route path="tugas-pengambilan" element={<SupirTugasPengambilan />} />
        <Route path="tugas" element={<SupirTugas />} />
        <Route path="riwayat" element={<SupirRiwayat />} />
        <Route path="profil" element={<Profil />} />
        <Route path="*" element={<HomeRedirect />} />
      </Route>

      <Route path="/kernet" element={<Guard role="kernet"><FieldShell /></Guard>}>
        <Route index element={<Navigate to="/kernet/dashboard" replace />} />
        <Route path="dashboard" element={<KernetDashboard />} />
        <Route path="tugas" element={<KernetTugas />} />
        <Route path="riwayat" element={<KernetRiwayat />} />
        <Route path="profil" element={<Profil />} />
        <Route path="*" element={<HomeRedirect />} />
      </Route>

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}

function HomeRedirect() {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) return <Navigate to="/login" replace />;
  if (location.pathname === '/') return <Navigate to={dashboardPath(user.role)} replace />;

  // Alamat tidak dikenal: tampilkan pesan, JANGAN memantul ke /login
  // (pada versi bundle lama hal itu menyebabkan lingkaran redirect tanpa isi).
  return (
    <div style={{ padding: '64px 24px', textAlign: 'center' }}>
      <h2>Halaman tidak ditemukan</h2>
      <p style={{ color: 'var(--text-muted)', marginTop: 6 }}>
        Alamat <code>{location.pathname}</code> tidak tersedia untuk peran Anda.
      </p>
      <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => window.location.reload()}>
        Muat ulang aplikasi
      </button>
    </div>
  );
}
