-- Fitur 3: Manajemen selisih volume (loss/gain)
ALTER TABLE loading ADD COLUMN IF NOT EXISTS selisih_volume NUMERIC(12,2);
ALTER TABLE loading ADD COLUMN IF NOT EXISTS selisih_alasan TEXT;
ALTER TABLE loading ADD COLUMN IF NOT EXISTS selisih_bukti_url VARCHAR(500);
ALTER TABLE loading ADD COLUMN IF NOT EXISTS selisih_status VARCHAR(20);

ALTER TABLE pengiriman ADD COLUMN IF NOT EXISTS volume_acuan NUMERIC(12,2);
ALTER TABLE pengiriman ADD COLUMN IF NOT EXISTS selisih_volume NUMERIC(12,2);
ALTER TABLE pengiriman ADD COLUMN IF NOT EXISTS selisih_alasan TEXT;
ALTER TABLE pengiriman ADD COLUMN IF NOT EXISTS selisih_bukti_url VARCHAR(500);
ALTER TABLE pengiriman ADD COLUMN IF NOT EXISTS selisih_status VARCHAR(20);

INSERT INTO settings (key, value, updated_at) VALUES
  ('selisih_toleransi_liter', '0', NOW()),
  ('selisih_toleransi_persen', '0', NOW()),
  ('selisih_wajib_alasan', '1', NOW()),
  ('selisih_wajib_bukti', '0', NOW())
ON CONFLICT (key) DO NOTHING;