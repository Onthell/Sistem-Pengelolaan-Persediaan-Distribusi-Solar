-- SPDS Database Schema
-- Sistem Pengelolaan Persediaan & Distribusi Solar

BEGIN;

-- ============================================================
-- EXTENSIONS
-- ============================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- ENUM TYPES
-- ============================================================
CREATE TYPE user_role AS ENUM (
  'super_admin', 'admin', 'pimpinan', 'kapten', 'jetty', 'supir', 'kernet'
);

CREATE TYPE penerimaan_status AS ENUM (
  'menunggu', 'dikonfirmasi', 'tervalidasi', 'ditolak', 'menunggu_validasi_admin', 'dibatalkan'
);

CREATE TYPE sumber_penerimaan_type AS ENUM (
  'supplier_resmi', 'sumber_tidak_resmi'
);

CREATE TYPE tugas_pengambilan_status AS ENUM (
  'draft', 'menunggu_berangkat', 'berangkat', 'tiba_supplier', 'menunggu_verifikasi_admin', 'diverifikasi', 'dibatalkan'
);

CREATE TYPE permintaan_status AS ENUM (
  'baru', 'stok_cukup', 'stok_kurang', 'diproses', 'dijadwalkan', 'selesai', 'dibatalkan'
);

CREATE TYPE spj_status AS ENUM (
  'draft', 'dijadwalkan', 'menunggu_loading', 'loading', 'dalam_perjalanan', 'tiba', 'selesai', 'dibatalkan'
);

CREATE TYPE loading_status AS ENUM (
  'menunggu', 'proses', 'selesai', 'dibatalkan'
);

CREATE TYPE pengiriman_status AS ENUM (
  'belum_berangkat', 'dalam_perjalanan', 'tiba', 'selesai'
);

CREATE TYPE mutasi_jenis AS ENUM (
  'masuk', 'keluar'
);

CREATE TYPE stok_status AS ENUM (
  'normal', 'waspada', 'rendah', 'kosong'
);

-- ============================================================
-- USERS
-- ============================================================
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  username      VARCHAR(50)  UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  nama          VARCHAR(100) NOT NULL,
  role          user_role    NOT NULL,
  telepon       VARCHAR(20),
  email         VARCHAR(100),
  is_active     BOOLEAN DEFAULT TRUE,
  must_change_password BOOLEAN DEFAULT FALSE,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- JENIS SOLAR
-- ============================================================
CREATE TABLE jenis_solar (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nama       VARCHAR(100) UNIQUE NOT NULL,
  kode       VARCHAR(20)  UNIQUE NOT NULL,
  keterangan TEXT,
  is_active  BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- SUPPLIERS
-- ============================================================
CREATE TABLE suppliers (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  kode_supplier VARCHAR(30) UNIQUE,
  nama          VARCHAR(150) NOT NULL,
  jenis       VARCHAR(50) DEFAULT 'perusahaan', -- perusahaan / perorangan
  alamat      TEXT,
  telepon     VARCHAR(20),
  email       VARCHAR(100),
  npwp        VARCHAR(30),
  kontak_pic  VARCHAR(100),
  is_active   BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- JETTY
-- ============================================================
CREATE TABLE jetties (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nama       VARCHAR(100) NOT NULL,
  lokasi     TEXT,
  is_active  BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TANGKI
-- ============================================================
CREATE TABLE tangki (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  jetty_id        UUID REFERENCES jetties(id),
  kode            VARCHAR(50) UNIQUE NOT NULL,
  kapasitas       NUMERIC(12,2) NOT NULL,
  stok_saat_ini   NUMERIC(12,2) DEFAULT 0,
  batas_minimum   NUMERIC(12,2) DEFAULT 0,
  jenis_solar_id  UUID REFERENCES jenis_solar(id),
  status          stok_status DEFAULT 'kosong',
  keterangan      TEXT,
  is_active       BOOLEAN DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- CUSTOMERS
-- ============================================================
CREATE TABLE customers (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  kode_pelanggan    VARCHAR(30) UNIQUE,
  nama              VARCHAR(150) NOT NULL,
  jenis_perusahaan  VARCHAR(50) DEFAULT 'perusahaan', -- perusahaan / perorangan
  alamat            TEXT,
  telepon           VARCHAR(20),
  email             VARCHAR(100),
  npwp              VARCHAR(30),
  nib               VARCHAR(50),
  kontak_pic        VARCHAR(100),
  jabatan_pic       VARCHAR(100),
  keterangan        TEXT,
  is_active         BOOLEAN DEFAULT TRUE,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- LOKASI PELANGGAN
-- ============================================================
CREATE TABLE lokasi_customer (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  nama        VARCHAR(150) NOT NULL,
  alamat      TEXT,
  latitude    NUMERIC(10,7),
  longitude   NUMERIC(10,7),
  keterangan  TEXT,
  is_active   BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- KERNET
-- ============================================================
CREATE TABLE kernet (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  nama       VARCHAR(100) NOT NULL,
  telepon    VARCHAR(20),
  nik        VARCHAR(30),
  is_active  BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_kernet_user_id ON kernet(user_id) WHERE user_id IS NOT NULL;

-- ============================================================
-- SUPIR (linked to users for login)
-- ============================================================
CREATE TABLE supir (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID REFERENCES users(id),
  nama       VARCHAR(100) NOT NULL,
  telepon    VARCHAR(20),
  nik        VARCHAR(30),
  sim        VARCHAR(30),
  is_active  BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TRUK
-- ============================================================
CREATE TABLE truk (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  kode_truk       VARCHAR(30) UNIQUE,
  nomor_polisi    VARCHAR(20) UNIQUE NOT NULL,
  kapasitas       NUMERIC(12,2),
  supir_tetap_id  UUID REFERENCES supir(id),
  kernet_tetap_id UUID REFERENCES kernet(id),
  status          VARCHAR(30) DEFAULT 'tersedia',
  keterangan      TEXT,
  is_active       BOOLEAN DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TUGAS PENGAMBILAN (Jalur A)
-- ============================================================
CREATE TABLE tugas_pengambilan (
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

CREATE INDEX idx_tugas_pengambilan_assigned ON tugas_pengambilan(assigned_to_id);
CREATE INDEX idx_tugas_pengambilan_status ON tugas_pengambilan(status);
CREATE INDEX idx_tugas_pengambilan_supplier ON tugas_pengambilan(supplier_id);

-- ============================================================
-- PENERIMAAN SOLAR
-- ============================================================
CREATE TABLE penerimaan (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nomor           VARCHAR(50) UNIQUE NOT NULL,
  tanggal         DATE NOT NULL,
  supplier_id     UUID REFERENCES suppliers(id),
  jenis_solar_id  UUID NOT NULL REFERENCES jenis_solar(id),
  tangki_id       UUID NOT NULL REFERENCES tangki(id),
  jumlah          NUMERIC(12,2) NOT NULL,
  nomor_dokumen   VARCHAR(100),
  bukti_pembelian VARCHAR(500),
  user_id         UUID REFERENCES users(id),
  kapten_id       UUID REFERENCES users(id),
  status          penerimaan_status DEFAULT 'menunggu',
  keterangan      TEXT,
  confirmed_at    TIMESTAMPTZ,
  tugas_pengambilan_id UUID REFERENCES tugas_pengambilan(id) ON DELETE SET NULL,
  sumber_penerimaan sumber_penerimaan_type NOT NULL DEFAULT 'supplier_resmi',
  asal_kapal      VARCHAR(100),
  nama_pemilik_kapal VARCHAR(100),
  dicatat_oleh_jetty_id UUID REFERENCES users(id),
  diverifikasi_oleh_admin_id UUID REFERENCES users(id),
  diverifikasi_at TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- PERMINTAAN SOLAR
-- ============================================================
CREATE TABLE permintaan (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nomor           VARCHAR(50) UNIQUE NOT NULL,
  customer_id     UUID NOT NULL REFERENCES customers(id),
  lokasi_id       UUID REFERENCES lokasi_customer(id),
  alamat          TEXT,
  jenis_solar_id  UUID NOT NULL REFERENCES jenis_solar(id),
  jumlah          NUMERIC(12,2) NOT NULL,
  tanggal_dibutuhkan DATE,
  status          permintaan_status DEFAULT 'baru',
  keterangan      TEXT,
  surat_po_url    TEXT,
  user_id         UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- SPJ (Surat Perintah Jalan)
-- ============================================================
CREATE TABLE spj (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nomor               VARCHAR(50) UNIQUE NOT NULL,
  tanggal             DATE NOT NULL,
  permintaan_id       UUID REFERENCES permintaan(id),
  customer_id         UUID NOT NULL REFERENCES customers(id),
  lokasi_id           UUID REFERENCES lokasi_customer(id),
  alamat              TEXT,
  jenis_solar_id      UUID NOT NULL REFERENCES jenis_solar(id),
  jumlah_perintah     NUMERIC(12,2) NOT NULL,
  truk_id             UUID NOT NULL REFERENCES truk(id),
  supir_id            UUID NOT NULL REFERENCES supir(id),
  kernet_id           UUID REFERENCES kernet(id),
  tanggal_pengiriman  DATE NOT NULL,
  jam_mulai           TIME,
  jam_selesai         TIME,
  status              spj_status DEFAULT 'draft',
  nomor_segel_atas    VARCHAR(50),
  nomor_segel_bawah   VARCHAR(50),
  temperatur          NUMERIC(6,2),
  density             NUMERIC(8,4),
  flashpoint          NUMERIC(6,2),
  water_content       NUMERIC(6,4),
  keterangan          TEXT,
  penanggung_jawab    VARCHAR(100),
  user_id             UUID REFERENCES users(id),
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- SPJ TRUK (pivot multi-truk + penugasan kernet per truk)
-- ============================================================
CREATE TABLE spj_truk (
  id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spj_id                        UUID NOT NULL REFERENCES spj(id) ON DELETE CASCADE,
  truk_id                       UUID NOT NULL REFERENCES truk(id),
  supir_id                      UUID REFERENCES supir(id),
  kernet_id                     UUID REFERENCES kernet(id),
  kernet_usulan_id              UUID REFERENCES kernet(id),
  kernet_dipilih_oleh           UUID REFERENCES users(id) ON DELETE SET NULL,
  kernet_dipilih_at             TIMESTAMPTZ,
  kernet_bukti_keberangkatan_url VARCHAR(500),
  kernet_bukti_at               TIMESTAMPTZ,
  created_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (spj_id, truk_id)
);
CREATE INDEX IF NOT EXISTS idx_spj_truk_kernet ON spj_truk(kernet_id);
CREATE INDEX IF NOT EXISTS idx_spj_truk_kernet_usulan ON spj_truk(kernet_usulan_id);

-- ============================================================
-- LOADING
-- ============================================================
CREATE TABLE loading (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  spj_id          UUID NOT NULL REFERENCES spj(id),
  tangki_id       UUID NOT NULL REFERENCES tangki(id),
  volume_diminta  NUMERIC(12,2),
  volume_aktual   NUMERIC(12,2),
  status          loading_status DEFAULT 'menunggu',
  jetty_user_id   UUID REFERENCES users(id),
  started_at      TIMESTAMPTZ,
  completed_at    TIMESTAMPTZ,
  keterangan      TEXT,
  selisih_volume  NUMERIC(12,2),
  selisih_alasan  TEXT,
  selisih_bukti_url VARCHAR(500),
  selisih_status  VARCHAR(20),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- PENGIRIMAN
-- ============================================================
CREATE TABLE pengiriman (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  spj_id              UUID NOT NULL REFERENCES spj(id),
  supir_id            UUID NOT NULL REFERENCES supir(id),
  status              pengiriman_status DEFAULT 'belum_berangkat',
  waktu_berangkat     TIMESTAMPTZ,
  waktu_tiba          TIMESTAMPTZ,
  jumlah_diterima     NUMERIC(12,2),
  volume_acuan        NUMERIC(12,2),
  selisih_volume      NUMERIC(12,2),
  selisih_alasan      TEXT,
  selisih_bukti_url   VARCHAR(500),
  selisih_status      VARCHAR(20),
  bukti_surat_jalan   VARCHAR(500),
  bukti_tanda_terima  VARCHAR(500),
  keterangan          TEXT,
  completed_at        TIMESTAMPTZ,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- MUTASI STOK
-- ============================================================
CREATE TABLE stok_mutasi (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tanggal         TIMESTAMPTZ DEFAULT NOW(),
  tangki_id       UUID NOT NULL REFERENCES tangki(id),
  jenis           mutasi_jenis NOT NULL,
  jumlah          NUMERIC(12,2) NOT NULL,
  saldo_sebelum   NUMERIC(12,2) NOT NULL,
  saldo_sesudah   NUMERIC(12,2) NOT NULL,
  referensi_tipe  VARCHAR(30),  -- 'penerimaan' or 'loading'
  referensi_id    UUID,
  keterangan      TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- NOTIFIKASI
-- ============================================================
CREATE TABLE notifications (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id),
  judul       VARCHAR(200) NOT NULL,
  pesan       TEXT,
  is_read     BOOLEAN DEFAULT FALSE,
  link        VARCHAR(500),
  type        VARCHAR(50),
  severity    VARCHAR(20) DEFAULT 'info',
  ref_type    VARCHAR(30),
  ref_id      UUID,
  dedupe_key  VARCHAR(200),
  meta        JSONB,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_notifications_user_unread_created ON notifications(user_id, is_read, created_at DESC);
CREATE UNIQUE INDEX idx_notifications_user_dedupe_key ON notifications(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX idx_notifications_ref ON notifications(ref_type, ref_id) WHERE ref_id IS NOT NULL;

-- ============================================================
-- SETTINGS (konfigurasi sistem: profil perusahaan, kebijakan,
--            format nomor dokumen)
-- ============================================================
CREATE TABLE settings (
  key         VARCHAR(100) PRIMARY KEY,
  value       TEXT NOT NULL DEFAULT '',
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- AUDIT LOG (Log Aktivitas) — read-only
-- ============================================================
CREATE TABLE audit_log (
  id          BIGSERIAL PRIMARY KEY,
  waktu       TIMESTAMPTZ DEFAULT NOW(),
  tipe        VARCHAR(30) NOT NULL,   -- login | master | transaksi | laporan | akses | sistem
  aksi        VARCHAR(30) NOT NULL,   -- login | tambah | ubah | hapus | status | cetak
  target      VARCHAR(200),
  detail      JSONB,
  user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  user_nama   VARCHAR(100),
  ip          VARCHAR(60),
  sukses      BOOLEAN DEFAULT TRUE,
  ref_type    VARCHAR(30),
  ref_id      UUID,
  status_from VARCHAR(50),
  status_to   VARCHAR(50),
  actor_role  VARCHAR(30),
  meta        JSONB
);
CREATE INDEX idx_audit_log_ref_waktu ON audit_log(ref_type, ref_id, waktu DESC);

-- ============================================================
-- ROLE PERMISSIONS (Hak Akses detail per menu)
-- ============================================================
CREATE TABLE role_permissions (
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
-- ACCOUNT REQUESTS (self-request akun)
-- ============================================================
CREATE TABLE account_requests (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nama              VARCHAR(100) NOT NULL,
  username_requested VARCHAR(50) NOT NULL,
  password_hash     VARCHAR(255) NOT NULL,
  role_requested    user_role NOT NULL,
  telepon           VARCHAR(20),
  email             VARCHAR(100) NOT NULL,
  catatan           TEXT,
  status            VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  catatan_admin     TEXT,
  reviewed_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at       TIMESTAMPTZ,
  approved_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX idx_tangki_jetty ON tangki(jetty_id);
CREATE INDEX idx_tangki_jenis_solar ON tangki(jenis_solar_id);
CREATE INDEX idx_lokasi_customer ON lokasi_customer(customer_id);
CREATE INDEX idx_truk_supir ON truk(supir_tetap_id);
CREATE INDEX idx_penerimaan_supplier ON penerimaan(supplier_id);
CREATE INDEX idx_penerimaan_tangki ON penerimaan(tangki_id);
CREATE INDEX idx_penerimaan_status ON penerimaan(status);
CREATE INDEX idx_permintaan_customer ON permintaan(customer_id);
CREATE INDEX idx_permintaan_status ON permintaan(status);
CREATE INDEX idx_spj_truk ON spj(truk_id);
CREATE INDEX idx_spj_supir ON spj(supir_id);
CREATE INDEX idx_spj_status ON spj(status);
CREATE INDEX idx_spj_tanggal ON spj(tanggal_pengiriman);
CREATE INDEX idx_loading_spj ON loading(spj_id);
CREATE INDEX idx_pengiriman_spj ON pengiriman(spj_id);
CREATE INDEX idx_stok_mutasi_tangki ON stok_mutasi(tangki_id);
CREATE INDEX idx_stok_mutasi_tanggal ON stok_mutasi(tanggal);
CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_unread ON notifications(user_id) WHERE is_read = FALSE;
CREATE INDEX idx_audit_tipe ON audit_log(tipe);
CREATE INDEX idx_audit_waktu ON audit_log(waktu);
CREATE INDEX idx_audit_user ON audit_log(user_id);
CREATE INDEX idx_account_requests_status ON account_requests(status);
CREATE INDEX idx_account_requests_username ON account_requests(username_requested);
CREATE UNIQUE INDEX idx_account_requests_pending_username ON account_requests(username_requested) WHERE status = 'pending';
CREATE UNIQUE INDEX idx_account_requests_pending_email ON account_requests(email) WHERE status = 'pending';
-- Catatan: indeks unik users.email tidak dipasang otomatis karena data existing bisa duplikat.
-- Kebijakan "1 email = 1 akun" ditegakkan di level aplikasi (submit/approve).

COMMIT;

-- ============================================================
-- 1 email = 1 akun (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower ON users (lower(trim(email))) WHERE email IS NOT NULL AND trim(email) <> '';

-- PASSWORD RESET TOKENS (self-service forgot password)
-- ============================================================
CREATE TABLE password_reset_tokens (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  VARCHAR(128) NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  requested_ip VARCHAR(60),
  user_agent  TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_password_reset_tokens_user ON password_reset_tokens(user_id);
CREATE INDEX idx_password_reset_tokens_expires ON password_reset_tokens(expires_at);
