-- Seed demo transaksi SPPDS (Fitur 1-6)
-- Prasyarat: master data dan user demo sudah ada.
-- Jalankan: psql -U postgres -d spds -f backend/db/seed-demo-transaksi.sql

BEGIN;

-- 0) Link supir.user_id ke akun supir yang cocok
UPDATE supir SET user_id = '69d0e23d-28d8-4db1-bf52-e4b0c8a0f955' WHERE id = 'd4000000-0000-4000-8000-000000000001'; -- Ahmad Fauzi
UPDATE supir SET user_id = '0306341e-3db1-43b1-b8b2-d2e21bc48efa' WHERE id = 'd4000000-0000-4000-8000-000000000003'; -- Cahyo Wibowo
UPDATE supir SET user_id = '2a33ab43-66e6-493a-b66d-c675780b6ddf' WHERE id = 'd4000000-0000-4000-8000-000000000004'; -- Doni Saputra
UPDATE supir SET user_id = 'd00e4dd5-bb43-4fa7-9648-0fe14359112e' WHERE id = 'd4000000-0000-4000-8000-000000000005'; -- Eko Prasetyo

-- 1) Bersihkan transaksi lama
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
  penerimaan
RESTART IDENTITY CASCADE;

UPDATE tangki SET stok_saat_ini = 0, status = 'kosong', updated_at = NOW();

-- ID referensi
-- Users
-- admin      6f663ff4-b326-40b8-b84f-e143a243281d
-- pimpinan   858382a8-f656-4cfa-8f24-3d7b1b62c95c
-- kapten     0a57d122-bd4e-4325-9155-7bc47679bd86
-- jetty      1eceaeca-14a9-4a4c-b8b6-b8499f4c69b9
-- supir fauzi 69d0e23d-28d8-4db1-bf52-e4b0c8a0f955
-- supir cahyo 0306341e-3db1-43b1-b8b2-d2e21bc48efa
-- supir doni  2a33ab43-66e6-493a-b66d-c675780b6ddf
-- supir eko   d00e4dd5-bb43-4fa7-9648-0fe14359112e
-- Tangki
-- T1 HSD JBSM Mahkota Oil          733ef839-2c3a-40a2-b0bc-306a30981f88 cap 1750000 min 50000
-- T2 HSD SPOB Bintang Samudera 002 b75fba80-1ddf-4dcd-98f2-c6cf8c96418f cap 1200000 min 50000
-- Jenis solar HSD de2a5c1b-2437-413f-8f9a-518cb4d51a77
-- Jetty 59c2c94d-cd80-445f-85ef-23614e84ce04

-- 2) Penerimaan (stok masuk) + stok_mutasi
-- PN1: tervalidasi ke T1 +500000
INSERT INTO penerimaan (id, nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, bukti_pembelian, user_id, status, keterangan, confirmed_at, created_at, updated_at, sumber_penerimaan)
VALUES
('10000000-0000-4000-8000-000000000001', 'PN-2026-11-001', '2026-11-10', 'a1000000-0000-4000-8000-000000000001', 'de2a5c1b-2437-413f-8f9a-518cb4d51a77', '733ef839-2c3a-40a2-b0bc-306a30981f88', 500000, 'DO-001', '/uploads/demo-bukti-penerimaan.jpg', '6f663ff4-b326-40b8-b84f-e143a243281d', 'tervalidasi', 'Penerimaan HSD dari Pertamina', '2026-11-10 09:30:00+08', '2026-11-10 08:00:00+08', '2026-11-10 09:30:00+08', 'supplier_resmi');

INSERT INTO stok_mutasi (id, tanggal, tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan, created_at)
VALUES
('20000000-0000-4000-8000-000000000001', '2026-11-10 09:30:00+08', '733ef839-2c3a-40a2-b0bc-306a30981f88', 'masuk', 500000, 0, 500000, 'penerimaan', '10000000-0000-4000-8000-000000000001', 'Penerimaan PN-2026-11-001 tervalidasi', '2026-11-10 09:30:00+08');

-- PN2: Jalur B (sumber tidak resmi) dicatat jetty, menunggu validasi admin
INSERT INTO penerimaan (id, nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, bukti_pembelian, user_id, status, keterangan, created_at, updated_at, sumber_penerimaan, asal_kapal, nama_pemilik_kapal, dicatat_oleh_jetty_id)
VALUES
('10000000-0000-4000-8000-000000000002', 'PN-2026-11-002', '2026-11-20', NULL, 'de2a5c1b-2437-413f-8f9a-518cb4d51a77', '733ef839-2c3a-40a2-b0bc-306a30981f88', 30000, 'SJ-KAPAL-22', '/uploads/demo-bukti-penerimaan.jpg', '1eceaeca-14a9-4a4c-b8b6-b8499f4c69b9', 'menunggu_validasi_admin', 'Penerimaan langsung dari kapal', '2026-11-20 14:00:00+08', '2026-11-20 14:00:00+08', 'sumber_tidak_resmi', 'KM Bahtera Jaya', 'H. Rahmat', '1eceaeca-14a9-4a4c-b8b6-b8499f4c69b9');

-- PN3: tervalidasi ke T2 +120000 (akan dikurangi loading sehingga jadi kritis/rendah)
INSERT INTO penerimaan (id, nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, bukti_pembelian, user_id, status, keterangan, confirmed_at, created_at, updated_at, sumber_penerimaan)
VALUES
('10000000-0000-4000-8000-000000000003', 'PN-2026-11-003', '2026-11-12', 'a1000000-0000-4000-8000-000000000002', 'de2a5c1b-2437-413f-8f9a-518cb4d51a77', 'b75fba80-1ddf-4dcd-98f2-c6cf8c96418f', 120000, 'DO-003', '/uploads/demo-bukti-penerimaan.jpg', '6f663ff4-b326-40b8-b84f-e143a243281d', 'tervalidasi', 'Penerimaan HSD untuk SPOB', '2026-11-12 10:00:00+08', '2026-11-12 08:30:00+08', '2026-11-12 10:00:00+08', 'supplier_resmi');

INSERT INTO stok_mutasi (id, tanggal, tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan, created_at)
VALUES
('20000000-0000-4000-8000-000000000002', '2026-11-12 10:00:00+08', 'b75fba80-1ddf-4dcd-98f2-c6cf8c96418f', 'masuk', 120000, 0, 120000, 'penerimaan', '10000000-0000-4000-8000-000000000003', 'Penerimaan PN-2026-11-003 tervalidasi', '2026-11-12 10:00:00+08');

-- 3) Permintaan
INSERT INTO permintaan (id, nomor, customer_id, lokasi_id, jenis_solar_id, jumlah, tanggal_dibutuhkan, status, keterangan, user_id, created_at, updated_at, alamat)
VALUES
('30000000-0000-4000-8000-000000000001', 'REQ-2026-11-001', 'b2000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000001', 'de2a5c1b-2437-413f-8f9a-518cb4d51a77', 16000, '2026-11-18', 'selesai', 'Permintaan rutin', '6f663ff4-b326-40b8-b84f-e143a243281d', '2026-11-15 08:00:00+08', '2026-11-18 16:00:00+08', 'Jl. Cipto Mangunkusumo No. 10, Samarinda'),
('30000000-0000-4000-8000-000000000002', 'REQ-2026-11-002', 'b2000000-0000-4000-8000-000000000002', 'c3000000-0000-4000-8000-000000000002', 'de2a5c1b-2437-413f-8f9a-518cb4d51a77', 20000, '2026-11-22', 'diproses', 'Kebutuhan armada', '6f663ff4-b326-40b8-b84f-e143a243281d', '2026-11-19 09:00:00+08', '2026-11-20 10:00:00+08', 'Jl. Pangeran Antasari No. 25, Samarinda'),
('30000000-0000-4000-8000-000000000003', 'REQ-2026-11-003', 'b2000000-0000-4000-8000-000000000003', 'c3000000-0000-4000-8000-000000000003', 'de2a5c1b-2437-413f-8f9a-518cb4d51a77', 5000, '2026-11-25', 'baru', 'Permintaan site tambang', '6f663ff4-b326-40b8-b84f-e143a243281d', '2026-11-23 10:00:00+08', '2026-11-23 10:00:00+08', 'Jl. Tambang Raya No. 5, Kutai Kartanegara');

-- 4) SPJ
-- SPJ1 selesai (REQ1), 2 truk
INSERT INTO spj (id, nomor, tanggal, permintaan_id, customer_id, lokasi_id, jenis_solar_id, jumlah_perintah, truk_id, supir_id, kernet_id, tanggal_pengiriman, status, keterangan, user_id, created_at, updated_at)
VALUES
('40000000-0000-4000-8000-000000000001', 'SPJ-2026-11-001', '2026-11-16', '30000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000001', 'de2a5c1b-2437-413f-8f9a-518cb4d51a77', 16000, 'f6000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-000000000001', 'e5000000-0000-4000-8000-000000000002', '2026-11-18', 'selesai', 'SPJ multi-truk demo', '6f663ff4-b326-40b8-b84f-e143a243281d', '2026-11-16 09:00:00+08', '2026-11-18 16:00:00+08');

INSERT INTO spj_truk (id, spj_id, truk_id, supir_id, kernet_id, created_at)
VALUES
('41000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-000000000001', 'e5000000-0000-4000-8000-000000000002', '2026-11-16 09:00:00+08'),
('41000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000003', 'd4000000-0000-4000-8000-000000000003', NULL, '2026-11-16 09:00:00+08');

-- SPJ2 dalam perjalanan (REQ2)
INSERT INTO spj (id, nomor, tanggal, permintaan_id, customer_id, lokasi_id, jenis_solar_id, jumlah_perintah, truk_id, supir_id, kernet_id, tanggal_pengiriman, status, keterangan, user_id, created_at, updated_at)
VALUES
('40000000-0000-4000-8000-000000000002', 'SPJ-2026-11-002', '2026-11-20', '30000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000002', 'c3000000-0000-4000-8000-000000000002', 'de2a5c1b-2437-413f-8f9a-518cb4d51a77', 8000, 'f6000000-0000-4000-8000-000000000002', 'd4000000-0000-4000-8000-000000000002', 'e5000000-0000-4000-8000-000000000001', '2026-11-21', 'dalam_perjalanan', 'Pengiriman sedang berjalan', '6f663ff4-b326-40b8-b84f-e143a243281d', '2026-11-20 10:00:00+08', '2026-11-21 08:30:00+08');

INSERT INTO spj_truk (id, spj_id, truk_id, supir_id, kernet_id, created_at)
VALUES
('41000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002', 'f6000000-0000-4000-8000-000000000002', 'd4000000-0000-4000-8000-000000000002', 'e5000000-0000-4000-8000-000000000001', '2026-11-20 10:00:00+08');

-- SPJ3 menunggu loading (REQ3) - untuk KPI/aksi
INSERT INTO spj (id, nomor, tanggal, permintaan_id, customer_id, lokasi_id, jenis_solar_id, jumlah_perintah, truk_id, supir_id, kernet_id, tanggal_pengiriman, status, keterangan, user_id, created_at, updated_at)
VALUES
('40000000-0000-4000-8000-000000000003', 'SPJ-2026-11-003', '2026-11-23', '30000000-0000-4000-8000-000000000003', 'b2000000-0000-4000-8000-000000000003', 'c3000000-0000-4000-8000-000000000003', 'de2a5c1b-2437-413f-8f9a-518cb4d51a77', 5000, 'f6000000-0000-4000-8000-000000000004', 'd4000000-0000-4000-8000-000000000004', NULL, '2026-11-24', 'menunggu_loading', 'Menunggu antrian loading', '6f663ff4-b326-40b8-b84f-e143a243281d', '2026-11-23 11:00:00+08', '2026-11-23 11:00:00+08');

INSERT INTO spj_truk (id, spj_id, truk_id, supir_id, kernet_id, created_at)
VALUES
('41000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000003', 'f6000000-0000-4000-8000-000000000004', 'd4000000-0000-4000-8000-000000000004', NULL, '2026-11-23 11:00:00+08');

-- 5) Loading
-- Loading SPJ1 truk1 selesai, selisih wajar (0)
INSERT INTO loading (id, spj_id, tangki_id, volume_diminta, volume_aktual, status, jetty_user_id, started_at, completed_at, keterangan, created_at, truk_id, supir_id, bukti_url, selisih_volume, selisih_status)
VALUES
('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '733ef839-2c3a-40a2-b0bc-306a30981f88', 8000, 8000, 'selesai', '1eceaeca-14a9-4a4c-b8b6-b8499f4c69b9', '2026-11-18 08:00:00+08', '2026-11-18 08:30:00+08', 'Loading normal', '2026-11-18 07:50:00+08', 'f6000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-000000000001', '/uploads/demo-bukti-loading.jpg', 0, 'wajar');

-- Loading SPJ1 truk2 selesai, selisih perlu penjelasan (+120L)
INSERT INTO loading (id, spj_id, tangki_id, volume_diminta, volume_aktual, status, jetty_user_id, started_at, completed_at, keterangan, created_at, truk_id, supir_id, bukti_url, selisih_volume, selisih_alasan, selisih_bukti_url, selisih_status)
VALUES
('50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', '733ef839-2c3a-40a2-b0bc-306a30981f88', 8000, 8120, 'selesai', '1eceaeca-14a9-4a4c-b8b6-b8499f4c69b9', '2026-11-18 08:40:00+08', '2026-11-18 09:10:00+08', 'Ada selisih pengisian', '2026-11-18 08:35:00+08', 'f6000000-0000-4000-8000-000000000003', 'd4000000-0000-4000-8000-000000000003', '/uploads/demo-bukti-loading.jpg', 120, 'Perbedaan pembacaan flowmeter saat nozzle stop', '/uploads/demo-bukti-selisih.jpg', 'perlu_penjelasan');

-- Loading SPJ2 selesai
INSERT INTO loading (id, spj_id, tangki_id, volume_diminta, volume_aktual, status, jetty_user_id, started_at, completed_at, keterangan, created_at, truk_id, supir_id, bukti_url, selisih_volume, selisih_status)
VALUES
('50000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002', '733ef839-2c3a-40a2-b0bc-306a30981f88', 8000, 8000, 'selesai', '1eceaeca-14a9-4a4c-b8b6-b8499f4c69b9', '2026-11-21 07:30:00+08', '2026-11-21 08:00:00+08', 'Loading selesai', '2026-11-21 07:20:00+08', 'f6000000-0000-4000-8000-000000000002', 'd4000000-0000-4000-8000-000000000002', '/uploads/demo-bukti-loading.jpg', 0, 'wajar');

-- Loading SPJ3 menunggu
INSERT INTO loading (id, spj_id, tangki_id, volume_diminta, status, keterangan, created_at, truk_id, supir_id)
VALUES
('50000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000003', 'b75fba80-1ddf-4dcd-98f2-c6cf8c96418f', 5000, 'menunggu', 'Menunggu antrian jetty', '2026-11-24 07:00:00+08', 'f6000000-0000-4000-8000-000000000004', 'd4000000-0000-4000-8000-000000000004');

-- 6) Pengiriman
-- Pengiriman SPJ1 selesai
INSERT INTO pengiriman (id, spj_id, supir_id, status, waktu_berangkat, waktu_tiba, jumlah_diterima, bukti_surat_jalan, bukti_tanda_terima, keterangan, completed_at, created_at, updated_at, volume_acuan, selisih_volume, selisih_status)
VALUES
('60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-000000000001', 'selesai', '2026-11-18 09:30:00+08', '2026-11-18 13:30:00+08', 16000, '/uploads/demo-surat-jalan.jpg', '/uploads/demo-tanda-terima.jpg', 'Pengiriman selesai', '2026-11-18 16:00:00+08', '2026-11-18 09:00:00+08', '2026-11-18 16:00:00+08', 16120, -120, 'perlu_penjelasan');

-- Pengiriman SPJ2 dalam perjalanan (berangkat lama untuk alert/KPI)
INSERT INTO pengiriman (id, spj_id, supir_id, status, waktu_berangkat, keterangan, created_at, updated_at, volume_acuan)
VALUES
('60000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002', 'd4000000-0000-4000-8000-000000000002', 'dalam_perjalanan', '2026-11-21 08:30:00+08', 'Dalam perjalanan ke lokasi', '2026-11-21 08:00:00+08', '2026-11-21 08:30:00+08', 8000);

-- 7) Stok mutasi keluar dari loading selesai
-- SPJ1 truk1: -8000 dari T1 (saldo 500000 -> 492000)
INSERT INTO stok_mutasi (id, tanggal, tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan, created_at)
VALUES
('20000000-0000-4000-8000-000000000003', '2026-11-18 08:30:00+08', '733ef839-2c3a-40a2-b0bc-306a30981f88', 'keluar', 8000, 500000, 492000, 'loading', '50000000-0000-4000-8000-000000000001', 'Loading SPJ-2026-11-001 TRK-001', '2026-11-18 08:30:00+08'),
-- SPJ1 truk2: -8120 dari T1 (492000 -> 483880)
('20000000-0000-4000-8000-000000000004', '2026-11-18 09:10:00+08', '733ef839-2c3a-40a2-b0bc-306a30981f88', 'keluar', 8120, 492000, 483880, 'loading', '50000000-0000-4000-8000-000000000002', 'Loading SPJ-2026-11-001 TRK-003 (selisih +120)', '2026-11-18 09:10:00+08'),
-- SPJ2: -8000 dari T1 (483880 -> 475880)
('20000000-0000-4000-8000-000000000005', '2026-11-21 08:00:00+08', '733ef839-2c3a-40a2-b0bc-306a30981f88', 'keluar', 8000, 483880, 475880, 'loading', '50000000-0000-4000-8000-000000000003', 'Loading SPJ-2026-11-002 TRK-002', '2026-11-21 08:00:00+08');

-- Buat T2 kritis/rendah untuk reorder: kurangi stok besar dengan mutasi penyesuaian demo
INSERT INTO stok_mutasi (id, tanggal, tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, keterangan, created_at)
VALUES
('20000000-0000-4000-8000-000000000006', '2026-11-22 10:00:00+08', 'b75fba80-1ddf-4dcd-98f2-c6cf8c96418f', 'keluar', 90000, 120000, 30000, 'penyesuaian', 'b75fba80-1ddf-4dcd-98f2-c6cf8c96418f', 'Penyesuaian demo - stok rendah untuk reorder alert', '2026-11-22 10:00:00+08');

-- 8) Update stok tangki akhir
UPDATE tangki SET stok_saat_ini = 475880, status = 'normal', updated_at = NOW() WHERE id = '733ef839-2c3a-40a2-b0bc-306a30981f88';
UPDATE tangki SET stok_saat_ini = 30000, status = 'rendah', updated_at = NOW() WHERE id = 'b75fba80-1ddf-4dcd-98f2-c6cf8c96418f';

-- 9) Audit log (Fitur 2)
INSERT INTO audit_log (id, waktu, tipe, aksi, target, detail, user_id, user_nama, ip, sukses, status_from, status_to, ref_type, ref_id, actor_role, meta)
VALUES
(900000001, '2026-11-10 09:30:00+08', 'transaksi', 'validasi', 'Penerimaan PN-2026-11-001', '{"msg":"Validasi penerimaan supplier resmi"}'::jsonb, '6f663ff4-b326-40b8-b84f-e143a243281d', 'Admin SPPDS', '127.0.0.1', true, 'dikonfirmasi', 'tervalidasi', 'penerimaan', '10000000-0000-4000-8000-000000000001', 'admin', '{"jumlah":500000}'::jsonb),
(900000002, '2026-11-16 09:00:00+08', 'transaksi', 'buat', 'SPJ SPJ-2026-11-001', '{"msg":"SPJ multi-truk dibuat"}'::jsonb, '6f663ff4-b326-40b8-b84f-e143a243281d', 'Admin SPPDS', '127.0.0.1', true, NULL, 'draft', 'spj', '40000000-0000-4000-8000-000000000001', 'admin', '{"truk_count":2}'::jsonb),
(900000003, '2026-11-18 09:10:00+08', 'transaksi', 'selesai_loading', 'Loading SPJ-2026-11-001 TRK-003', '{"msg":"Loading selesai dengan selisih perlu penjelasan"}'::jsonb, '1eceaeca-14a9-4a4c-b8b6-b8499f4c69b9', 'Sujiwo', '127.0.0.1', true, 'proses', 'selesai', 'loading', '50000000-0000-4000-8000-000000000002', 'jetty', '{"selisih":120,"status":"perlu_penjelasan"}'::jsonb),
(900000004, '2026-11-21 08:30:00+08', 'transaksi', 'berangkat', 'Pengiriman SPJ-2026-11-002', '{"msg":"Supir konfirmasi berangkat"}'::jsonb, '2a33ab43-66e6-493a-b66d-c675780b6ddf', 'Doni Saputra', '127.0.0.1', true, 'belum_berangkat', 'dalam_perjalanan', 'pengiriman', '60000000-0000-4000-8000-000000000002', 'supir', '{"spj":"SPJ-2026-11-002"}'::jsonb),
(900000005, '2026-11-20 14:00:00+08', 'transaksi', 'buat', 'Penerimaan PN-2026-11-002', '{"msg":"Penerimaan Jalur B dicatat jetty, menunggu validasi admin"}'::jsonb, '1eceaeca-14a9-4a4c-b8b6-b8499f4c69b9', 'Sujiwo', '127.0.0.1', true, NULL, 'menunggu_validasi_admin', 'penerimaan', '10000000-0000-4000-8000-000000000002', 'jetty', '{"sumber":"sumber_tidak_resmi","asal_kapal":"KM Bahtera Jaya"}'::jsonb);

SELECT setval(pg_get_serial_sequence('audit_log','id'), (SELECT MAX(id) FROM audit_log));

-- 10) Notifikasi (Fitur 1) - sample
INSERT INTO notifications (user_id, judul, pesan, type, severity, ref_type, ref_id, dedupe_key, meta, is_read, created_at) VALUES
('6f663ff4-b326-40b8-b84f-e143a243281d', 'Stok tangki kritis', 'Tangki SPOB Bintang Samudera 002 berada di bawah batas minimum (30.000 L / 50.000 L).', 'stok_kritis', 'warning', 'tangki', 'b75fba80-1ddf-4dcd-98f2-c6cf8c96418f', 'demo:stok:b75fba80', '{"stok":30000,"batas":50000}', false, '2026-11-22 10:05:00+08'),
('858382a8-f656-4cfa-8f24-3d7b1b62c95c', 'Stok tangki kritis', 'Tangki SPOB Bintang Samudera 002 berada di bawah batas minimum (30.000 L / 50.000 L).', 'stok_kritis', 'warning', 'tangki', 'b75fba80-1ddf-4dcd-98f2-c6cf8c96418f', 'demo:stok:b75fba80:pimpinan', '{"stok":30000,"batas":50000}', false, '2026-11-22 10:05:00+08'),
('6f663ff4-b326-40b8-b84f-e143a243281d', 'Penerimaan Jalur B menunggu validasi', 'PN-2026-11-002 dari KM Bahtera Jaya perlu validasi admin.', 'penerimaan', 'info', 'penerimaan', '10000000-0000-4000-8000-000000000002', 'demo:pn:0002', '{"nomor":"PN-2026-11-002"}', false, '2026-11-20 14:05:00+08'),
('858382a8-f656-4cfa-8f24-3d7b1b62c95c', 'Selisih loading perlu penjelasan', 'Loading SPJ-2026-11-001 TRK-003 memiliki selisih +120 L.', 'selisih', 'warning', 'loading', '50000000-0000-4000-8000-000000000002', 'demo:loading:0002', '{"selisih":120}', false, '2026-11-18 09:15:00+08');

COMMIT;
