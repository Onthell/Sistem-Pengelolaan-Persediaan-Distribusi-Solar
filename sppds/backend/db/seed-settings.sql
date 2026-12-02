-- Migrasi idempotent: tabel settings + default (jalankan sekali di DB berjalan:
--   psql -U postgres -h localhost -d spds -f backend/db/seed-settings.sql
-- Sudah termuat di schema.sql & seed.sql untuk DB fresh.)

CREATE TABLE IF NOT EXISTS settings (
  key         VARCHAR(100) PRIMARY KEY,
  value       TEXT NOT NULL DEFAULT '',
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO settings (key, value) VALUES
  ('nama_perusahaan', ''),
  ('alamat_perusahaan', ''),
  ('telepon_perusahaan', ''),
  ('npwp_perusahaan', ''),
  ('panjang_password_min', '6'),
  ('prefix_spj', 'SPJ'),
  ('prefix_req', 'REQ'),
  ('prefix_pn', 'PN')
ON CONFLICT (key) DO NOTHING;