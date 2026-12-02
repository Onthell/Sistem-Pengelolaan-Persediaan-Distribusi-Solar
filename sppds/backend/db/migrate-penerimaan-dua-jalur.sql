-- Migration: Penerimaan Solar Dua Jalur (Jalur A & Jalur B)
-- 2026-10-26

BEGIN;

-- Tambah nilai enum baru ke penerimaan_status
DO $$ BEGIN
  ALTER TYPE penerimaan_status ADD VALUE IF NOT EXISTS 'menunggu_validasi_admin';
EXCEPTION WHEN others THEN null; END $$;

-- Enum baru
DO $$ BEGIN
  CREATE TYPE tugas_pengambilan_status AS ENUM (
    'draft',
    'menunggu_berangkat',
    'berangkat',
    'tiba_supplier',
    'menunggu_verifikasi_admin',
    'diverifikasi',
    'dibatalkan'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE sumber_penerimaan_type AS ENUM (
    'supplier_resmi',
    'sumber_tidak_resmi'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Tabel tugas_pengambilan
CREATE TABLE IF NOT EXISTS tugas_pengambilan (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nomor                 VARCHAR(50) UNIQUE NOT NULL,
  assigned_to_id        UUID NOT NULL REFERENCES users(id),
  assigned_role         VARCHAR(10) NOT NULL CHECK (assigned_role IN ('kapten','supir')),
  supplier_id           UUID NOT NULL REFERENCES suppliers(id),
  jenis_solar_id        UUID NOT NULL REFERENCES jenis_solar(id),
  tangki_tujuan_id      UUID NOT NULL REFERENCES tangki(id),
  jumlah_rencana        NUMERIC(12,2) NOT NULL CHECK (jumlah_rencana > 0),
  tanggal_tugas         DATE NOT NULL DEFAULT CURRENT_DATE,
  status                tugas_pengambilan_status NOT NULL DEFAULT 'menunggu_berangkat',
  berangkat_at          TIMESTAMPTZ,
  tiba_supplier_at      TIMESTAMPTZ,
  bukti_pengambilan_url VARCHAR(500),
  jumlah_aktual         NUMERIC(12,2),
  catatan_lapangan      TEXT,
  alasan_verifikasi     TEXT,
  created_by            UUID NOT NULL REFERENCES users(id),
  diverifikasi_by       UUID REFERENCES users(id),
  diverifikasi_at       TIMESTAMPTZ,
  keterangan_batal      TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tugas_pengambilan_assigned ON tugas_pengambilan(assigned_to_id);
CREATE INDEX IF NOT EXISTS idx_tugas_pengambilan_status ON tugas_pengambilan(status);
CREATE INDEX IF NOT EXISTS idx_tugas_pengambilan_supplier ON tugas_pengambilan(supplier_id);

-- Perluas tabel penerimaan
ALTER TABLE penerimaan ALTER COLUMN supplier_id DROP NOT NULL;
ALTER TABLE penerimaan
  ADD COLUMN IF NOT EXISTS tugas_pengambilan_id UUID REFERENCES tugas_pengambilan(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sumber_penerimaan sumber_penerimaan_type NOT NULL DEFAULT 'supplier_resmi',
  ADD COLUMN IF NOT EXISTS asal_kapal VARCHAR(100),
  ADD COLUMN IF NOT EXISTS nama_pemilik_kapal VARCHAR(100),
  ADD COLUMN IF NOT EXISTS dicatat_oleh_jetty_id UUID REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS diverifikasi_oleh_admin_id UUID REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS diverifikasi_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_penerimaan_tugas ON penerimaan(tugas_pengambilan_id);
CREATE INDEX IF NOT EXISTS idx_penerimaan_sumber ON penerimaan(sumber_penerimaan);
CREATE INDEX IF NOT EXISTS idx_penerimaan_jetty ON penerimaan(dicatat_oleh_jetty_id);

COMMIT;
