# Runbook Backup & Restore Database (SPPDS)

Dokumen ini menjelaskan prosedur backup/restore database SPPDS sesuai fitur yang sudah ada di aplikasi (Pengaturan Super Admin).

## 1. Ruang Lingkup
- Backup database PostgreSQL SPPDS (format SQL / custom `.dump`).
- Restore database **hanya dari file backup SQL (`.sql`)** melalui UI.
- Akses: **Super Admin**.

## 2. Prasyarat
### Akses & aplikasi
- Akun `super_admin` aktif.
- Backend SPPDS berjalan dan terhubung ke DB yang benar.

### Tools PostgreSQL (wajib untuk fitur backup/restore)
Pastikan tersedia di `PATH` server/PC yang menjalankan backend:
- `pg_dump` (untuk backup)
- `psql` (untuk restore SQL)
- `pg_restore` (opsional; untuk backup format custom)

Cek cepat (PowerShell):
```powershell
pg_dump --version
psql --version
pg_restore --version
```

### Konfigurasi DB
Backend membaca koneksi dari `sppds/backend/.env`:
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`

## 3. Lokasi File Backup
- Folder backup: `sppds/backend/backups/`
- Penamaan umum: `spds-YYYYMMDD-HHMMSS.sql` (atau `.dump` untuk custom)
- Backup pra-restore otomatis (saat restore via UI): `spds-pre-restore-*.sql`

Catatan: folder `backups/` berisi data sensitif (dump DB). Batasi akses OS/user.

## 4. Prosedur Backup Manual (via UI)
1. Login sebagai **Super Admin**.
2. Buka menu **Pengaturan** > bagian **Backup Database**.
3. Klik **Buat backup**.
4. Pastikan muncul notifikasi sukses dan file baru ada di daftar.
5. (Disarankan) unduh file backup ke media aman (storage terpisah).

### Kapan perlu backup manual
- Sebelum restore database.
- Sebelum update/deploy besar.
- Sebelum perubahan data massal/import besar.
- Sesuai jadwal operasional (minimal harian; sesuaikan kebutuhan).

## 5. Prosedur Restore (via UI) ? SQL saja
> **PERINGATAN:** Restore menimpa data database saat ini. Lakukan saat jam rendah trafik dan pastikan user tidak sedang transaksi.

### Langkah
1. Login sebagai **Super Admin**.
2. Buka **Pengaturan** > **Backup Database**.
3. (Wajib disarankan) klik **Buat backup** dulu sebagai cadangan kondisi terbaru.
4. Pada file backup `.sql` yang akan dipulihkan, klik **Restore**.
5. Ketik konfirmasi persis: `RESTORE`.
6. Klik **Restore sekarang**.
7. Tunggu proses selesai (sistem membuat backup pra-restore otomatis lalu menjalankan restore).

### Perilaku sistem saat restore
- Hanya menerima file `.sql`.
- Membuat backup pra-restore otomatis (`spds-pre-restore-*.sql`) sebelum restore.
- Menjalankan restore via `psql`.
- Mencatat audit log aksi backup/restore.

## 6. Prosedur Backup/Restore Manual (CLI) ? darurat/opsional
Jalankan di server/PC yang punya akses DB.

### Backup manual (SQL)
```powershell
cd "D:\PROJEK MITRA\Program\sppds\backend"
$env:PGPASSWORD = "<DB_PASSWORD>"
pg_dump -h <DB_HOST> -p <DB_PORT> -U <DB_USER> -d <DB_NAME> --no-owner --no-privileges -f ".\backups\manual-backup.sql"
Remove-Item Env:\PGPASSWORD
```

### Restore manual (SQL)
> Hentikan/pause penggunaan aplikasi dulu jika memungkinkan.

```powershell
cd "D:\PROJEK MITRA\Program\sppds\backend"
$env:PGPASSWORD = "<DB_PASSWORD>"
psql -h <DB_HOST> -p <DB_PORT> -U <DB_USER> -d <DB_NAME> -v ON_ERROR_STOP=1 -f ".\backups\<nama-file>.sql"
Remove-Item Env:\PGPASSWORD
```

Catatan: restore manual tidak otomatis membuat backup pra-restore. Buat backup dulu secara manual.

## 7. Verifikasi Pasca-Restore
Lakukan segera setelah restore:
1. Login sebagai Super Admin/Admin.
2. Cek halaman utama/dashboard terbuka normal.
3. Cek data kritis:
   - Master data (users, customer, jetty/tangki, armada)
   - Transaksi terbaru (permintaan/SPJ/loading/pengiriman/penerimaan)
   - Pengaturan sistem
4. Cek jumlah record kunci (contoh): users, permintaan, spj, penerimaan.
5. Uji 1 alur ringan (mis. buka detail SPJ/penerimaan) untuk memastikan relasi data aman.
6. Cek audit trail untuk event restore/backup.

Jika ada masalah:
- Gunakan file `spds-pre-restore-*.sql` terbaru untuk rollback ke kondisi sebelum restore.

## 8. Troubleshooting
- **`pg_dump/psql/pg_restore` tidak ditemukan**: install PostgreSQL client tools dan tambahkan ke PATH, lalu restart backend.
- **Restore gagal**: cek pesan error UI/log backend; pastikan file `.sql` valid dan cocok untuk DB SPPDS.
- **Aplikasi error setelah restore**: pastikan schema/app version cocok dengan dump; cek migrasi yang belum diterapkan.
- **Backup tidak muncul**: cek permission folder `sppds/backend/backups/` dan disk space.

## 9. Keamanan & Kontrol
- Batasi akses restore hanya ke Super Admin (sudah dibatasi di backend/UI).
- Simpan backup di lokasi aman terenkripsi (di luar mesin yang sama jika memungkinkan).
- Jangan kirim file backup via channel publik.
- Uji restore berkala di environment uji (disarankan) untuk memastikan backup benar-benar bisa dipulihkan.

## 10. Batasan Saat Ini
- Restore via UI mendukung **file SQL saja** (`.sql`).
- Belum ada penjadwalan backup otomatis dari UI (backup manual).
- Belum ada enkripsi backup otomatis.
- Verifikasi integritas backup otomatis (restore test) belum tersedia.
