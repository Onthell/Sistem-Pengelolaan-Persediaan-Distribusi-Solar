# SPPDS — API Contract (Web ↔ Backend)

Base URL: `/api` (Vite proxy → `http://localhost:3000`)
Format: JSON. Auth: `Authorization: Bearer <token>` kecuali `/auth/login`.
Nomor dokumen dibuat otomatis oleh backend (huruf besar, urut, unik) — rincian di bagian 9.

---

## 1. Auth

| Method | Endpoint | Deskripsi | Akses |
|---|---|---|---|
| POST | `/api/auth/login` | Login, return token + user | Publik |
| GET | `/api/auth/me` | Profil user saat ini + relasi (supir) | Semua |
| PUT | `/api/auth/profile` body `{ nama?, telepon? }` | Update nama & telepon sendiri | Semua |
| PUT | `/api/auth/password` body `{ password_lama, password_baru }` | Ganti password sendiri | Semua |

**POST /login**
- Body: `{ username, password }`
- Res: `200 { token, user: { id, username, nama, role, telepon } }`
- Err: `401` username/password salah; `403` akun nonaktif.

---

## 2. Dashboard

| Method | Endpoint | Deskripsi | Akses |
|---|---|---|---|
| GET | `/api/dashboard/admin` | Ringkasan Admin | admin |
| GET | `/api/dashboard/pimpinan` | Ringkasan Pimpinan | pimpinan |
| GET | `/api/dashboard/kapten` | Tugas aktif + riwayat kapten | kapten |
| GET | `/api/dashboard/supir` | SPJ ditugaskan ke supir login | supir |
| GET | `/api/dashboard/jetty` | Antrian loading di jetty | jetty |
| GET | `/api/dashboard/chart?range=day\|week\|month` | Tren masuk/keluar untuk grafik | admin, pimpinan |
| GET | `/api/health` | Cek status backend (tanpa auth) | Publik |

**GET /dashboard/chart** — `range` salah (`day` default, `week`, `month`).
```json
{ "range": "day", "labels": ["01/10","02/10"], "series": { "masuk": [1200, 0], "keluar": [800, 950] } }
```
`day` = 30 hari terakhir, `week` = 8 minggu, `month` = 12 bulan.

**GET /api/health** → `200 { "status": "ok", "time": "2026-10-18T…Z" }`.

**`GET /api/dashboard/admin` respons:**
```json
{
  "stok": { "total": 49000, "tangki_normal": 1, "tangki_waspada": 1, "tangki_rendah": 1, "tangki_kosong": 1 },
  "kpi": { "permintaan_baru": 3, "spj_aktif": 2, "pengiriman_berjalan": 1, "penerimaan_menunggu": 1 },
  "tankSummary": [ { "kode": "T-01", "jenis": "Solar B50", "stok": 49000, "kapasitas": 50000, "status": "normal" } ],
  "permintaanTerbaru": [ { "id", "nomor", "customer", "jumlah", "status", "tgl_dibutuhkan" } ],
  "pengirimanBerjalan": [ { "id", "spjNomor", "truk", "supir", "customer", "tujuan" } ],
  "aktivitasTerbaru": [ { "id", "tipe", "deskripsi", "waktu" } ],
  "notifikasi": [ { "id", "judul", "pesan", "is_read", "link", "created_at" } ]
}
```

---

## 3. Data Master

Semua endpoint master mendukung query `?search=`, `?is_active=`, pagination `?page=&limit=`, dan return `{ data, total, page, limit }`.

> **Kewenangan:** penulisan data master (POST/PUT/DELETE) hanya `super_admin`. Pembacaan (GET) dibuka untuk `super_admin` **dan** `admin`, karena form transaksi membutuhkan daftar supplier, tangki, pelanggan, truk, dan supir. Pengecualian: `/api/master/users` — seluruh metode hanya `super_admin`.

### 3.1 Jenis Solar
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/master/jenis-solar` | admin, super_admin |
| POST | `/api/master/jenis-solar` | super_admin |
| GET | `/api/master/jenis-solar/:id` | admin, super_admin |
| PUT/DELETE | `/api/master/jenis-solar/:id` | super_admin |

Body: `{ nama, kode, keterangan }`. Kode unik (mis. `B50`, `BIO`, `IND`).

### 3.2 Supplier
`/api/master/suppliers` — Body: `{ nama, jenis, alamat, telepon, email, kontak_pic }`.

### 3.3 Jetty & Tangki (relasi wajib)
| Method | Endpoint |
|---|---|
| GET/POST | `/api/master/jetties` |
| GET/PUT/DELETE | `/api/master/jetties/:id` |
| GET/POST | `/api/master/tangki` |
| GET/PUT/DELETE | `/api/master/tangki/:id` |
| GET | `/api/master/tangki?jetty_id=` (filter per jetty) |

Jetties Body: `{ nama, lokasi }`. Tangki Body: `{ jetty_id, kode, kapasitas, batas_minimum, jenis_solar_id, status, keterangan }`.
**Aturan:** satu tangki hanya boleh satu jenis solar saat `stok_saat_ini > 0` (validasi backend).

### 3.4 Customer & Lokasi
| Method | Endpoint |
|---|---|
| GET/POST | `/api/master/customers` |
| GET/PUT/DELETE | `/api/master/customers/:id` |
| GET/POST | `/api/master/lokasi-customer` (+ filter `?customer_id=`) |
| GET/PUT/DELETE | `/api/master/lokasi-customer/:id` |

Customers Body: `{ nama, alamat, telepon, email, kontak_pic }`.
Lokasi Body: `{ customer_id, nama, alamat, latitude, longitude, keterangan }` — **latitude/longitude wajib untuk peta monitoring truk**.

### 3.5 Truk, Supir, Kernet
| Method | Endpoint |
|---|---|
| GET/POST | `/api/master/truk` |
| GET/PUT/DELETE | `/api/master/truk/:id` |
| GET/POST | `/api/master/supir` |
| GET/PUT/DELETE | `/api/master/supir/:id` |
| GET/POST | `/api/master/kernet` |
| GET/PUT/DELETE | `/api/master/kernet/:id` |

Truk Body: `{ nomor_polisi, kapasitas, supir_tetap_id, kernet_tetap_id, status, keterangan }` (status: `tersedia`/`bertugas`/`istirahat`/`perbaikan`).
Supir Body: `{ user_id, nama, telepon, nik, sim }`. Kernet Body: `{ nama, telepon, nik }`.
**Aturan:** saat SPJ dibuat, backend wajib mengecek jadwal truk **tidak overlap** dengan SPJ lain (tanggal + jam sama).

### 3.6 User
| Method | Endpoint | Akses |
|---|---|---|
| GET/POST | `/api/master/users` | super_admin |
| GET/PUT/DELETE | `/api/master/users/:id` | super_admin |
| PUT | `/api/master/users/:id/password` | super_admin (reset) |

Body: `{ username, password, nama, role, telepon, is_active }`. Role: `super_admin | admin | pimpinan | kapten | jetty | supir`. Super Admin tidak dapat menonaktifkan akun sendiri atau menurunkan peran akun sendiri.

---

## 4. Persediaan

### 4.1 Monitoring Stok
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/persediaan/monitoring-stok` | admin, pimpinan |

Respons:
```json
{
  "summary": { "total_stok": 70800, "total_kapasitas": 185000, "pct": 38.3 },
  "tanks": [
    { "id", "kode", "jenis_solar": "Solar B50", "kapasitas", "stok_saat_ini", "batas_minimum", "status", "percentage", "jetty" }
  ]
}
```

### 4.2 Penerimaan Solar (Solar Masuk)
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/penerimaan` (+ filter `?status=`, `?tanggal_awal=`, `?tanggal_akhir=`; kapten melihat yang jadi tugasnya) | admin, kapten, jetty |
| POST | `/api/penerimaan` | admin |
| GET /:id | `/api/penerimaan/:id` | admin, kapten |
| PUT | `/api/penerimaan/:id` (edit sebelum tervalidasi) | admin |
| PUT | `/api/penerimaan/:id/konfirmasi` (status dikonfirmasi) | kapten |
| PUT | `/api/penerimaan/:id/validasi` (status tervalidasi → **stok masuk + mutasi**) | admin |
| POST | `/api/penerimaan/:id/bukti` (upload bukti pembelian) | admin/kapten |

Body POST: `{ tanggal, supplier_id, jenis_solar_id, tangki_id, jumlah, nomor_dokumen, keterangan }` → status otomatis `menunggu`.
`konfirmasi` body: `{ keterangan? }`. `validasi` body opsional: `{ keterangan? }`.

**Aturan backend pada VALIDASI:**
1. Cek status = `dikonfirmasi` (tidak bisa validasi tanpa kapten konfirmasi dulu — kecuali di-allow admin).
2. Set `confirmed_at = NOW()`.
3. Tambah `stok_saat_ini` tangki (kalau kosong, set `jenis_solar_id` tangki).
4. Insert `stok_mutasi` (jenis `masuk`, referensi_tipe `penerimaan`).
5. Update status tangki: `normal/waspada/rendah` berdasar batas minimum.

### 4.2b Penerimaan Dua Jalur (Jalur A & Jalur B)

**Jalur A — Tugas Pengambilan (admin buat tugas untuk Kapten/Supir):**

| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/tugas-pengambilan` (filter `?status=`, `?tanggal_awal=`, `?tanggal_akhir=`; kapten/supir hanya tugas sendiri) | admin, kapten, supir |
| GET | `/api/tugas-pengambilan/:id` | admin, kapten (own), supir (own) |
| POST | `/api/tugas-pengambilan` | admin |
| PUT | `/api/tugas-pengambilan/:id/batal` | admin (alasan wajib) |
| PUT | `/api/tugas-pengambilan/:id/berangkat` | assigned (kapten/supir) |
| PUT | `/api/tugas-pengambilan/:id/tiba` | assigned (kapten/supir) |
| PUT | `/api/tugas-pengambilan/:id/upload-bukti` | assigned (kapten/supir) |
| PUT | `/api/tugas-pengambilan/:id/verifikasi` | admin (buat penerimaan) |

Body POST: `{ assigned_to_id, supplier_id, jenis_solar_id, tangki_tujuan_id, jumlah_rencana, tanggal_tugas?, keterangan? }`.
Body upload-bukti: `{ bukti_pengambilan_url, jumlah_aktual, catatan_lapangan? }`.
Body verifikasi: `{ jumlah_verifikasi?, alasan_verifikasi? }` (koreksi jumlah opsional).

**Jalur B — Penerimaan Langsung (Jetty mencatat, Admin validasi):**

| Method | Endpoint | Akses |
|---|---|---|
| POST | `/api/penerimaan/langsung` | jetty |
| GET | `/api/penerimaan/menunggu-validasi-jetty` | admin |
| PUT | `/api/penerimaan/:id/validasi-langsung` | admin (stok masuk + mutasi) |
| PUT | `/api/penerimaan/:id/tolak-langsung` | admin (alasan wajib) |

Body POST langsung: `{ tanggal, asal_kapal, nama_pemilik_kapal?, jenis_solar_id, tangki_id, jumlah, nomor_dokumen?, keterangan? }`.
Status awal `menunggu_validasi_admin`, sumber `sumber_tidak_resmi`.

### 4.3 Distribusi Solar
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/persediaan/mutasi-stok` (+ filter `?tangki_id=`, `?tanggal_awal=`, `?tanggal_akhir=`, `?jenis=`) | admin, pimpinan |

Respons: `{ data: [ { id, tanggal, tangki, jenis_solar, jenis: masuk/keluar, jumlah, saldo_sebelum, saldo_sesudah, referensi_tipe, referensi_nomor } ] }`

---

## 5. Distribusi

### 5.1 Permintaan
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/permintaan` (+ filter `?status=`) | admin, pimpinan |
| POST | `/api/permintaan` | admin |
| GET /:id | `/api/permintaan/:id` | admin, pimpinan |
| PUT | `/api/permintaan/:id` | admin |
| PUT | `/api/permintaan/:id/status` → `{ status }` | admin |
| PUT | `/api/permintaan/:id/cek-stok` | admin (cek ketersediaan & set stok_cukup/stok_kurang) |

Body POST: `{ customer_id, lokasi_id?, alamat?, jenis_solar_id, jumlah, tanggal_dibutuhkan, keterangan }`. Lokasi wajib diisi: pilih `lokasi_id` master atau isi `alamat` sebagai lokasi bebas; jika keduanya ada, `lokasi_id` diprioritaskan dan `alamat` dipakai sebagai teks/alamat.
`cek-stok` logic: jumlah stok jenis solar ybs di semua tangki ≥ jumlah → `stok_cukup`; else `stok_kurang`.

### 5.2 SPJ
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/spj` (+ filter `?status=`, `?tanggal=`) | admin, pimpinan, supir |
| POST | `/api/spj` (dari permintaan) | admin |
| GET | `/api/spj/permintaan-eligible` → permintaan stok_cukup/diproses tanpa SPJ | admin |
| GET /:id | `/api/spj/:id` (+ join supir/truk/kernet/customer) | admin, supir |
| PUT | `/api/spj/:id` | admin |
| PUT | `/api/spj/:id/status` → `{ status }` | admin/supir — **terbatas**: `dibatalkan` dan `dalam_perjalanan` ditolak (harus lewat `/batal` dan `/pengiriman/:id/berangkat`) |
| PUT | `/api/spj/:id/batal` `{ alasan }` — batalkan SPJ; bila loading sudah selesai dan truk belum berangkat, stok dikembalikan ke tangki asal | admin |
| GET | `/api/spj?truk_tersedia` → daftar truk bebas jadwal + kapasitas | admin |
| GET | `/api/spj/permintaan-eligible` | admin |
| GET | `/api/spj/truk-tersedia/tanggal/:tanggal` (truk bebas pada tanggal tsb) | admin |
| GET | `/api/spj/supir-tersedia` | admin |
| GET | `/api/spj/kernet-tersedia` | admin |
| PUT | `/api/spj/:id/detail` body `{ kernet_id?, jam_mulai?, keterangan? }` | admin, jetty, supir |

Body POST: `{ permintaan_id, truk_id, supir_id, tanggal_pengiriman, jam_mulai, estimasi_hari, estimasi_jam, keterangan }` - `kernet_id` opsional. customer/lokasi/jenis/jumlah diambil otomatis dari permintaan. `jam_mulai` + estimasi menentukan ETA dan window bentrok.
Respons SPJ detail tambah: `jumlah_terkirim` (dari pengiriman/loading), `sisa` (jumlah_perintah − jumlah_terkirim).

**Aturan backend pembuatan SPJ:**
1. Permintaan tidak boleh dibuatkan SPJ kedua (sudah punya SPJ aktif non-draft).
2. Truk tidak boleh **overlap jadwal**: window bentrok = `tanggal_pengiriman + jam_mulai + estimasi_hari/jam` terhadap SPJ lain yang belum selesai/dibatalkan.
3. Kapasitas truk ≥ jumlah perintah.
4. 1 SPJ = 1 truk + 1 supir (kernet opsional).

**Aturan pembatalan (`/batal`, transaksional):**
1. Body wajib `{ alasan }` minimal 5 karakter — ditolak 400 `VALIDATION` bila kosong.
2. Ditolak 409 `INVALID_STATE` bila SPJ sudah `selesai` atau sudah `dibatalkan`.
3. Ditolak 409 `LOADING_IN_PROGRESS` bila loading sedang `proses` (tunggu selesai atau urungkan di Antrian Jetty).
4. **Loading belum selesai** — antrean loading (`menunggu`) dihapus; stok tidak berubah.
5. **Loading sudah selesai, truk belum berangkat** — solar sudah keluar dari tangki, jadi pembatalan:
   - mengembalikan stok penuh sebesar `volume_aktual` ke tangki asal, dicatat sebagai mutasi `jenis: masuk`, `referensi_tipe: pembatalan_spj`, `referensi_id: <spj_id>`;
   - menghapus baris loading agar tidak muncul lagi di Antrian Jetty;
   - menandai baris `pengiriman` menjadi `dibatalkan` dan menyimpan alasan di `keterangan`.
6. Ditolak 409 `TRIP_STARTED` bila truk sudah `dalam_perjalanan`, `tiba`, atau `selesai` — isi tangki truk tidak lagi dapat dipastikan sama dengan saat loading.
7. SPJ → `dibatalkan`; jejak `keterangan_batal`, `dibatalkan_oleh`, `dibatalkan_at` diisi.
8. Permintaan terkait (yang berstatus `dijadwalkan`) → kembali `diproses` agar bisa dibuatkan SPJ baru.
9. Supir yang ditugaskan diberi notifikasi pembatalan beserta alasannya.

### 5.3 Loading (Monitoring Loading)
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/loading` (+ filter `?status=`) | admin, jetty |
| GET /:id | `/api/loading/:id` | admin, jetty |
| POST | `/api/loading` (auto dibuat saat SPJ status `menunggu_loading`) | admin |
| PUT | `/api/loading/:id/mulai` | jetty (`status`: proses, `started_at`) |
| PUT | `/api/loading/:id/selesai` body `{ volume_aktual, nomor_segel_atas, nomor_segel_bawah, temperatur, density, flashpoint, water_content }` | jetty |

**Aturan pada SELESAI loading:**
1. `status = selesai`, `completed_at = NOW()`.
2. Kurangi `stok_saat_ini` tangki (cek stok cukup, dengan `FOR UPDATE`).
3. Insert `stok_mutasi` (jenis `keluar`, referensi_tipe `loading`).
4. Buat baris `pengiriman` dengan status **`belum_berangkat`** (tanpa `waktu_berangkat`).
5. **SPJ TIDAK diubah** di tahap ini — tetap `loading` sampai supir mengonfirmasi keberangkatan
   (lihat 5.4), sehingga dashboard "dalam perjalanan" dan Peta hanya menghitung truk yang
   benar-benar sudah meninggalkan jetty.
6. Tangki yang stoknya 0 → `status=kosong`, `jenis_solar_id=NULL`.
7. Notifikasi ke supir ("Loading selesai — konfirmasi keberangkatan") dan admin
   ("Truk selesai loading dan siap berangkat").

### 5.4 Pengiriman (berjalan)
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/pengiriman` (+ filter `?status=`) | admin, supir |
| GET /:id | `/api/pengiriman/:id` | admin, supir |
| PUT | `/api/pengiriman/:id/berangkat` — konfirmasi keberangkatan | supir (wajib milik sendiri), admin |
| PUT | `/api/pengiriman/:id/konfirmasi-tiba` body `{ jumlah_diterima, keterangan? }` | supir |
| PUT | `/api/pengiriman/:id/bukti` body `{ bukti_surat_jalan?, bukti_tanda_terima? }` (isi nilai path/URL bukti, minimal satu) | supir |
| PUT | `/api/pengiriman/:id/selesai` | supir |

**Mesin status pengiriman (semua transaksional + `FOR UPDATE`):**
```
belum_berangkat --berangkat--> dalam_perjalanan --konfirmasi-tiba--> tiba --selesai--> selesai
```
1. **`berangkat`** — hanya dari `belum_berangkat` (409 `INVALID_STATE` bila tidak). Set
   `waktu_berangkat = NOW()` dan `status = dalam_perjalanan`; SPJ ikut → `dalam_perjalanan`.
   Supir lain menerima 403. Notifikasi admin: "Truk berangkat".
2. **`konfirmasi-tiba`** — hanya dari `dalam_perjalanan` (409 bila masih `belum_berangkat`,
   sehingga keberangkatan tidak bisa dilewati). Set `waktu_tiba`, `jumlah_diterima`, SPJ → `tiba`.

**Aturan SELESAI pengiriman:**
1. Wajib ada `jumlah_diterima` DAN min. satu bukti upload (surat jalan / tanda terima) — kalau tidak, kembali 400 `BUKTI_REQUIRED`.
2. `completed_at = NOW()`; update SPJ → `selesai`; permintaan terkait → `selesai`.

---

## 6. Monitoring, Laporan, Peta, Notifikasi

### 6.1 Monitoring
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/monitoring/distribusi` | admin, pimpinan |
| GET | `/api/monitoring/armada` | admin, pimpinan |
| GET | `/api/monitoring/tangki` (alias monitoring-stok) | admin, pimpinan |

`/monitoring/distribusi`: perbandingan volume terjadwal vs terkirim per status, tren harian 7 hari terakhir (hanya hari berdata — bukan 7 batang wajib, karena hari tanpa SPJ memang tidak punya volume).
`/monitoring/armada`: per truk: total SPJ, volume kirim, status kini.

### 6.2 Laporan
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/laporan/persediaan?tanggal_awal=&tanggal_akhir=` | admin, pimpinan |
| GET | `/api/laporan/pembelian?...` | admin, pimpinan |
| GET | `/api/laporan/penjualan?...` | admin, pimpinan |
| GET | `/api/laporan/distribusi?...` | admin, pimpinan |
| GET | `/api/laporan/rekap?tipe=persediaan|pembelian|penjualan|distribusi&...` | admin, pimpinan |

Masing-masing return `{ ringkasan, data: [ { ...kolom laporan } ], total }`.

`/laporan/rekap` mengembalikan **hanya ringkasan** (tanpa baris data) untuk satu tipe laporan:
```json
{ "tipe": "distribusi", "periode": { "awal": "...", "akhir": "..." },
  "ringkasan": { "...metrik agregat sesuai tipe..." } }
```
`tipe` di luar keempat nilai di atas → 400 `VALIDATION`.

### 6.3 Peta Monitoring Truk
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/peta/truk` | admin, pimpinan |

Pengiriman `dalam_perjalanan` & `tiba`; posisi truk = koordinat lokasi tujuan. Respons:
```json
{
  "data": [ { "id", "status", "waktu_berangkat", "waktu_tiba", "spj_id", "spj_nomor",
              "tanggal_pengiriman", "jam_mulai", "estimasi_hari", "estimasi_jam", "jumlah_perintah",
              "truk_id", "kode_truk", "truk_plat", "supir", "customer", "lokasi",
              "latitude", "longitude", "jenis_solar" } ],
  "total": 1
}
```
Hanya pengiriman yang lokasi tujuannya memiliki koordinat (`lokasi_customer.latitude/longitude`).

### 6.4 Notifikasi
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/notifications` (punya user login, unread dulu) | Semua |
| PUT | `/api/notifications/:id/read` | Semua |
| PUT | `/api/notifications/read-all` | Semua |
| DELETE | `/api/notifications/:id` | Semua |

---

## 7. Upload
| Method | Endpoint | Deskripsi |
|---|---|---|
| POST | `/api/upload` | Multipart `file` → `{ url }`; simpan di `uploads/`; whitelist: jpg/png/pdf, max 5MB |
| GET | `/uploads/:file` | Static serve file upload |

---

## 7b. Sistem (Settings, Hak Akses, Audit, Backup)

### Settings
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/settings` | Semua (login) |
| PUT | `/api/settings` (upsert beberapa key) | super_admin |

Key yang boleh diubah: `nama_perusahaan`, `alamat_perusahaan`, `telepon_perusahaan`, `npwp_perusahaan`, `panjang_password_min`, `prefix_spj`, `prefix_req`, `prefix_pn`, `notif_stok_min`, `notif_permintaan`, `notif_jadwal`. Nilai non-string diabaikan. Setiap perubahan dicatat ke `audit_log` dengan `tipe = 'sistem'`.

### Hak Akses (role_permissions)
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/access` (seluruh matriks) | super_admin |
| GET | `/api/access/my` (hak akses role sendiri, untuk filter menu/tombol) | Semua |
| PUT | `/api/access` body `{ role, items[] }` (upsert per role) | super_admin |

`items[]`: `{ menu_key, can_view, can_add, can_edit, can_delete, can_print }`. Gate di backend memakai **OR**: bila route memakai beberapa `menu_key`, aksi diizinkan jika **salah satu** key mengizinkan (agar menolak satu menu tidak memutus route lintas-peran). `role` yang valid: `admin`, `pimpinan`, `kapten`, `jetty`, `supir` — `super_admin` sengaja tidak dapat diatur. Setiap perubahan dicatat ke `audit_log` dengan `tipe = 'akses'`.

### Log Aktivitas (Audit)
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/audit` (+ filter `?tipe=`, `?tanggal_awal=`, `?tanggal_akhir=`, `?search=`) | super_admin, pimpinan |
| POST | `/api/audit/laporan` body `{ nama, filter? }` (catat aksi cetak/unduh laporan) | admin, pimpinan |

`tipe` yang dipakai: `login`, `master`, `transaksi`, `laporan`, `akses`, `sistem`. Admin operasional **tidak** dapat membaca log.

### Backup
| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/backup` (daftar file) | super_admin |
| POST | `/api/backup` (buat backup sekarang — `pg_dump`, fallback JSON) | super_admin |
| GET | `/api/backup/download/:file` (unduh) | super_admin |

Backup tersimpan di `backend/backups/`. `POST` → `201 { file, ukuran, tipe, waktu }`.

---

## 8. Kode Status & Enum (untuk Badge UI)

| Context | Nilai → Label web |
|---|---|
| penerimaan | `menunggu`→Menunggu · `dikonfirmasi`→Dikonfirmasi Kapten · `tervalidasi`→Valid (stok masuk) · `ditolak`→Ditolak |
| permintaan | `baru`→Baru · `stok_cukup`→Stok Cukup · `stok_kurang`→Stok Kurang · `diproses`→Diproses · `dijadwalkan`→Dijadwalkan · `selesai`→Selesai · `dibatalkan`→Dibatalkan |
| spj | `draft`→Draft · `dijadwalkan`→Dijadwalkan · `menunggu_loading`→Menunggu Loading · `loading`→Loading · `dalam_perjalanan`→Dalam Perjalanan · `tiba`→Tiba · `selesai`→Selesai · `dibatalkan`→Dibatalkan |
| loading | `menunggu`→Antri · `proses`→Proses · `selesai`→Selesai |
| pengiriman | `belum_berangkat`→Belum Berangkat · `dalam_perjalanan`→Dalam Perjalanan · `tiba`→Tiba · `selesai`→Selesai |
| tangki (stok) | `normal`→Normal · `waspada`→Waspada · `rendah`→Rendah · `kosong`→Kosong |
| truk | `tersedia`→Tersedia · `bertugas`→Bertugas · `istirahat`→Istirahat · `perbaikan`→Perbaikan |

---

## 9. Format Nomor Dokumen

Nomor dibuat otomatis oleh backend (huruf besar, urut, dijaga unik dengan cek + retry).

- Penerimaan: `PN-YYYY-MM-NNN` (contoh `PN-2026-09-002`, urut per bulan, 3 digit)
- Permintaan: `REQ-YYMM-NNN` (contoh `REQ-2610-001`, YYMM = tahun+bulan)
- SPJ: `SPJ-YYMM-NNN` (contoh `SPJ-2610-005`)

Prefix dapat diubah lewat `settings` (`prefix_pn`, `prefix_req`, `prefix_spj`).

## 10. Error Shape (konsisten)

```json
{ "error": "PESAN_UNIK_SINGKAT", "message": "Penjelasan untuk user (Bahasa Indonesia)", "details": [] }
```
HTTP status: `400` validasi, `401` unauthenticated, `403` forbidden, `404` not found, `409` conflict (mis. jadwal overlap / stok kurang), `422` business rule.