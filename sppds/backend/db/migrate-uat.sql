-- SPDS Migration: UAT gaps
-- - Audit Trail / Log Aktivitas
-- - Hak akses detail per menu (role permissions)
-- - Pengaturan notifikasi (on/off per jenis)
-- Idempotent: aman dijalankan berulang.

BEGIN;

-- ============================================================
-- AUDIT LOG (Log Aktivitas) — read-only, tidak boleh diubah/dihapus
-- ============================================================
CREATE TABLE IF NOT EXISTS audit_log (
  id         BIGSERIAL PRIMARY KEY,
  waktu      TIMESTAMPTZ DEFAULT NOW(),
  tipe       VARCHAR(30) NOT NULL,   -- login | master | transaksi | laporan
  aksi       VARCHAR(30) NOT NULL,   -- login | tambah | ubah | hapus | status | cetak
  target     VARCHAR(200),
  detail     JSONB,
  user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  user_nama  VARCHAR(100),
  ip         VARCHAR(60),
  sukses     BOOLEAN DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_audit_tipe ON audit_log(tipe);
CREATE INDEX IF NOT EXISTS idx_audit_waktu ON audit_log(waktu);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log(user_id);

-- ============================================================
-- ROLE PERMISSIONS (Hak Akses detail per menu)
-- ============================================================
CREATE TABLE IF NOT EXISTS role_permissions (
  role        user_role NOT NULL,
  menu_key    VARCHAR(60) NOT NULL,
  can_view    BOOLEAN DEFAULT TRUE,
  can_add     BOOLEAN DEFAULT FALSE,
  can_edit    BOOLEAN DEFAULT FALSE,
  can_delete  BOOLEAN DEFAULT FALSE,
  can_print   BOOLEAN DEFAULT FALSE,
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (role, menu_key)
);

-- ============================================================
-- SETTINGS: pengaturan notifikasi (nilai '1' aktif / '0' nonaktif)
-- ============================================================
INSERT INTO settings (key, value) VALUES
  ('notif_stok_min', '1'),
  ('notif_permintaan', '1'),
  ('notif_jadwal', '1')
ON CONFLICT (key) DO NOTHING;

COMMIT;
