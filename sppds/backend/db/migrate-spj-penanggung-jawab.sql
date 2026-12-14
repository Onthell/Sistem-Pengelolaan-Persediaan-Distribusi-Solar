-- Tambah penanggung jawab / TTD operasional pada SPJ (untuk cetak)
ALTER TABLE spj ADD COLUMN IF NOT EXISTS penanggung_jawab VARCHAR(100);
