-- Tambah status dibatalkan untuk penerimaan langsung (batal oleh pencatat jetty)
ALTER TYPE penerimaan_status ADD VALUE IF NOT EXISTS 'dibatalkan';
