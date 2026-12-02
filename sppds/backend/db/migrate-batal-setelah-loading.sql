-- Mengizinkan pembatalan SPJ setelah loading selesai (stok dikembalikan),
-- selama truk belum berangkat.
-- Idempoten: aman dijalankan berulang.

-- 1. Status pengiriman bertambah 'dibatalkan'
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'pengiriman_status' AND e.enumlabel = 'dibatalkan'
  ) THEN
    ALTER TYPE pengiriman_status ADD VALUE 'dibatalkan';
  END IF;
END $$;

-- 2. Jejak pembatalan pada SPJ
ALTER TABLE spj ADD COLUMN IF NOT EXISTS keterangan_batal text;
ALTER TABLE spj ADD COLUMN IF NOT EXISTS dibatalkan_oleh uuid REFERENCES users(id);
ALTER TABLE spj ADD COLUMN IF NOT EXISTS dibatalkan_at timestamp with time zone;

-- 3. Catat di audit_log bahwa perubahan struktur telah diterapkan
INSERT INTO audit_log (tipe, aksi, target, detail)
VALUES ('sistem', 'migrasi', 'spj',
        '{"keterangan": "pembatalan SPJ setelah loading selesai; stok dikembalikan"}'::json);
