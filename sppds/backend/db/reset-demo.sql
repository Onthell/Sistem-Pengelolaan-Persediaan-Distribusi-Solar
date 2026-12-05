-- RESET TOTAL (kecuali 1 superadmin) + seed config/master demo
-- Konfirmasi pengguna sudah diberikan secara eksplisit sebelum menjalankan.
-- Jalankan: psql -U postgres -d spds -f backend/db/reset-demo.sql

BEGIN;

-- 1) Bersihkan semua tabel public (kecuali struktur)
TRUNCATE TABLE
  audit_log,
  notifications,
  stok_mutasi,
  pengiriman,
  loading,
  spj_truk,
  spj,
  permintaan,
  tugas_pengambilan_tangki,
  tugas_pengambilan,
  penerimaan,
  role_permissions,
  settings,
  tangki,
  jetties,
  jenis_solar,
  suppliers,
  lokasi_customer,
  customers,
  truk,
  supir,
  kernet,
  users
RESTART IDENTITY CASCADE;

-- 2) Superadmin yang dipertahankan
INSERT INTO users (id, username, password_hash, nama, role, telepon, is_active)
VALUES (
  'f529ff64-80ec-4462-bda8-a1350035d45a',
  'superadmin',
  '$2b$10$wcwRpTWnH5JtYucc.r4TzuYQ.Io7Mlf5gzrTiosROg.e2CWskCMHC',
  'JBSM Admin',
  'super_admin',
  '088080080808',
  true
);

-- 3) Settings default
INSERT INTO settings (key, value) VALUES
  ('alamat_perusahaan',''),
  ('alert_loading_wait_hours','2'),
  ('alert_pengiriman_depart_hours','24'),
  ('alert_spj_late_hours','24'),
  ('alert_task_pending_hours','4'),
  ('nama_perusahaan','PT Jaya Bakti Solusi Mandiri'),
  ('notif_jadwal','1'),
  ('notif_loading_baru','1'),
  ('notif_loading_terlambat','1'),
  ('notif_pengiriman_terlambat','1'),
  ('notif_permintaan','1'),
  ('notif_spj_terlambat','1'),
  ('notif_stok_min','1'),
  ('notif_tugas_menunggu','1'),
  ('npwp_perusahaan',''),
  ('panjang_password_min','6'),
  ('prefix_pn','PN'),
  ('prefix_req','REQ'),
  ('prefix_spj','SPJ'),
  ('selisih_toleransi_liter','0'),
  ('selisih_toleransi_persen','0'),
  ('selisih_wajib_alasan','1'),
  ('selisih_wajib_bukti','0'),
  ('telepon_perusahaan','')
ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value;

-- 4) Role permissions default (semua menu aktif; superadmin dibatasi di aplikasi)
-- Admin
INSERT INTO role_permissions (role, menu_key, can_view, can_add, can_edit, can_delete, can_print) VALUES
('admin','dashboard',true,true,true,true,true),
('admin','solar-masuk',true,true,true,true,true),
('admin','mutasi-stok',true,true,true,true,true),
('admin','monitoring-stok',true,true,true,true,true),
('admin','tugas-pengambilan',true,true,true,true,true),
('admin','permintaan',true,true,true,true,true),
('admin','spj',true,true,true,true,true),
('admin','jadwal',true,true,true,true,true),
('admin','loading',true,true,true,true,true),
('admin','pengiriman',true,true,true,true,true),
('admin','monitoring-distribusi',true,true,true,true,true),
('admin','monitoring-armada',true,true,true,true,true),
('admin','monitoring-tangki',true,true,true,true,true),
('admin','laporan',true,true,true,true,true),
('admin','peta',true,true,true,true,true),
('admin','audit',true,true,true,true,true),
('admin','customer',true,true,true,true,true),
('admin','supplier',true,true,true,true,true),
('admin','jenis-solar',true,true,true,true,true),
('admin','jetty-tangki',true,true,true,true,true),
('admin','armada',true,true,true,true,true),
('admin','users',true,true,true,true,true),
('admin','pengaturan',true,true,true,true,true)
ON CONFLICT DO NOTHING;

-- Pimpinan
INSERT INTO role_permissions (role, menu_key, can_view, can_add, can_edit, can_delete, can_print) VALUES
('pimpinan','dashboard',true,true,true,true,true),
('pimpinan','reorder',true,true,true,true,true),
('pimpinan','monitoring-stok',true,true,true,true,true),
('pimpinan','monitoring-distribusi',true,true,true,true,true),
('pimpinan','monitoring-armada',true,true,true,true,true),
('pimpinan','monitoring-tangki',true,true,true,true,true),
('pimpinan','laporan',true,true,true,true,true),
('pimpinan','dokumen',true,true,true,true,true),
('pimpinan','peta',true,true,true,true,true),
('pimpinan','audit',true,true,true,true,true),
('pimpinan','pengaturan',true,true,true,true,true)
ON CONFLICT DO NOTHING;

-- Kapten
INSERT INTO role_permissions (role, menu_key, can_view, can_add, can_edit, can_delete, can_print) VALUES
('kapten','dashboard',true,true,true,true,true),
('kapten','tugas-pengambilan',true,true,true,true,true),
('kapten','tugas',true,true,true,true,true),
('kapten','riwayat',true,true,true,true,true),
('kapten','pengaturan',true,true,true,true,true)
ON CONFLICT DO NOTHING;

-- Jetty
INSERT INTO role_permissions (role, menu_key, can_view, can_add, can_edit, can_delete, can_print) VALUES
('jetty','dashboard',true,true,true,true,true),
('jetty','penerimaan-langsung',true,true,true,true,true),
('jetty','antrian',true,true,true,true,true),
('jetty','riwayat',true,true,true,true,true),
('jetty','pengaturan',true,true,true,true,true)
ON CONFLICT DO NOTHING;

-- Supir
INSERT INTO role_permissions (role, menu_key, can_view, can_add, can_edit, can_delete, can_print) VALUES
('supir','dashboard',true,true,true,true,true),
('supir','tugas-pengambilan',true,true,true,true,true),
('supir','tugas',true,true,true,true,true),
('supir','riwayat',true,true,true,true,true),
('supir','pengaturan',true,true,true,true,true)
ON CONFLICT DO NOTHING;

-- 5) Master data demo
INSERT INTO jetties (id, nama, lokasi, is_active) VALUES
('11111111-1111-4111-8111-111111111111', 'Jetty JBSM Mahkota II', 'Samarinda', true);

INSERT INTO jenis_solar (id, kode, nama, keterangan, is_active) VALUES
('22222222-2222-4222-8222-222222222221', 'HSD', 'High Speed Diesel', 'Solar industri', true),
('22222222-2222-4222-8222-222222222222', 'MFO', 'Marine Fuel Oil', 'Bahan bakar kapal', true),
('22222222-2222-4222-8222-222222222223', 'BIO', 'Bio Solar', 'Biosolar', true);

INSERT INTO tangki (id, jetty_id, kode, kapasitas, stok_saat_ini, batas_minimum, jenis_solar_id, status, keterangan, is_active) VALUES
('33333333-3333-4333-8333-333333333331', '11111111-1111-4111-8111-111111111111', 'T-01 HSD', 1750000.00, 850000.00, 150000.00, '22222222-2222-4222-8222-222222222221', 'normal', 'Tangki utama HSD', true),
('33333333-3333-4333-8333-333333333332', '11111111-1111-4111-8111-111111111111', 'T-02 MFO', 1200000.00, 60000.00, 150000.00, '22222222-2222-4222-8222-222222222222', 'rendah', 'Tangki MFO - perlu reorder', true),
('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'T-03 BIO', 500000.00, 250000.00, 50000.00, '22222222-2222-4222-8222-222222222223', 'normal', 'Tangki Bio Solar', true);

INSERT INTO suppliers (id, kode_supplier, nama, jenis, alamat, telepon, kontak_pic, is_active) VALUES
('44444444-4444-4444-8444-444444444441', 'SUP-001', 'PT Pertamina Patra Niaga', 'perusahaan', 'Balikpapan', '0542-111111', 'Andi', true),
('44444444-4444-4444-8444-444444444442', 'SUP-002', 'PT Bahtera Energi', 'perusahaan', 'Samarinda', '0541-222222', 'Budi', true),
('44444444-4444-4444-8444-444444444443', 'SUP-003', 'PT Sumber Solar Nusantara', 'perusahaan', 'Bontang', '0548-333333', 'Citra', true);

INSERT INTO customers (id, kode_pelanggan, nama, jenis_perusahaan, alamat, telepon, kontak_pic, is_active) VALUES
('55555555-5555-4555-8555-555555555551', 'PLG-001', 'PT Batu Bara Sejahtera', 'perusahaan', 'Kutai Kartanegara', '0541-700001', 'Rudi', true),
('55555555-5555-4555-8555-555555555552', 'PLG-002', 'PT Kaltim Energi Mandiri', 'perusahaan', 'Samarinda', '0541-700002', 'Sari', true),
('55555555-5555-4555-8555-555555555553', 'PLG-003', 'PT Mahakam Logistik', 'perusahaan', 'Samarinda', '0541-700003', 'Tono', true),
('55555555-5555-4555-8555-555555555554', 'PLG-004', 'PT Borneo Mining', 'perusahaan', 'Berau', '0554-700004', 'Wati', true),
('55555555-5555-4555-8555-555555555555', 'PLG-005', 'PT Delta Transport', 'perusahaan', 'Balikpapan', '0542-700005', 'Yusuf', true);

INSERT INTO lokasi_customer (id, customer_id, nama, alamat, is_active) VALUES
('66666666-6666-4666-8666-666666666661', '55555555-5555-4555-8555-555555555551', 'Site Tambang A', 'Kutai Kartanegara', true),
('66666666-6666-4666-8666-666666666662', '55555555-5555-4555-8555-555555555552', 'Depot Samarinda', 'Samarinda', true),
('66666666-6666-4666-8666-666666666663', '55555555-5555-4555-8555-555555555553', 'Gudang Mahakam', 'Samarinda', true),
('66666666-6666-4666-8666-666666666664', '55555555-5555-4555-8555-555555555554', 'Site Berau', 'Berau', true),
('66666666-6666-4666-8666-666666666665', '55555555-5555-4555-8555-555555555555', 'Pool Balikpapan', 'Balikpapan', true);

INSERT INTO truk (id, kode_truk, nomor_polisi, kapasitas, status, keterangan, is_active) VALUES
('77777777-7777-4777-8777-777777777771', 'TRK-001', 'KT 1234 AB', 8000, 'tersedia', 'Truk tangki 8KL', true),
('77777777-7777-4777-8777-777777777772', 'TRK-002', 'KT 5678 CD', 8000, 'tersedia', 'Truk tangki 8KL', true),
('77777777-7777-4777-8777-777777777773', 'TRK-003', 'KT 9012 EF', 5000, 'tersedia', 'Truk tangki 5KL', true);

INSERT INTO supir (id, nama, telepon, nik, sim, is_active) VALUES
('88888888-8888-4888-8888-888888888881', 'Herman', '081200000001', '6401010101010001', 'B2', true),
('88888888-8888-4888-8888-888888888882', 'Dedi', '081200000002', '6401010101010002', 'B2', true),
('88888888-8888-4888-8888-888888888883', 'Rizal', '081200000003', '6401010101010003', 'B2', true);

INSERT INTO kernet (id, nama, telepon, nik, is_active) VALUES
('99999999-9999-4999-8999-999999999991', 'Joko', '081300000001', '6402020202020001', true),
('99999999-9999-4999-8999-999999999992', 'Agus', '081300000002', '6402020202020002', true);

COMMIT;
