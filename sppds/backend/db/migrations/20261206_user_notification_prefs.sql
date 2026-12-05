-- Per-user notification preferences (default: enabled)
CREATE TABLE IF NOT EXISTS user_notification_prefs (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notif_key VARCHAR(60) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, notif_key)
);