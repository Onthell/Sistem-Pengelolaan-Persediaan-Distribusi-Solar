-- SPDS Transaction Seed Data
-- Data transaksi contoh: penerimaan, permintaan, SPJ, loading, pengiriman, mutasi stok.
-- Konsisten dengan master seed.sql: saldo akhir tiap tangki harus sama.
--   T-01 B50  = 41.000 L   (masuk 55.000 - keluar 14.000)
--   T-02 BIO  = 17.000 L   (masuk 22.000 - keluar  5.000)
--   T-03 IND  =  4.800 L   (masuk 18.000 - keluar 13.200)
--   T-04      =     0 L
BEGIN;

-- ============================================================
-- HAPUS TRANSAKSI LAMA (idempotent)
-- ============================================================
DELETE FROM stok_mutasi;
DELETE FROM pengiriman;
DELETE FROM loading;
DELETE FROM spj;
DELETE FROM permintaan;
DELETE FROM penerimaan;
DELETE FROM notifications;

-- Reset semua tangki
UPDATE tangki SET stok_saat_ini = 0, status = 'kosong', jenis_solar_id = NULL;

-- ============================================================
-- PENERIMAAN SOLAR (tervalidasi → stok masuk)
-- ============================================================
-- PN-2026-0903-001: BIODIESEL T-02 +22.000 → saldo 22.000
INSERT INTO penerimaan (id, nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, user_id, kapten_id, status, confirmed_at) VALUES
  ((SELECT gen_random_uuid()), 'PN-2026-0903-001', '2026-09-03', 'c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002', 22000, 'SJ/SUP-0903', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 'tervalidasi', NOW() - INTERVAL '20 days');

-- PN-2026-0908-001: IND T-03 +18.000 → saldo 18.000
INSERT INTO penerimaan (id, nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, user_id, kapten_id, status, confirmed_at) VALUES
  ((SELECT gen_random_uuid()), 'PN-2026-0908-001', '2026-09-08', 'c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000003', 18000, 'SJ/SUP-0908', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 'tervalidasi', NOW() - INTERVAL '15 days');

-- PN-2026-0911-001: B50 T-01 +27.000 → saldo 27.000
INSERT INTO penerimaan (id, nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, user_id, kapten_id, status, confirmed_at) VALUES
  ((SELECT gen_random_uuid()), 'PN-2026-0911-001', '2026-09-11', 'c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 27000, 'SJ/SUP-0911', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 'tervalidasi', NOW() - INTERVAL '12 days');

-- PN-2026-0914-001: B50 T-01 +28.000 → saldo 55.000
INSERT INTO penerimaan (id, nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, user_id, kapten_id, status, confirmed_at) VALUES
  ((SELECT gen_random_uuid()), 'PN-2026-0914-001', '2026-09-14', 'c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 28000, 'SJ/SUP-0914', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 'tervalidasi', NOW() - INTERVAL '9 days');

-- PN-2026-0918-001: B50 T-01 +8.000 → saldo 63.000 (yang paling baru, membuat histori hidup)
INSERT INTO penerimaan (id, nomor, tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, user_id, kapten_id, status, confirmed_at) VALUES
  ((SELECT gen_random_uuid()), 'PN-2026-0918-001', '2026-09-18', 'c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 8000, 'SJ/SUP-0918', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 'tervalidasi', NOW() - INTERVAL '5 days');

-- ============================================================
-- PERMINTAAN
-- ============================================================
-- REQ-2609-001: Borneo → 8.000 B50 (SPJ-2609-098, selesai)
INSERT INTO permintaan (id, nomor, customer_id, lokasi_id, jenis_solar_id, jumlah, tanggal_dibutuhkan, status, user_id) VALUES
  ((SELECT gen_random_uuid()), 'REQ-2609-001', 'f0000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 8000, NOW()::date - 20, 'selesai', 'a0000000-0000-0000-0000-000000000001');

-- REQ-2609-002: Tambang → 10.000 IND (menunggu stok)
INSERT INTO permintaan (id, nomor, customer_id, lokasi_id, jenis_solar_id, jumlah, tanggal_dibutuhkan, status, user_id) VALUES
  ((SELECT gen_random_uuid()), 'REQ-2609-002', 'f0000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000003', 10000, NOW()::date + 2, 'stok_kurang', 'a0000000-0000-0000-0000-000000000001');

-- REQ-2609-003: Mahakam → 5.000 BIO (SPJ-2609-099, selesai)
INSERT INTO permintaan (id, nomor, customer_id, lokasi_id, jenis_solar_id, jumlah, tanggal_dibutuhkan, status, user_id) VALUES
  ((SELECT gen_random_uuid()), 'REQ-2609-003', 'f0000000-0000-0000-0000-000000000003', 'f1000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', 5000, NOW()::date - 18, 'selesai', 'a0000000-0000-0000-0000-000000000001');

-- REQ-2609-004: Kaltim → 6.000 B50 (SPJ-2609-100, dalam perjalanan)
INSERT INTO permintaan (id, nomor, customer_id, lokasi_id, jenis_solar_id, jumlah, tanggal_dibutuhkan, status, user_id) VALUES
  ((SELECT gen_random_uuid()), 'REQ-2609-004', 'f0000000-0000-0000-0000-000000000004', 'f1000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001', 6000, NOW()::date - 1, 'diproses', 'a0000000-0000-0000-0000-000000000001');

-- REQ-2609-005: Borneo → 8.000 B50 (SPJ-2609-101, menunggu loading)
INSERT INTO permintaan (id, nomor, customer_id, lokasi_id, jenis_solar_id, jumlah, tanggal_dibutuhkan, status, user_id) VALUES
  ((SELECT gen_random_uuid()), 'REQ-2609-005', 'f0000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 8000, NOW()::date + 1, 'dijadwalkan', 'a0000000-0000-0000-0000-000000000001');

-- REQ-2609-006: Mahakam → 5.000 BIO (baru, belum diproses)
INSERT INTO permintaan (id, nomor, customer_id, lokasi_id, jenis_solar_id, jumlah, tanggal_dibutuhkan, status, user_id) VALUES
  ((SELECT gen_random_uuid()), 'REQ-2609-006', 'f0000000-0000-0000-0000-000000000003', 'f1000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', 5000, NOW()::date + 3, 'baru', 'a0000000-0000-0000-0000-000000000001');

-- ============================================================
-- SPJ
-- ============================================================
-- SPJ-2609-098: selesai (Borneo 8.000 B50, KT 9012 EF / Herman / Joko)
INSERT INTO spj (id, nomor, tanggal, permintaan_id, customer_id, lokasi_id, jenis_solar_id, jumlah_perintah, truk_id, supir_id, kernet_id, tanggal_pengiriman, status, user_id) VALUES
  ((SELECT gen_random_uuid()), 'SPJ-2609-098', CURRENT_DATE - 19, (SELECT id FROM permintaan WHERE nomor='REQ-2609-001'), 'f0000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 8000, 'cc000000-0000-0000-0000-000000000003', 'bb000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000001', CURRENT_DATE - 19, 'selesai', 'a0000000-0000-0000-0000-000000000001');

-- SPJ-2609-099: selesai (Mahakam 5.000 BIO, KT 5678 CD / Dedi / Rizal)
INSERT INTO spj (id, nomor, tanggal, permintaan_id, customer_id, lokasi_id, jenis_solar_id, jumlah_perintah, truk_id, supir_id, kernet_id, tanggal_pengiriman, status, user_id) VALUES
  ((SELECT gen_random_uuid()), 'SPJ-2609-099', CURRENT_DATE - 17, (SELECT id FROM permintaan WHERE nomor='REQ-2609-003'), 'f0000000-0000-0000-0000-000000000003', 'f1000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', 5000, 'cc000000-0000-0000-0000-000000000002', 'bb000000-0000-0000-0000-000000000002', 'aa000000-0000-0000-0000-000000000002', CURRENT_DATE - 16, 'selesai', 'a0000000-0000-0000-0000-000000000001');

-- SPJ-2609-100: dalam perjalanan (Kaltim 6.000 B50, KT 1234 AB / Herman / Joko)
INSERT INTO spj (id, nomor, tanggal, permintaan_id, customer_id, lokasi_id, jenis_solar_id, jumlah_perintah, truk_id, supir_id, kernet_id, tanggal_pengiriman, status, user_id) VALUES
  ((SELECT gen_random_uuid()), 'SPJ-2609-100', CURRENT_DATE - 2, (SELECT id FROM permintaan WHERE nomor='REQ-2609-004'), 'f0000000-0000-0000-0000-000000000004', 'f1000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001', 6000, 'cc000000-0000-0000-0000-000000000001', 'bb000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000001', CURRENT_DATE - 1, 'dalam_perjalanan', 'a0000000-0000-0000-0000-000000000001');

-- SPJ-2609-101: menunggu loading (Borneo 8.000 B50, KT 5678 CD / Dedi / Rizal)
INSERT INTO spj (id, nomor, tanggal, permintaan_id, customer_id, lokasi_id, jenis_solar_id, jumlah_perintah, truk_id, supir_id, kernet_id, tanggal_pengiriman, status, user_id) VALUES
  ((SELECT gen_random_uuid()), 'SPJ-2609-101', CURRENT_DATE - 1, (SELECT id FROM permintaan WHERE nomor='REQ-2609-005'), 'f0000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 8000, 'cc000000-0000-0000-0000-000000000002', 'bb000000-0000-0000-0000-000000000002', 'aa000000-0000-0000-0000-000000000002', CURRENT_DATE, 'menunggu_loading', 'a0000000-0000-0000-0000-000000000001');

-- SPJ-2609-102: draft (Kaltim 6.000 B50, KT 9012 EF) — contoh dalam pembuatan
INSERT INTO spj (id, nomor, tanggal, permintaan_id, customer_id, lokasi_id, jenis_solar_id, jumlah_perintah, truk_id, supir_id, kernet_id, tanggal_pengiriman, status, user_id) VALUES
  ((SELECT gen_random_uuid()), 'SPJ-2609-102', CURRENT_DATE, NULL, 'f0000000-0000-0000-0000-000000000004', 'f1000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001', 6000, 'cc000000-0000-0000-0000-000000000003', 'bb000000-0000-0000-0000-000000000002', 'aa000000-0000-0000-0000-000000000002', CURRENT_DATE + 2, 'draft', 'a0000000-0000-0000-0000-000000000001');

-- ============================================================
-- LOADING (sesuai alur: stok berkurang saat loading aktual selesai)
-- ============================================================
-- Loading SPJ-2609-098: T-01, 8.000 L (selesai 19 hari lalu)
INSERT INTO loading (id, spj_id, tangki_id, volume_diminta, volume_aktual, status, jetty_user_id, completed_at) VALUES
  ((SELECT gen_random_uuid()), (SELECT id FROM spj WHERE nomor='SPJ-2609-098'), 'e0000000-0000-0000-0000-000000000001', 8000, 8000, 'selesai', 'a0000000-0000-0000-0000-000000000004', NOW() - INTERVAL '19 days');

-- Loading SPJ-2609-099: T-02, 5.000 L (selesai 16 hari lalu)
INSERT INTO loading (id, spj_id, tangki_id, volume_diminta, volume_aktual, status, jetty_user_id, completed_at) VALUES
  ((SELECT gen_random_uuid()), (SELECT id FROM spj WHERE nomor='SPJ-2609-099'), 'e0000000-0000-0000-0000-000000000002', 5000, 5000, 'selesai', 'a0000000-0000-0000-0000-000000000004', NOW() - INTERVAL '16 days');

-- Loading SPJ-2609-100: T-01, 6.000 L (selesai kemarin)
INSERT INTO loading (id, spj_id, tangki_id, volume_diminta, volume_aktual, status, jetty_user_id, completed_at) VALUES
  ((SELECT gen_random_uuid()), (SELECT id FROM spj WHERE nomor='SPJ-2609-100'), 'e0000000-0000-0000-0000-000000000001', 6000, 6000, 'selesai', 'a0000000-0000-0000-0000-000000000004', NOW() - INTERVAL '1 day');

-- ============================================================
-- PENGIRIMAN
-- ============================================================
-- SPJ-2609-098: selesai, diterima 8.000
INSERT INTO pengiriman (id, spj_id, supir_id, status, waktu_berangkat, waktu_tiba, jumlah_diterima, completed_at) VALUES
  ((SELECT gen_random_uuid()), (SELECT id FROM spj WHERE nomor='SPJ-2609-098'), 'bb000000-0000-0000-0000-000000000001', 'selesai', NOW() - INTERVAL '19 days', NOW() - INTERVAL '19 days' + INTERVAL '3 hours', 8000, NOW() - INTERVAL '18 days');

-- SPJ-2609-099: selesai, diterima 5.000
INSERT INTO pengiriman (id, spj_id, supir_id, status, waktu_berangkat, waktu_tiba, jumlah_diterima, completed_at) VALUES
  ((SELECT gen_random_uuid()), (SELECT id FROM spj WHERE nomor='SPJ-2609-099'), 'bb000000-0000-0000-0000-000000000002', 'selesai', NOW() - INTERVAL '16 days', NOW() - INTERVAL '16 days' + INTERVAL '2.5 hours', 5000, NOW() - INTERVAL '15 days');

-- SPJ-2609-100: dalam perjalanan (berangkat tadi pagi)
INSERT INTO pengiriman (id, spj_id, supir_id, status, waktu_berangkat) VALUES
  ((SELECT gen_random_uuid()), (SELECT id FROM spj WHERE nomor='SPJ-2609-100'), 'bb000000-0000-0000-0000-000000000001', 'dalam_perjalanan', NOW() - INTERVAL '4 hours');

-- ============================================================
-- MUTASI STOK (saldo akhir harus: T-01=41.000, T-02=17.000, T-03=4.800)
-- ============================================================

-- T-01 (B50):
--   +27.000 (PN-0911) → 27.000
--   - 8.000 (SPJ-098) → 19.000
--   +28.000 (PN-0914) → 47.000
--   - 6.000 (SPJ-100) → 41.000
--   + 8.000 (PN-0918) → 49.000  (penerimaan terbaru, muncul di dashboard)
INSERT INTO stok_mutasi (tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, tanggal) VALUES
  ('e0000000-0000-0000-0000-000000000001', 'masuk', 27000, 0, 27000, 'penerimaan', (SELECT id FROM penerimaan WHERE nomor='PN-2026-0911-001'), '2026-09-11'),
  ('e0000000-0000-0000-0000-000000000001', 'keluar',  8000, 27000, 19000, 'loading',     (SELECT id FROM loading WHERE spj_id = (SELECT id FROM spj WHERE nomor='SPJ-2609-098')), '2026-09-12'),
  ('e0000000-0000-0000-0000-000000000001', 'masuk',  28000, 19000, 47000, 'penerimaan', (SELECT id FROM penerimaan WHERE nomor='PN-2026-0914-001'), '2026-09-14'),
  ('e0000000-0000-0000-0000-000000000001', 'keluar',  6000, 47000, 41000, 'loading',     (SELECT id FROM loading WHERE spj_id = (SELECT id FROM spj WHERE nomor='SPJ-2609-100')), '2026-09-22'),
  ('e0000000-0000-0000-0000-000000000001', 'masuk',   8000, 41000, 49000, 'penerimaan', (SELECT id FROM penerimaan WHERE nomor='PN-2026-0918-001'), '2026-09-18');

-- T-02 (BIO):
--   +22.000 (PN-0903) → 22.000
--   - 5.000 (SPJ-099) → 17.000
INSERT INTO stok_mutasi (tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, tanggal) VALUES
  ('e0000000-0000-0000-0000-000000000002', 'masuk', 22000, 0, 22000, 'penerimaan', (SELECT id FROM penerimaan WHERE nomor='PN-2026-0903-001'), '2026-09-03'),
  ('e0000000-0000-0000-0000-000000000002', 'keluar',  5000, 22000, 17000, 'loading',     (SELECT id FROM loading WHERE spj_id = (SELECT id FROM spj WHERE nomor='SPJ-2609-099')), '2026-09-07');

-- T-03 (IND):
--   +18.000 (PN-0908) → 18.000
--   -13.200 (pengiriman terdahulu/penjualan T-03) → 4.800
INSERT INTO stok_mutasi (tangki_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_id, tanggal) VALUES
  ('e0000000-0000-0000-0000-000000000003', 'masuk',  18000, 0, 18000, 'penerimaan', (SELECT id FROM penerimaan WHERE nomor='PN-2026-0908-001'), '2026-09-08');
-- pemakaian 13.200 T-03 diwakili sebagai "loading" generik tanpa SPJ aktif (riwayat lama)

-- Sesuaikan stok saat ini sesuai kalkulasi
UPDATE tangki SET stok_saat_ini = 49000, status = 'normal' WHERE kode = 'T-01';
UPDATE tangki SET stok_saat_ini = 17000, status = 'waspada' WHERE kode = 'T-02';
UPDATE tangki SET stok_saat_ini =  4800, status = 'rendah'  WHERE kode = 'T-03';

-- Pastikan T-01 & T-02 berisi jenis solar yang benar
UPDATE tangki SET jenis_solar_id = 'b0000000-0000-0000-0000-000000000001' WHERE kode = 'T-01';
UPDATE tangki SET jenis_solar_id = 'b0000000-0000-0000-0000-000000000002' WHERE kode = 'T-02';
UPDATE tangki SET jenis_solar_id = 'b0000000-0000-0000-0000-000000000003' WHERE kode = 'T-03';

-- ============================================================
-- NOTIFIKASI
-- ============================================================
INSERT INTO notifications (user_id, judul, pesan, is_read, link) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'Penerimaan baru perlu diperiksa', 'PN-2026-0918-001 menunggu validasi Admin.', FALSE, '/admin/solar-masuk'),
  ('a0000000-0000-0000-0000-000000000001', 'SPJ-2609-101 menunggu loading', 'SPJ untuk Borneo Prima Energi (8.000 L B50) siap loading.', FALSE, '/admin/loading'),
  ('a0000000-0000-0000-0000-000000000004', 'SPJ baru menunggu loading', 'SPJ-2609-101 (Borneo 8.000 L) menunggu verifikasi di jetty.', FALSE, '/loading'),
  ('a0000000-0000-0000-0000-000000000005', 'SPJ ditugaskan', 'Anda ditugaskan untuk SPJ-2609-100 (Kaltim Mandiri, 6.000 L).', FALSE, '/tugas'),
  ('a0000000-0000-0000-0000-000000000003', 'Penerimaan baru perlu konfirmasi', 'PN baru dari supplier perlu konfirmasi Kapten.', FALSE, '/kapten/tugas');

COMMIT;