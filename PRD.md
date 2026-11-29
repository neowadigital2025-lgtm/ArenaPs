# Product Requirements Document (PRD) — ArenaPs

## 1. Informasi Proyek
- **Nama Produk:** ArenaPs (Sistem Manajemen Rental PlayStation & Kasir)
- **Versi Dokumen:** 1.0
- **Arsitektur Sistem:** Decoupled Web Application (Backend REST API + Frontend SPA)
- **Tech Stack:**
  - **Backend:** Laravel (REST API + Laravel Sanctum Token Auth)
  - **Frontend:** React.js
  - **Database:** MySQL / MariaDB
- **Target Pengguna:** Administrator (Pemilik/Pengelola) dan Petugas Staf (Kasir/Operator)

---

## 2. Latar Belakang & Tujuan Produk
ArenaPs adalah aplikasi berbasis web untuk mengelola operasional harian tempat rental PlayStation secara terstruktur dan akurat. Sistem ini menggantikan pencatatan manual dengan mengintegrasikan manajemen ruangan, pemantauan status unit konsol secara *real-time*, perhitungan tagihan sewa (*billing*), pencatatan pesanan makanan/minuman (kantin), serta laporan keuangan bagi Administrator.

---

## 3. Peran Pengguna & Hak Akses (Role-Based Access Control)

| Peran | Mekanisme Login | Hak Akses & Tanggung Jawab |
| :--- | :--- | :--- |
| **Admin** | Akun bawaan sistem (tanpa halaman registrasi publik), masuk melalui pintu login tunggal menggunakan password. | - Mengelola akun Petugas Staf (tambah, ubah, nonaktifkan).<br>- Mengelola master data Ruangan (Reguler & VIP) beserta batas kapasitas unit.<br>- Mengelola Jenis Konsol & tarif per jam (`PS4 Reguler`, `PS4 VIP`, `PS5 Reguler`, `PS5 VIP`).<br>- Mengelola Unit Konsol yang terikat pada masing-masing ruangan.<br>- Mengelola menu & stok Produk Tambahan (F&B).<br>- Melihat laporan pemasukan dan riwayat transaksi keseluruhan. |
| **Petugas Staf** | Masuk melalui halaman login tunggal yang sama menggunakan kredensial yang dibuatkan Admin. | - Melihat denah ruangan dan status ketersediaan unit konsol.<br>- Memulai sesi sewa PS (*check-in* pelanggan).<br>- Menambahkan pesanan makanan/minuman ke dalam sesi sewa yang sedang berjalan.<br>- Menghentikan sesi sewa (*check-out*), menghitung total tagihan gabungan, dan memproses pembayaran. |

---

## 4. Aturan Bisnis & Spesifikasi Fungsional

### 4.1. Autentikasi & Otorisasi (Satu Pintu)
- Sistem **tidak menyediakan halaman pendaftaran publik (`/register`)**.
- Halaman login disatukan untuk Admin dan Petugas Staf (`/api/login`).
- Setelah autentikasi berhasil, backend mengeluarkan **Bearer Token (Sanctum)** beserta informasi `role`, lalu frontend React mengarahkan pengguna ke dasbor masing-masing (`/admin/...` atau `/staf/...`).
- Seluruh endpoint dilindungi middleware `auth:sanctum` dan pembatasan peran `role:admin` atau `role:staf,admin`.

### 4.2. Manajemen Ruangan & Unit Konsol (Aturan Kapasitas Ketat)
- Penamaan ruangan menggunakan **angka Romawi**:
  - **Ruangan Reguler:** 2 ruangan (`Ruangan I`, `Ruangan II`), masing-masing berkapasitas **maksimal 4 unit konsol**.
  - **Ruangan VIP:** 8 ruangan privat (`VIP I` hingga `VIP VIII`), masing-masing berkapasitas **maksimal 1 unit konsol**.
- **Ketergantungan Unit terhadap Ruangan:**
  - Unit konsol **tidak dapat ditambahkan** apabila data ruangan belum tersedia.
  - Setiap unit wajib terikat pada satu `ruangan_id` dan satu `jenis_konsol_id`.
  - Sistem menolak penambahan unit baru apabila jumlah unit pada ruangan tersebut telah mencapai nilai `kapasitas_unit`.
  - Ruangan dan jenis konsol tidak dapat dihapus (`ON DELETE RESTRICT`) selama masih memiliki unit konsol yang terhubung.
- **Soft Delete (`is_active`):** Unit konsol yang sudah pernah digunakan dalam transaksi dinonaktifkan melalui flag `is_active = false` agar riwayat laporan transaksi lama tetap utuh.

### 4.3. Operasional Billing & Transaksi Sewa (Kasir Staf)
1. **Denah Status Unit (`GET /api/staf/denah-unit`):** Menampilkan seluruh ruangan beserta unit di dalamnya dengan status `tersedia`, `dipakai`, atau `perbaikan`.
2. **Mulai Sewa (`POST /api/staf/transaksi/mulai`):**
   - Staf memilih unit berstatus `tersedia` dan menginput nama pelanggan (default: `Umum`).
   - Sistem menghasilkan `kode_transaksi` unik, mencatat `waktu_mulai`, mencatat `user_id` staf yang bertugas, dan otomatis mengubah status unit menjadi `dipakai`.
3. **Pesanan Produk Tambahan (`POST /api/staf/transaksi/{id}/tambah-pesanan`):**
   - Selama sesi bermain berlangsung, staf dapat menambahkan produk kantin ke tagihan transaksi aktif.
   - Sistem menyimpan rincian ke tabel `detail_pesanan` (mengunci `harga_satuan` saat transaksi terjadi dan menghitung `subtotal`) serta mengurangi `stok` pada tabel `produk_tambahan`.
4. **Selesai Sewa & Pembayaran (`POST /api/staf/transaksi/{id}/selesai`):**
   - Sistem mencatat `waktu_selesai`, menghitung `durasi_menit` dan `biaya_sewa_ps` berdasarkan `harga_per_jam` jenis konsol.
   - `total_bayar` dihitung dari gabungan `biaya_sewa_ps` + total seluruh `subtotal` pada `detail_pesanan`.
   - Status pembayaran diperbarui menjadi `lunas` dan status unit konsol dikembalikan menjadi `tersedia`.

### 4.4. Laporan Keuangan (Admin)
- Admin dapat memantau total pemasukan harian/bulanan (`GET /api/admin/laporan/pemasukan`) dan menelusuri riwayat transaksi lengkap beserta rincian pesanan tambahan (`GET /api/admin/laporan/transaksi`).

---

## 5. Skema Database (Entity Relationship)

Sistem menggunakan **7 tabel utama** pada MySQL/MariaDB:

1. **`users`:** `id`, `name`, `username` (unique), `email` (nullable), `password`, `role` (`admin` | `staf`), `timestamps`.
2. **`ruangan`:** `id`, `nama_ruangan`, `tipe_ruangan` (`reguler` | `vip`), `kapasitas_unit`, `timestamps`.
3. **`jenis_konsol`:** `id`, `nama_jenis`, `harga_per_jam`, `timestamps`.
4. **`unit_konsol`:** `id`, `ruangan_id` (FK), `jenis_konsol_id` (FK), `nama_unit`, `status` (`tersedia` | `dipakai` | `perbaikan`), `is_active` (boolean), `timestamps`.
5. **`produk_tambahan`:** `id`, `nama_produk`, `harga`, `stok`, `timestamps`.
6. **`transaksi_sewa`:** `id`, `kode_transaksi` (unique), `user_id` (FK), `unit_konsol_id` (FK), `nama_pelanggan`, `waktu_mulai`, `waktu_selesai`, `durasi_menit`, `biaya_sewa_ps`, `total_bayar`, `status_pembayaran` (`belum_bayar` | `lunas`), `timestamps`.
7. **`detail_pesanan`:** `id`, `transaksi_sewa_id` (FK, cascade delete), `produk_id` (FK), `qty`, `harga_satuan`, `subtotal`, `timestamps`.

---

## 6. Spesifikasi API Endpoints (`routes/api.php`)

### Public
- `POST /api/login` — Autentikasi pengguna dan menghasilkan token Sanctum.

### Authenticated (`auth:sanctum`)
- `POST /api/logout` — Menghapus token aktif pengguna.
- `GET /api/me` — Mengambil data profil dan peran pengguna saat ini.

### Admin (`role:admin`)
- `GET, POST, PUT, DELETE /api/admin/staf` — CRUD akun petugas staf.
- `GET, POST, PUT, DELETE /api/admin/ruangan` — CRUD ruangan dan kapasitas.
- `GET, POST, PUT, DELETE /api/admin/jenis-konsol` — CRUD jenis konsol dan tarif.
- `GET, POST, PUT, DELETE /api/admin/unit-konsol` — CRUD unit konsol dengan validasi kapasitas ruangan.
- `GET, POST, PUT, DELETE /api/admin/produk` — CRUD menu makanan/minuman dan stok.
- `GET /api/admin/laporan/pemasukan` — Ringkasan pendapatan sewa dan kantin.
- `GET /api/admin/laporan/transaksi` — Daftar riwayat transaksi lengkap.

### Petugas Staf & Admin (`role:staf,admin`)
- `GET /api/staf/denah-unit` — Data ruangan dan status seluruh unit konsol.
- `POST /api/staf/transaksi/mulai` — Membuka sesi transaksi sewa baru.
- `POST /api/staf/transaksi/{id}/tambah-pesanan` — Menambahkan item kantin ke transaksi berjalan.
- `POST /api/staf/transaksi/{id}/selesai` — Menyelesaikan sesi sewa dan menghitung total tagihan.
- `GET /api/staf/transaksi/aktif` — Daftar sesi sewa yang sedang berjalan.
- `GET /api/staf/transaksi/{id}` — Detail transaksi beserta rincian pesanan tambahan.

---

## 7. Kebutuhan Non-Fungsional & Keamanan
- **Keamanan Password:** Seluruh password wajib di-hash menggunakan `Hash::make()` (Bcrypt).
- **CORS Policy:** Konfigurasi `config/cors.php` diizinkan untuk origin aplikasi frontend React pada jalur `/api/*`.
- **Integritas Transaksi:** Proses check-in, penambahan pesanan (pengurangan stok), dan check-out wajib dibungkus dalam `DB::transaction()` agar tidak terjadi inkonsistensi data apabila terjadi kegagalan sistem di tengah proses.
