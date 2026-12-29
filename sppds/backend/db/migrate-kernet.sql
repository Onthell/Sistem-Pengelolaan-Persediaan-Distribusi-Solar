-- Migrasi: Role Kernet + penugasan kernet per truk SPJ (tanpa approval)
-- Jalankan dengan psql (tanpa -1 / transaksi) karena ALTER TYPE ADD VALUE.

ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'kernet';

ALTER TABLE kernet ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_kernet_user_id ON kernet(user_id) WHERE user_id IS NOT NULL;

ALTER TABLE spj_truk ADD COLUMN IF NOT EXISTS kernet_usulan_id UUID REFERENCES kernet(id);
ALTER TABLE spj_truk ADD COLUMN IF NOT EXISTS kernet_dipilih_oleh UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE spj_truk ADD COLUMN IF NOT EXISTS kernet_dipilih_at TIMESTAMPTZ;
ALTER TABLE spj_truk ADD COLUMN IF NOT EXISTS kernet_bukti_keberangkatan_url VARCHAR(500);
ALTER TABLE spj_truk ADD COLUMN IF NOT EXISTS kernet_bukti_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_spj_truk_kernet ON spj_truk(kernet_id);
CREATE INDEX IF NOT EXISTS idx_spj_truk_kernet_usulan ON spj_truk(kernet_usulan_id);

-- Hak akses default untuk role kernet (bisa diubah super admin lewat menu Hak Akses)
INSERT INTO role_permissions (role, menu_key, can_view, can_add, can_edit, can_delete, can_print, updated_at)
VALUES
  ('kernet', 'dashboard', true, true, true, true, true, NOW()),
  ('kernet', 'tugas',     true, true, true, true, true, NOW()),
  ('kernet', 'riwayat',   true, true, true, true, true, NOW()),
  ('kernet', 'profil',    true, true, true, true, true, NOW())
ON CONFLICT (role, menu_key) DO NOTHING;
