# Release / Deploy Checklist (SPPDS)

Checklist singkat sebelum deploy/update produksi.

## 1) Persiapan
- [ ] Pastikan backup terbaru tersedia (dan bisa diunduh).
- [ ] Konfirmasi window deploy (hindari jam operasi sibuk).
- [ ] Pastikan `.env` produksi lengkap (lihat `backend/.env.example`).

## 2) Kode & Build
- [ ] Pull/update kode sesuai versi yang akan dirilis.
- [ ] Jalankan check gabungan dari folder `sppds`:
  - `npm run check`
  - (menjalankan backend syntax+unit test, lalu build web)

## 3) Migrasi Database
- [ ] Review file migrasi di `backend/db/` yang belum diterapkan.
- [ ] Jalankan migrasi yang diperlukan (manual, sesuai urutan).
- [ ] Verifikasi tabel/kolom baru (contoh: `user_sessions`, `password_reset_tokens`, `push_subscriptions`).

## 4) Konfigurasi Environment (Produksi)
- [ ] `JWT_SECRET` kuat dan rahasia.
- [ ] `ALLOW_LEGACY_JWT_WITHOUT_JTI=false` (setelah masa transisi).
- [ ] `APP_URL` mengarah ke URL produksi yang benar (HTTPS).
- [ ] SMTP diset jika fitur email aktif (forgot password / approval akun).
- [ ] VAPID diset jika Web Push aktif.
- [ ] `NODE_ENV=production` (jika dipakai).

## 5) Restart & Smoke Test
- [ ] Restart backend.
- [ ] Cek endpoint:
  - `GET /api/health` => status ok
  - `GET /api/ready` => status ready (DB siap)
- [ ] Login Super Admin berhasil.
- [ ] Buka Dashboard Super Admin (cek kartu peringatan konfigurasi).
- [ ] Buka Pengaturan > Kesehatan Sistem (DB/SMTP/Push/APP_URL/backup).
- [ ] Tes SMTP (jika SMTP aktif) dan Tes Push (jika VAPID aktif).
- [ ] Cek 1 alur transaksi utama (mis. permintaan/SPJ/loading/pengiriman sesuai role).
- [ ] Cek notifikasi in-app terbaca.

## 6) Pasca Deploy
- [ ] Pantau log error backend (perhatikan `x-request-id` pada respons error).
- [ ] Pastikan backup pasca-deploy bisa dibuat.
- [ ] Catat versi/commit yang dideploy dan hasil smoke test.

## Catatan Operasional
- Backup/restore dan cleanup bersifat sensitif: gunakan konfirmasi manual.
- Cleanup audit log minimal 30 hari dan tetap mencatat aksi cleanup ke audit.
- Web Push butuh HTTPS/origin valid di produksi.
