# SPPDS — Sistem Pengelolaan Persediaan & Distribusi Solar

Sistem terintegrasi untuk mengelola penerimaan solar, persediaan tangki, permintaan pelanggan, SPJ, loading, pengiriman, monitoring, dan pelaporan.

## Struktur

```
spds/
├── backend/    # Node.js + Express REST API (PostgreSQL)
├── web/        # React + Vite — seluruh role (Super Admin, Admin, Pimpinan, Kapten, Jetty, Supir)
├── uploads/    # File bukti pembelian & surat jalan
└── README.md
```

> Aplikasi mobile Flutter direncanakan menyusul; saat ini **seluruh role sudah berjalan di Web**.

## Tech Stack

| Layer    | Teknologi                         |
|----------|-----------------------------------|
| Backend  | Node.js, Express, PostgreSQL 15   |
| Web      | React 18, Vite, Leaflet + MarkerCluster |
| Auth     | JWT (Bearer token)                |

## Quick Start

### 1. Backend
```bash
cd backend
cp .env.example .env   # sesuaikan koneksi PostgreSQL (db: spds, port 5432)
npm install
npm run db:migrate     # jalankan backend/db/schema.sql
npm run db:seed        # jalankan backend/db/seed.sql + seed-transaksi.sql
npm run dev            # API di http://localhost:3000
```

> **Database yang sudah berjalan** (bukan instalasi baru): cukup tambahkan peran `super_admin`
> dengan `psql -U postgres -d spds -f backend/db/migrate-super-admin.sql`, lalu buat akunnya:
> `npm run create-super-admin`. Skrip menanyakan username, nama, dan kata sandi (ketikan sandi tidak ditampilkan).
> Akun ini **tidak** dibuat oleh seed.

### 2. Web
```bash
cd web
npm install
npm run dev            # Vite di http://localhost:5173 (proxy /api ke :3000)
```

## Cara Akses

Ada dua mode, keduanya memakai port yang berbeda:

### Mode Pengembangan (Vite)
```bash
cd web
npm run dev            # http://localhost:5173
```
Cocok untuk mengubah kode — hot reload langsung aktif. Frontend mem-proxy `/api` ke backend di `:3000`.

### Mode Produksi (disajikan backend, satu port)
Backend menyajikan hasil `vite build` dari `web/dist`, jadi frontend dan API berada di **satu port (3000)**.

```bash
cd web
npm run build          # hasilnya: web/dist

cd ../backend
npm start              # API + frontend di http://localhost:3000
```

Catatan:
- Backend hanya menyajikan `web/dist` **jika folder itu ada**. Jika belum di-build, backend tetap jalan sebagai API murni dan mencetak peringatan di log.
- Setelah mengubah kode frontend, jalankan ulang `npm run build` agar perubahan tampil.
- Aset hasil build sudah di-hash nama filenya dan di-cache `immutable` 1 tahun; `index.html` selalu `no-cache`, jadi update tidak perlu hard-refresh.

### Akses dari HP (satu Wi-Fi)
HP dan PC harus berada di **jaringan Wi-Fi yang sama**. Cari IP PC (mis. `10.60.1.129`), lalu buka di browser HP:

| Mode           | URL di HP                        |
|----------------|----------------------------------|
| Produksi       | `http://<IP-PC>:3000` **(disarankan)** |
| Pengembangan   | `http://<IP-PC>:5173` (jalankan `npx vite --host`) |

Untuk mode produksi cukup `npm start` — tidak perlu menjalankan Vite, jadi lebih cepat dan hanya satu proses yang perlu hidup.

> **CSP:** helmet sudah dikonfigurasi tanpa `upgrade-insecure-requests` dan tanpa HSTS — keduanya akan merusak akses `http://` polos via IP LAN. Jangan dikembalikan ke `helmet()` default selama server masih dilayani lewat HTTP tanpa TLS.

### Bila browser menampilkan "This site can't be reached"

Ini **bukan** masalah database — artinya browser tidak berhasil menyambung ke server. Periksa berurutan:

1. **Server hidup?**
   ```bash
   curl http://localhost:3000/api/health
   # harus menjawab: {"status":"ok",...}
   ```
   Bila gagal, jalankan backend (`cd backend; npm start`) dan lihat pesan galatnya.

2. **Jangan biarkan proses ikut mati saat terminal ditutup.**
   `npm start` yang dijalankan di terminal akan **mati** begitu jendela terminal ditutup, sehingga situs mendadak tak bisa diakses. Untuk pemakaian sehari-hari jalankan tanpa jendela:
   ```powershell
   cd backend
   Start-Process node -ArgumentList 'src/index.js' -WorkingDirectory (Get-Location).Path `
     -RedirectStandardOutput server.log -RedirectStandardError server.err.log -WindowStyle Hidden
   ```
   Log tersimpan di `backend/server.log` dan `backend/server.err.log`.

3. **`localhost` vs `127.0.0.1` (penyebab yang paling sering).**
   Windows menyelesaikan nama `localhost` ke IPv6 (`::1`) lebih dulu. Bila server hanya terikat ke IPv4 (`0.0.0.0`), Chrome gagal lalu menampilkan "This site can't be reached", walau `127.0.0.1` normal.
   Server kini terikat ke `::` (**dual-stack**: IPv4 + IPv6) sehingga `localhost`, `127.0.0.1`, dan `[::1]` semuanya jalan, dan akses LAN dari HP tetap berfungsi.
   > Jangan mengubah `HOST` default di `backend/src/index.js` kembali ke `0.0.0.0` — itu mematikan jalur IPv6 dan mengembalikan galat ini.

4. **Port 3000 bentrok.** Bila `EADDRINUSE`, hentikan proses lama:
   ```powershell
   Get-NetTCPConnection -LocalPort 3000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
   ```

## Akun Demo (password semua: `password123`)

| Username       | Role           | Menu di web                      |
|----------------|----------------|----------------------------------|
| `superadmin`   | Super Admin    | Master, Pengguna, Log Aktivitas, Pengaturan sistem |
| `admin`        | Admin Kantor   | Persediaan, Distribusi, Monitoring, Laporan |
| `pimpinan`     | Pimpinan       | Monitoring & Laporan             |
| `kapten.surya` | Kapten Kapal   | Tugas Penerimaan, Riwayat        |
| `jetty.andi`   | Petugas Jetty  | Antrian Loading, Riwayat         |
| `supir.herman` | Supir Truk     | Tugas Pengiriman, Riwayat        |
| `supir.dedi`   | Supir Truk     | Tugas Pengiriman, Riwayat        |

> Baris `superadmin` bukan akun demo: sandinya Anda tentukan sendiri lewat `npm run create-super-admin`.

## Aturan Bisnis Utama

- **Stok berubah hanya saat penerimaan divalidasi (+)** dan **loading selesai (−)**.
- **1 SPJ = 1 truk + 1 supir** (kernet opsional) untuk 1 pengiriman.
- **Jadwal truk tidak boleh tumpang tindih** (`409 SCHEDULE_OVERLAP`).
- **Pengiriman tidak selesai tanpa bukti** (surat jalan / tanda terima wajib ada).
