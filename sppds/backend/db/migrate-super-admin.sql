-- ============================================================
-- MIGRASI: tambah peran super_admin
-- ------------------------------------------------------------
-- Konteks: pemisahan tugas (segregation of duties).
--   super_admin : data master, pengguna, hak akses, pengaturan, backup
--   admin       : transaksi operasional + BACA data master (untuk dropdown)
--   pimpinan    : monitoring, laporan, dan BACA log aktivitas
--
-- Jalankan sekali pada database yang sudah ada:
--   psql -U postgres -h localhost -d spds -f backend/db/migrate-super-admin.sql
--
-- Catatan: ALTER TYPE ... ADD VALUE tidak boleh dipakai dalam transaksi
-- yang sama dengan pemakaian nilai barunya. psql menjalankan tiap perintah
-- di luar transaksi secara default, sehingga berkas ini aman.
-- Database baru cukup memakai schema.sql (enum sudah memuat super_admin).
-- ============================================================

ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'super_admin';
