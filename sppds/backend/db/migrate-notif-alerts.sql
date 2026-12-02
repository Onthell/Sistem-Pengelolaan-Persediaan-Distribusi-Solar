-- Fitur 1: Notifikasi & alert lebih tajam
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS type VARCHAR(50);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS severity VARCHAR(20) DEFAULT 'info';
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS ref_type VARCHAR(30);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS ref_id UUID;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS dedupe_key VARCHAR(200);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS meta JSONB;

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_created
  ON notifications(user_id, is_read, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_dedupe_key
  ON notifications(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_ref
  ON notifications(ref_type, ref_id) WHERE ref_id IS NOT NULL;

-- Default settings untuk alert baru (tidak menimpa nilai yang sudah ada)
INSERT INTO settings (key, value, updated_at) VALUES
  ('notif_spj_terlambat', '1', NOW()),
  ('notif_loading_terlambat', '1', NOW()),
  ('notif_pengiriman_terlambat', '1', NOW()),
  ('notif_tugas_menunggu', '1', NOW()),
  ('alert_spj_late_hours', '24', NOW()),
  ('alert_loading_wait_hours', '2', NOW()),
  ('alert_pengiriman_depart_hours', '24', NOW()),
  ('alert_task_pending_hours', '4', NOW())
ON CONFLICT (key) DO NOTHING;
