-- ============================================================
-- MIGRASI: self-request akun + email notifikasi
-- ------------------------------------------------------------
-- Jalankan sekali pada database yang sudah ada:
--   psql -U postgres -h localhost -d spds -f backend/db/migrate-account-requests.sql
--
-- Database baru cukup memakai schema.sql.
-- ============================================================

-- Kolom email pada users (untuk menyimpan email pemohon yang disetujui)
ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(100);

-- Tabel permintaan akun
CREATE TABLE IF NOT EXISTS account_requests (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nama               VARCHAR(100) NOT NULL,
  username_requested VARCHAR(50) NOT NULL,
  password_hash      VARCHAR(255) NOT NULL,
  role_requested     user_role NOT NULL,
  telepon            VARCHAR(20),
  email              VARCHAR(100) NOT NULL,
  catatan            TEXT,
  status             VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  catatan_admin      TEXT,
  reviewed_by        UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at        TIMESTAMPTZ,
  approved_user_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ DEFAULT NOW(),
  updated_at         TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_account_requests_status ON account_requests(status);
CREATE INDEX IF NOT EXISTS idx_account_requests_username ON account_requests(username_requested);
CREATE UNIQUE INDEX IF NOT EXISTS idx_account_requests_pending_username ON account_requests(username_requested) WHERE status = 'pending';
CREATE UNIQUE INDEX IF NOT EXISTS idx_account_requests_pending_email ON account_requests(email) WHERE status = 'pending';
-- Kebijakan "1 email = 1 akun" ditegakkan di level aplikasi.
-- Indeks unik users.email bisa ditambahkan manual setelah data duplikat (jika ada) dibersihkan:
-- CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique ON users(email) WHERE email IS NOT NULL;
