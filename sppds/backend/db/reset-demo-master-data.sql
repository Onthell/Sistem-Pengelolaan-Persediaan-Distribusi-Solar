-- Reset demo: suppliers, customers, lokasi_customer, truk, supir, kernet
-- Tidak menyentuh users, settings, role_permissions, jetties, tangki, jenis_solar, transaksi.
-- Jalankan: psql -U postgres -d spds -f backend/db/reset-demo-master-data.sql

BEGIN;

TRUNCATE TABLE
  lokasi_customer,
  truk,
  customers,
  suppliers,
  supir,
  kernet
RESTART IDENTITY CASCADE;

-- Suppliers (5)
INSERT INTO suppliers (id, kode_supplier, nama, jenis, alamat, telepon, email, npwp, kontak_pic, is_active) VALUES
('a1000000-0000-4000-8000-000000000001', 'SLR-0001', 'PT Pertamina Patra Niaga', 'perusahaan', 'Jl. Yos Sudarso No. 1, Balikpapan', '0542-111001', 'sales@pertamina-demo.test', '01.001.001.1-001.000', 'Andi Pratama', true),
('a1000000-0000-4000-8000-000000000002', 'SLR-0002', 'PT Bahtera Energi Nusantara', 'perusahaan', 'Jl. MT Haryono No. 22, Samarinda', '0541-222002', 'info@bahtera-demo.test', '02.002.002.2-002.000', 'Budi Santoso', true),
('a1000000-0000-4000-8000-000000000003', 'SLR-0003', 'PT Sumber Solar Mandiri', 'perusahaan', 'Jl. Ahmad Yani No. 15, Bontang', '0548-333003', 'cs@sumbersolar-demo.test', '03.003.003.3-003.000', 'Citra Lestari', true),
('a1000000-0000-4000-8000-000000000004', 'SLR-0004', 'PT Kalimantan Fuel Sejahtera', 'perusahaan', 'Jl. Soekarno Hatta No. 88, Samarinda', '0541-444004', 'admin@kfs-demo.test', '04.004.004.4-004.000', 'Dedi Kurniawan', true),
('a1000000-0000-4000-8000-000000000005', 'SLR-0005', 'CV Mitra Bahan Bakar', 'perusahaan', 'Jl. Juanda No. 7, Tenggarong', '0541-555005', 'mitra@mbb-demo.test', '05.005.005.5-005.000', 'Eka Putri', true);

-- Customers (10)
INSERT INTO customers (id, kode_pelanggan, nama, jenis_perusahaan, alamat, telepon, email, npwp, nib, kontak_pic, jabatan_pic, keterangan, is_active) VALUES
('b2000000-0000-4000-8000-000000000001', 'PLG-0001', 'PT Kaltim Energi Utama', 'perusahaan', 'Jl. Cipto Mangunkusumo No. 10, Samarinda', '0541-700001', 'ops@keu-demo.test', '11.111.111.1-111.000', '123000111001', 'Rudi Hartono', 'Manager Operasional', 'Pelanggan industri', true),
('b2000000-0000-4000-8000-000000000002', 'PLG-0002', 'PT Mahakam Logistik', 'perusahaan', 'Jl. Pangeran Antasari No. 25, Samarinda', '0541-700002', 'logistik@mahakam-demo.test', '22.222.222.2-222.000', '123000222002', 'Sari Dewi', 'Supervisor', 'Kebutuhan armada rutin', true),
('b2000000-0000-4000-8000-000000000003', 'PLG-0003', 'PT Batu Bara Sejahtera', 'perusahaan', 'Jl. Tambang Raya No. 5, Kutai Kartanegara', '0541-700003', 'proc@bbs-demo.test', '33.333.333.3-333.000', '123000333003', 'Tono Wijaya', 'Procurement', 'Site tambang', true),
('b2000000-0000-4000-8000-000000000004', 'PLG-0004', 'PT Borneo Mining Service', 'perusahaan', 'Jl. Industri No. 12, Berau', '0554-700004', 'admin@bms-demo.test', '44.444.444.4-444.000', '123000444004', 'Wati Ningsih', 'Admin', 'Pengiriman terjadwal', true),
('b2000000-0000-4000-8000-000000000005', 'PLG-0005', 'PT Delta Transport', 'perusahaan', 'Jl. Mulawarman No. 30, Balikpapan', '0542-700005', 'fleet@delta-demo.test', '55.555.555.5-555.000', '123000555005', 'Yusuf Malik', 'Fleet Manager', 'Armada transport', true),
('b2000000-0000-4000-8000-000000000006', 'PLG-0006', 'PT Samudra Karya', 'perusahaan', 'Jl. Pelabuhan No. 3, Samarinda', '0541-700006', 'ops@samudra-demo.test', '66.666.666.6-666.000', '123000666006', 'Nina Rahma', 'Koordinator', 'Kebutuhan kapal/jetty', true),
('b2000000-0000-4000-8000-000000000007', 'PLG-0007', 'PT Graha Konstruksi', 'perusahaan', 'Jl. DI Panjaitan No. 18, Samarinda', '0541-700007', 'project@graha-demo.test', '77.777.777.7-777.000', '123000777007', 'Agus Salim', 'Project Manager', 'Proyek konstruksi', true),
('b2000000-0000-4000-8000-000000000008', 'PLG-0008', 'PT Berau Agro Lestari', 'perusahaan', 'Jl. Perkebunan No. 9, Berau', '0554-700008', 'ops@bal-demo.test', '88.888.888.8-888.000', '123000888008', 'Maya Sari', 'Manager', 'Perkebunan', true),
('b2000000-0000-4000-8000-000000000009', 'PLG-0009', 'PT Sendawar Niaga', 'perusahaan', 'Jl. Sendawar Raya No. 2, Kutai Barat', '0545-700009', 'kontak@sendawar-demo.test', '99.999.999.9-999.000', '123000999009', 'Hendra Gunawan', 'Pemilik', 'Distribusi lokal', true),
('b2000000-0000-4000-8000-000000000010', 'PLG-0010', 'PT Mitra Pelayaran Timur', 'perusahaan', 'Jl. RE Martadinata No. 44, Balikpapan', '0542-700010', 'marine@mpt-demo.test', '10.101.101.1-101.000', '123001010010', 'Lina Marlina', 'Operasional', 'Pelayaran', true);

-- Lokasi customer (10, 1 per pelanggan)
INSERT INTO lokasi_customer (id, customer_id, nama, alamat, latitude, longitude, keterangan, is_active) VALUES
('c3000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'Gudang KEU', 'Jl. Cipto Mangunkusumo No. 10, Samarinda', -0.494800, 117.143600, 'Gudang utama', true),
('c3000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000002', 'Depot Mahakam', 'Jl. Pangeran Antasari No. 25, Samarinda', -0.502100, 117.153700, 'Depot armada', true),
('c3000000-0000-4000-8000-000000000003', 'b2000000-0000-4000-8000-000000000003', 'Site Tambang BBS', 'Jl. Tambang Raya No. 5, Kutai Kartanegara', -0.430000, 117.000000, 'Site tambang', true),
('c3000000-0000-4000-8000-000000000004', 'b2000000-0000-4000-8000-000000000004', 'Site Berau BMS', 'Jl. Industri No. 12, Berau', 2.150000, 117.500000, 'Site operasional', true),
('c3000000-0000-4000-8000-000000000005', 'b2000000-0000-4000-8000-000000000005', 'Pool Delta', 'Jl. Mulawarman No. 30, Balikpapan', -1.237900, 116.852900, 'Pool truk', true),
('c3000000-0000-4000-8000-000000000006', 'b2000000-0000-4000-8000-000000000006', 'Jetty Samudra', 'Jl. Pelabuhan No. 3, Samarinda', -0.501500, 117.120000, 'Area jetty', true),
('c3000000-0000-4000-8000-000000000007', 'b2000000-0000-4000-8000-000000000007', 'Proyek Graha', 'Jl. DI Panjaitan No. 18, Samarinda', -0.476000, 117.155000, 'Lokasi proyek', true),
('c3000000-0000-4000-8000-000000000008', 'b2000000-0000-4000-8000-000000000008', 'Kebun Berau Agro', 'Jl. Perkebunan No. 9, Berau', 2.050000, 117.450000, 'Area kebun', true),
('c3000000-0000-4000-8000-000000000009', 'b2000000-0000-4000-8000-000000000009', 'Gudang Sendawar', 'Jl. Sendawar Raya No. 2, Kutai Barat', -0.240000, 115.690000, 'Gudang distribusi', true),
('c3000000-0000-4000-8000-000000000010', 'b2000000-0000-4000-8000-000000000010', 'Dermaga MPT', 'Jl. RE Martadinata No. 44, Balikpapan', -1.265000, 116.805000, 'Dermaga', true);

-- Supir (7)
INSERT INTO supir (id, nama, telepon, nik, sim, is_active) VALUES
('d4000000-0000-4000-8000-000000000001', 'Ahmad Fauzi', '081210000001', '6472010101010001', 'B2-001', true),
('d4000000-0000-4000-8000-000000000002', 'Bambang Suryo', '081210000002', '6472010101010002', 'B2-002', true),
('d4000000-0000-4000-8000-000000000003', 'Cahyo Wibowo', '081210000003', '6472010101010003', 'B2-003', true),
('d4000000-0000-4000-8000-000000000004', 'Doni Saputra', '081210000004', '6472010101010004', 'B2-004', true),
('d4000000-0000-4000-8000-000000000005', 'Eko Prasetyo', '081210000005', '6472010101010005', 'B2-005', true),
('d4000000-0000-4000-8000-000000000006', 'Fajar Ramadhan', '081210000006', '6472010101010006', 'B2-006', true),
('d4000000-0000-4000-8000-000000000007', 'Gilang Permana', '081210000007', '6472010101010007', 'B2-007', true);

-- Kernet (4)
INSERT INTO kernet (id, nama, telepon, nik, is_active) VALUES
('e5000000-0000-4000-8000-000000000001', 'Hadi Santoso', '081220000001', '6472020202020001', true),
('e5000000-0000-4000-8000-000000000002', 'Irwan Maulana', '081220000002', '6472020202020002', true),
('e5000000-0000-4000-8000-000000000003', 'Joko Susilo', '081220000003', '6472020202020003', true),
('e5000000-0000-4000-8000-000000000004', 'Kurniawan', '081220000004', '6472020202020004', true);

-- Truk (7)
INSERT INTO truk (id, kode_truk, nomor_polisi, kapasitas, supir_tetap_id, kernet_tetap_id, status, keterangan, is_active) VALUES
('f6000000-0000-4000-8000-000000000001', 'TRK-001', 'KT 8001 AA', 8000, 'd4000000-0000-4000-8000-000000000001', 'e5000000-0000-4000-8000-000000000001', 'tersedia', 'Truk tangki 8KL', true),
('f6000000-0000-4000-8000-000000000002', 'TRK-002', 'KT 8002 AB', 8000, 'd4000000-0000-4000-8000-000000000002', 'e5000000-0000-4000-8000-000000000002', 'tersedia', 'Truk tangki 8KL', true),
('f6000000-0000-4000-8000-000000000003', 'TRK-003', 'KT 8003 AC', 5000, 'd4000000-0000-4000-8000-000000000003', 'e5000000-0000-4000-8000-000000000003', 'tersedia', 'Truk tangki 5KL', true),
('f6000000-0000-4000-8000-000000000004', 'TRK-004', 'KT 8004 AD', 5000, 'd4000000-0000-4000-8000-000000000004', 'e5000000-0000-4000-8000-000000000004', 'tersedia', 'Truk tangki 5KL', true),
('f6000000-0000-4000-8000-000000000005', 'TRK-005', 'KT 8005 AE', 10000, 'd4000000-0000-4000-8000-000000000005', NULL, 'tersedia', 'Truk tangki 10KL', true),
('f6000000-0000-4000-8000-000000000006', 'TRK-006', 'KT 8006 AF', 10000, 'd4000000-0000-4000-8000-000000000006', NULL, 'tersedia', 'Truk tangki 10KL', true),
('f6000000-0000-4000-8000-000000000007', 'TRK-007', 'KT 8007 AG', 8000, 'd4000000-0000-4000-8000-000000000007', NULL, 'tersedia', 'Truk tangki 8KL', true);

COMMIT;
