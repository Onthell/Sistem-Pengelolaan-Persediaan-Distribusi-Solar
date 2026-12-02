-- Lokasi bebas hibrida: SPJ menyimpan alamat/lokasi teks saat lokasi_id kosong.
ALTER TABLE spj ADD COLUMN IF NOT EXISTS alamat TEXT;

-- Backfill ringan dari master lokasi (jika ada) untuk konsistensi tampilan.
UPDATE spj s
   SET alamat = lc.alamat
  FROM lokasi_customer lc
 WHERE s.lokasi_id = lc.id
   AND (s.alamat IS NULL OR BTRIM(s.alamat) = '')
   AND lc.alamat IS NOT NULL
   AND BTRIM(lc.alamat) <> '';
