-- Fitur 2: Jejak audit & timeline transaksi
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS ref_type VARCHAR(30);
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS ref_id UUID;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS status_from VARCHAR(50);
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS status_to VARCHAR(50);
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS actor_role VARCHAR(30);
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS meta JSONB;

CREATE INDEX IF NOT EXISTS idx_audit_log_ref_waktu ON audit_log(ref_type, ref_id, waktu DESC);