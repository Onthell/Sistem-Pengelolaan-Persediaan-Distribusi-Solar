export const NAV = {
  super_admin: [
    { section: null, items: [{ key: 'dashboard', label: 'Dashboard', path: '/superadmin/dashboard', icon: 'dashboard' }] },
    { section: 'Data Master', items: [
      { key: 'jenis-solar', label: 'Jenis Solar', path: '/superadmin/jenis-solar', icon: 'inbox' },
      { key: 'jetty-tangki', label: 'Jetty & Tangki', path: '/superadmin/jetty-tangki', icon: 'tank' },
      { key: 'supplier', label: 'Supplier', path: '/superadmin/supplier', icon: 'supplier' },
      { key: 'customer', label: 'Pelanggan & Lokasi', path: '/superadmin/customer', icon: 'customer' },
      { key: 'armada', label: 'Truk, Supir & Kernet', path: '/superadmin/armada', icon: 'truck' },
      { key: 'users', label: 'Pengguna', path: '/superadmin/users', icon: 'user' },
    ]},
    { section: 'Sistem', items: [
      { key: 'audit', label: 'Log Aktivitas', path: '/superadmin/audit', icon: 'history' },
      { key: 'pengaturan', label: 'Pengaturan', path: '/superadmin/pengaturan', icon: 'settings' },
    ] },
  ],
  admin: [
    { section: null, items: [{ key: 'dashboard', label: 'Dashboard', path: '/admin/dashboard', icon: 'dashboard' }] },
    { section: 'Persediaan', items: [
      { key: 'monitoring-stok', label: 'Monitoring Stok', path: '/admin/monitoring-stok', icon: 'gauge' },
      { key: 'tugas-pengambilan', label: 'Tugas Pengambilan', path: '/admin/tugas-pengambilan', icon: 'inbox' },
      { key: 'solar-masuk', label: 'Solar Masuk', path: '/admin/solar-masuk', icon: 'inbox' },
      { key: 'mutasi-stok', label: 'Distribusi Solar', path: '/admin/mutasi-stok', icon: 'list' },
    ]},
    { section: 'Distribusi', items: [
      { key: 'permintaan', label: 'Permintaan Solar', path: '/admin/permintaan', icon: 'clip' },
      { key: 'spj', label: 'SPJ', path: '/admin/spj', icon: 'list' },
      { key: 'loading', label: 'Monitoring Loading', path: '/admin/loading', icon: 'loading' },
      { key: 'jadwal', label: 'Jadwal Pengiriman', path: '/admin/jadwal', icon: 'calendar' },
      { key: 'pengiriman', label: 'Pengiriman Berjalan', path: '/admin/pengiriman', icon: 'delivery' },
    ]},
    { section: 'Monitoring & Laporan', items: [
      { key: 'monitoring-distribusi', label: 'Monitoring Distribusi', path: '/admin/monitoring-distribusi', icon: 'monitor' },
      { key: 'monitoring-armada', label: 'Monitoring Armada', path: '/admin/monitoring-armada', icon: 'truck' },

      { key: 'laporan', label: 'Laporan', path: '/admin/laporan', icon: 'report' },
      { key: 'peta', label: 'Peta Truk', path: '/admin/peta', icon: 'map', disabled: true }, // dinonaktifkan sementara - dilanjutkan proyek mendatang
    ]},
    { section: 'Lainnya', items: [
      { key: 'pengaturan', label: 'Pengaturan', path: '/admin/pengaturan', icon: 'settings' },
    ] },
  ],
  pimpinan: [
    { section: null, items: [{ key: 'dashboard', label: 'Dashboard', path: '/pimpinan/dashboard', icon: 'dashboard' }] },
    { section: 'Perencanaan', items: [
      { key: 'reorder', label: 'Reorder Stok', path: '/pimpinan/reorder', icon: 'gauge' },
    ]},
    { section: 'Monitoring', items: [
      { key: 'monitoring-stok', label: 'Monitoring Stok', path: '/pimpinan/monitoring-stok', icon: 'gauge' },
      { key: 'monitoring-distribusi', label: 'Monitoring Distribusi', path: '/pimpinan/monitoring-distribusi', icon: 'monitor' },
      { key: 'monitoring-armada', label: 'Monitoring Armada', path: '/pimpinan/monitoring-armada', icon: 'truck' },

    ]},
    { section: 'Laporan', items: [
      { key: 'laporan', label: 'Laporan', path: '/pimpinan/laporan', icon: 'report' },
      { key: 'dokumen', label: 'Dokumen & Bukti', path: '/pimpinan/dokumen', icon: 'attachment' },
      { key: 'peta', label: 'Peta Truk', path: '/pimpinan/peta', icon: 'map', disabled: true }, // dinonaktifkan sementara - dilanjutkan proyek mendatang
    ]},
    { section: 'Lainnya', items: [
      { key: 'audit', label: 'Log Aktivitas', path: '/pimpinan/audit', icon: 'history' },
      { key: 'pengaturan', label: 'Pengaturan', path: '/pimpinan/pengaturan', icon: 'settings' },
    ] },
  ],
  kapten: [
    { section: null, items: [{ key: 'dashboard', label: 'Dashboard', path: '/kapten/dashboard', icon: 'dashboard' }] },
    { section: 'Penerimaan', items: [
      { key: 'tugas-pengambilan', label: 'Tugas Pengambilan', path: '/kapten/tugas-pengambilan', icon: 'inbox' },
      { key: 'tugas', label: 'Penerimaan Tugas', path: '/kapten/tugas', icon: 'inbox' },
      { key: 'riwayat', label: 'Riwayat Penerimaan', path: '/kapten/riwayat', icon: 'history' },
    ]},
    { section: 'Lainnya', items: [{ key: 'pengaturan', label: 'Pengaturan', path: '/kapten/pengaturan', icon: 'settings' }] },
  ],
  jetty: [
    { section: null, items: [{ key: 'dashboard', label: 'Dashboard', path: '/jetty/dashboard', icon: 'dashboard' }] },
    { section: 'Loading', items: [
      { key: 'penerimaan-langsung', label: 'Penerimaan Langsung', path: '/jetty/penerimaan-langsung', icon: 'inbox' },
      { key: 'antrian', label: 'Antrian Loading', path: '/jetty/antrian', icon: 'loading' },
      { key: 'riwayat', label: 'Riwayat Loading', path: '/jetty/riwayat', icon: 'history' },
    ]},
    { section: 'Lainnya', items: [{ key: 'pengaturan', label: 'Pengaturan', path: '/jetty/pengaturan', icon: 'settings' }] },
  ],
  supir: [
    { section: null, items: [{ key: 'dashboard', label: 'Dashboard', path: '/supir/dashboard', icon: 'dashboard' }] },
    { section: 'Pengiriman', items: [
      { key: 'tugas-pengambilan', label: 'Tugas Pengambilan', path: '/supir/tugas-pengambilan', icon: 'inbox' },
      { key: 'tugas', label: 'Tugas Pengiriman', path: '/supir/tugas', icon: 'delivery' },
      { key: 'riwayat', label: 'Riwayat Pengiriman', path: '/supir/riwayat', icon: 'history' },
    ]},
    { section: 'Lainnya', items: [{ key: 'pengaturan', label: 'Pengaturan', path: '/supir/pengaturan', icon: 'settings' }] },
  ],
};

export const ROLE_LABEL = {
  super_admin: 'Super Admin',
  admin: 'Admin Kantor',
  pimpinan: 'Pimpinan / Manajer',
  kapten: 'Kapten Kapal',
  jetty: 'Petugas Jetty',
  supir: 'Supir Truk',
};

/**
 * Segmen URL untuk sebuah peran.
 * Peran `super_admin` memakai segmen `superadmin` (tanpa garis bawah),
 * sehingga jangan pernah membentuk URL langsung dari nilai role.
 */
export function rolePath(role) {
  return role === 'super_admin' ? 'superadmin' : role;
}

/** Alamat dashboard untuk sebuah peran. */
export function dashboardPath(role) {
  return `/${rolePath(role)}/dashboard`;
}