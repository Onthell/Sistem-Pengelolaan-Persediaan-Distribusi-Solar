-- SPDS Seed Data
-- Data awal untuk testing & demo

BEGIN;

-- ============================================================
-- USERS (password: 'password123' → bcrypt hash)
-- ============================================================
INSERT INTO users (id, username, password_hash, nama, role, telepon) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'admin', '$2b$10$wcwRpTWnH5JtYucc.r4TzuYQ.Io7Mlf5gzrTiosROg.e2CWskCMHC', 'Admin SPDS', 'admin', '081200000001'),
  ('a0000000-0000-0000-0000-000000000002', 'pimpinan', '$2b$10$wcwRpTWnH5JtYucc.r4TzuYQ.Io7Mlf5gzrTiosROg.e2CWskCMHC', 'Budi Santoso', 'pimpinan', '081200000002'),
  ('a0000000-0000-0000-0000-000000000003', 'kapten.surya', '$2b$10$wcwRpTWnH5JtYucc.r4TzuYQ.Io7Mlf5gzrTiosROg.e2CWskCMHC', 'Surya Pratama', 'kapten', '081200000003'),
  ('a0000000-0000-0000-0000-000000000004', 'jetty.andi', '$2b$10$wcwRpTWnH5JtYucc.r4TzuYQ.Io7Mlf5gzrTiosROg.e2CWskCMHC', 'Andi Wijaya', 'jetty', '081200000004'),
  ('a0000000-0000-0000-0000-000000000005', 'supir.herman', '$2b$10$wcwRpTWnH5JtYucc.r4TzuYQ.Io7Mlf5gzrTiosROg.e2CWskCMHC', 'Herman Susanto', 'supir', '081200000005'),
  ('a0000000-0000-0000-0000-000000000006', 'supir.dedi', '$2b$10$wcwRpTWnH5JtYucc.r4TzuYQ.Io7Mlf5gzrTiosROg.e2CWskCMHC', 'Dedi Kurniawan', 'supir', '081200000006');

-- ============================================================
-- JENIS SOLAR
-- ============================================================
INSERT INTO jenis_solar (id, nama, kode) VALUES
  ('b0000000-0000-0000-0000-000000000001', 'Solar B50', 'B50'),
  ('b0000000-0000-0000-0000-000000000002', 'Biosolar', 'BIO'),
  ('b0000000-0000-0000-0000-000000000003', 'Solar Industri', 'IND');

-- ============================================================
-- SUPPLIERS
-- ============================================================
INSERT INTO suppliers (id, kode_supplier, nama, jenis, alamat, telepon, npwp, kontak_pic) VALUES
  ('c0000000-0000-0000-0000-000000000001', 'SLR-0001', 'PT Pertamina Patra Niaga', 'perusahaan', 'Jl. Yos Sudarso No. 10, Balikpapan', '054212345', '01.234.567.8-001.000', 'Rachmat'),
  ('c0000000-0000-0000-0000-000000000002', 'SLR-0002', 'CV Anugerah Bahan Bakar', 'perusahaan', 'Jl. Sudirman No. 45, Samarinda', '054167890', NULL, 'Tono');

-- ============================================================
-- JETTY
-- ============================================================
INSERT INTO jetties (id, nama, lokasi) VALUES
  ('d0000000-0000-0000-0000-000000000001', 'Jetty Utama', 'Pelabuhan Semayang, Balikpapan');

-- ============================================================
-- TANGKI
-- ============================================================
INSERT INTO tangki (id, jetty_id, kode, kapasitas, stok_saat_ini, batas_minimum, jenis_solar_id, status) VALUES
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'T-01', 50000, 41000, 10000, 'b0000000-0000-0000-0000-000000000001', 'normal'),
  ('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001', 'T-02', 50000, 17000, 10000, 'b0000000-0000-0000-0000-000000000002', 'waspada'),
  ('e0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000001', 'T-03', 40000, 4800, 8000, 'b0000000-0000-0000-0000-000000000003', 'rendah'),
  ('e0000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-000000000001', 'T-04', 45000, 0, 8000, NULL, 'kosong');

-- ============================================================
-- CUSTOMERS
-- ============================================================
INSERT INTO customers (id, kode_pelanggan, nama, alamat, telepon, npwp, kontak_pic) VALUES
  ('f0000000-0000-0000-0000-000000000001', 'PLG-0001', 'Borneo Prima Energi', 'Jl. MT Haryono No. 88, Balikpapan', '054211111', '01.234.567.8-001.000', 'Hendra'),
  ('f0000000-0000-0000-0000-000000000002', 'PLG-0002', 'Tambang Sejahtera', 'Jl. Jend. Sudirman Km 5, Samarinda', '054122222', NULL, 'Agus'),
  ('f0000000-0000-0000-0000-000000000003', 'PLG-0003', 'Mahakam Jaya', 'Jl. Pattimura No. 12, Tenggarong', '054133333', '02.123.456.7-002.000', 'Rudi'),
  ('f0000000-0000-0000-0000-000000000004', 'PLG-0004', 'Kaltim Mandiri', 'Jl. Ahmad Yani No. 23, Bontang', '054844444', NULL, 'Sugiarto');

-- ============================================================
-- LOKASI CUSTOMER
-- ============================================================
INSERT INTO lokasi_customer (id, customer_id, nama, alamat, latitude, longitude) VALUES
  ('f1000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 'Depo Balikpapan', 'Jl. MT Haryono No. 88', -1.2379274, 116.8528526),
  ('f1000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002', 'Site Tambang Loa Kulu', 'Km 28 Jl. Samarinda-Tenggarong', -0.5305470, 117.0010120),
  ('f1000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000003', 'Gudang Tenggarong', 'Jl. Pattimura No. 12', -0.4350000, 116.9900000),
  ('f1000000-0000-0000-0000-000000000004', 'f0000000-0000-0000-0000-000000000004', 'Depo Bontang', 'Jl. Ahmad Yani No. 23', 0.1213000, 117.4900000);

-- ============================================================
-- KERNET
-- ============================================================
INSERT INTO kernet (id, nama, telepon) VALUES
  ('aa000000-0000-0000-0000-000000000001', 'Joko Santoso', '081300000001'),
  ('aa000000-0000-0000-0000-000000000002', 'Rizal Aditya', '081300000002'),
  ('aa000000-0000-0000-0000-000000000003', 'Bayu Pratama', '081300000003');

-- ============================================================
-- SUPIR
-- ============================================================
INSERT INTO supir (id, user_id, nama, telepon, sim) VALUES
  ('bb000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000005', 'Herman Susanto', '081200000005', 'B2-001'),
  ('bb000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000006', 'Dedi Kurniawan', '081200000006', 'B2-002');

-- ============================================================
-- TRUK
-- ============================================================
INSERT INTO truk (id, kode_truk, nomor_polisi, kapasitas, supir_tetap_id, kernet_tetap_id, status) VALUES
  ('cc000000-0000-0000-0000-000000000001', 'TRK-0001', 'KT 1234 AB', 8000, 'bb000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000001', 'tersedia'),
  ('cc000000-0000-0000-0000-000000000002', 'TRK-0002', 'KT 5678 CD', 10000, 'bb000000-0000-0000-0000-000000000002', 'aa000000-0000-0000-0000-000000000002', 'tersedia'),
  ('cc000000-0000-0000-0000-000000000003', 'TRK-0003', 'KT 9012 EF', 6000, NULL, 'aa000000-0000-0000-0000-000000000003', 'tersedia');

-- ============================================================
-- SETTINGS / KONFIGURASI SISTEM
-- ============================================================
INSERT INTO settings (key, value) VALUES
  ('nama_perusahaan', ''),
  ('alamat_perusahaan', ''),
  ('telepon_perusahaan', ''),
  ('npwp_perusahaan', ''),
  ('panjang_password_min', '6'),
  ('prefix_spj', 'SPJ'),
  ('prefix_req', 'REQ'),
  ('prefix_pn', 'PN'),
  ('notif_stok_min', '1'),
  ('notif_permintaan', '1'),
  ('notif_jadwal', '1')
ON CONFLICT (key) DO NOTHING;

COMMIT;
