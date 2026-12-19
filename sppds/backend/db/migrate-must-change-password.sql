-- Paksa ganti password pada login berikutnya (reset admin / akun baru)
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN DEFAULT FALSE;
