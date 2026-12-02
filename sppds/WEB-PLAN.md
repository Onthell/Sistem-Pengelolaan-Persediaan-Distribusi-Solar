# Web App — Peta Pengembangan

React + Vite. Dasar desain dari `design-reference/web` (47 halaman prototype HTML).

## Routes per Role

### `/login` — Login
- Halaman login terpusat, brand SPPDS
- Redirect sesuai role setelah login

### `/admin` (Admin Kantor)
| Route | Halaman | API |
|---|---|---|
| `/admin/dashboard` | Dashboard (KPI, stok tangki, aktivitas, permintaan terbaru, pengiriman berjalan) | dashboard summary |
| `/admin/jenis-solar` | Master Jenis Solar | master/jenis-solar |
| `/admin/supplier` | Master Supplier | master/suppliers |
| `/admin/jetty-tangki` | Master Jetty & Tangki | master/jetties, master/tangki |
| `/admin/customer` | Master Pelanggan & Lokasi | master/customers, master/lokasi-customer |
| `/admin/armada` | Master Truk, Supir & Kernet | master/truk, master/supir, master/kernet |
| `/admin/users` | Master Pengguna | master/users |
| `/admin/monitoring-stok` | Monitoring Stok | persediaan/monitoring-stok |
| `/admin/solar-masuk` | Solar Masuk (Penerimaan) | penerimaan |
| `/admin/mutasi-stok` | Distribusi Solar | persediaan/mutasi-stok |
| `/admin/permintaan` | Permintaan Solar | permintaan |
| `/admin/spj` | SPJ | spj |
| `/admin/jadwal` | Jadwal Pengiriman | spj (view jadwal) |
| `/admin/loading` | Monitoring Loading | loading |
| `/admin/pengiriman` | Pengiriman Berjalan | pengiriman |
| `/admin/monitoring-distribusi` | Monitoring Distribusi | laporan/distribusi |
| `/admin/monitoring-armada` | Monitoring Armada | laporan (armada) |
| `/admin/monitoring-tangki` | Monitoring Tangki | persediaan/monitoring-stok |
| `/admin/laporan` | Laporan (Pembelian, Penjualan, Persediaan, Distribusi) | laporan/* |
| `/admin/peta` | Peta Truk | pengiriman dalam_perjalanan & tiba (lat/lng tujuan) |
| `/admin/pengaturan` | Pengaturan | auth/me |

### `/pimpinan`
| Route | Halaman |
|---|---|
| `/pimpinan/dashboard` | Dashboard ringkas |
| `/pimpinan/monitoring-stok` | Monitoring Stok |
| `/pimpinan/monitoring-distribusi` | Monitoring Distribusi |
| `/pimpinan/monitoring-armada` | Monitoring Armada |
| `/pimpinan/monitoring-tangki` | Monitoring Tangki |
| `/pimpinan/laporan` | Laporan |
| `/pimpinan/peta` | Peta |
| `/pimpinan/pengaturan` | Pengaturan |

### `/kapten`
| Route | Halaman |
|---|---|
| `/kapten/dashboard` | Dashboard |
| `/kapten/tugas` | Penerimaan Tugas |
| `/kapten/riwayat` | Riwayat Penerimaan |
| `/kapten/pengaturan` | Pengaturan |

## Komponen Inti
- `AppShell` → Sidebar (per role) + Topbar (breadcrumb, notif, avatar)
- `DataTable` → tabel + pagination + search
- `Modal` + `Form` → CRUD
- `TankCard` → status tangki dengan progress bar
- `KpiCard` → metrik dashboard
- `Badge` → status (normal/waspada/rendah, menunggu/loading/selesai, dst)

## Alur Utama yang Harus Jalan End-to-End
1. Admin login → buat permintaan customer → buat SPJ
2. Admin assign truk/supir/kernet ke SPJ → cek jadwal tidak overlap
3. Jetty loading → stok tangki berkurang → mutasi tercatat
4. Supir pengiriman → konfirmasi berangkat/tiba/selesai → upload bukti
5. Monitoring & laporan menampilkan data real dari DB

## API Base
`http://localhost:3000/api` (vite proxy `/api`)