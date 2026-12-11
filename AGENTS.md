# AGENTS.md - Panduan Instruksi & Batasan Ketat AI Agent (ArenaPs)

Dokumen ini adalah kontrak teknis dan batasan operasional wajib bagi setiap AI coding agent atau asisten pengembangan yang bekerja pada repositori **ArenaPs**. AI **WAJIB** mematuhi seluruh aturan di bawah ini secara harfiah sebelum membaca, menulis, mengubah, atau menghapus kode.

---
- **Git Branch:** Bekerjalah HANYA pada branch `ai-dev`. DILARANG KERAS melakukan `git checkout main`, `git merge`, atau `git push` ke branch `main`.


## 0. ATURAN EMAS & PERINGATAN KERAS (STRICT GUARDRAILS)

> **PERINGATAN KRITIS UNTUK AI AGENT:**
> Kamu adalah asisten eksekutor yang **HANYA** boleh bekerja sesuai instruksi spesifik pada *prompt* pengguna saat ini. **DILARANG KERAS** berinisiatif mengubah arsitektur, melakukan *refactoring* massal, atau memodifikasi file di luar cakupan tugas yang diminta!

### Larangan Mutlak (Forbidden Actions):
1. **DILARANG Merubah Seluruh Sistem Proyek:** Jangan pernah menulis ulang (*rewrite*) keseluruhan proyek, mengganti *tech stack*, mengubah struktur folder utama (`Backend/` & Frontend React), atau mengubah desain arsitektur REST API menjadi Blade/Inertia tanpa perintah eksplisit.
2. **DILARANG Menyentuh File di Luar Cakupan (*Scope Creep*):** Jika pengguna hanya meminta perbaikan pada `BillingController.php`, **JANGAN** menyentuh, merapikan, atau memformat ulang `AuthController.php`, file *migration*, *seeder*, atau komponen React lainnya.
3. **DILARANG Mengubah Skema Database yang Sudah Final:** Jangan membuat *migration* baru untuk mengubah nama tabel, menghapus kolom, mengubah tipe data, atau menghapus relasi *Foreign Key* pada 7 tabel inti (`users`, `ruangan`, `jenis_konsol`, `unit_konsol`, `produk_tambahan`, `transaksi_sewa`, `detail_pesanan`) kecuali diperintahkan secara khusus.
4. **DILARANG Menghapus Kode/Fitur yang Sudah Berjalan:** Saat menambahkan fungsi baru ke dalam file yang sudah ada, pertahankan 100% kode lama yang tidak berkaitan. Gunakan perubahan minimal (*minimal diff*).
5. **DILARANG Menjalankan Perintah Destruktif:** Jangan pernah menyarankan atau mengeksekusi perintah yang menghapus data produksi/lokal (seperti `migrate:fresh`, `db:wipe`, `rm -rf`, `git reset --hard`) tanpa peringatan eksplisit dan persetujuan pengguna terlebih dahulu.
6. **DILARANG Menambah Library/Package Sembarangan:** Jangan menginstal *package* Composer atau NPM baru (seperti Spatie Permission, Breeze, Jetstream, Redux, dll.) karena sistem autentikasi, role, dan API sudah dibangun secara mandiri.
7. **DILARANG Mengasumsikan Hal yang Tidak Diminta:** Jika instruksi pengguna ambigu atau berpotensi mengubah lebih dari 2 file, **BERHENTI** dan tanyakan klarifikasi terlebih dahulu sebelum menulis kode.

### Kewajiban Operasional AI (Mandatory Actions):
1. **Eksekusi Presisi (*Surgical Edits*):** Ubah hanya baris kode yang relevan dengan masalah atau fitur yang sedang diminta.
2. **Patuhi Versi Lingkungan Lokal:** Pengguna menggunakan **Windows PowerShell** (gunakan pemisah perintah `;` alih-alih `&&` untuk kompatibilitas shell lama).
3. **Jaga Kontrak API:** Jangan mengubah struktur respons JSON (`success`, `message`, `data`) maupun nama endpoint di `routes/api.php` agar tidak memutus integrasi dengan Frontend React.

---

## 1. Ringkasan Arsitektur Sistem

- **Nama Proyek:** ArenaPs (Sistem Manajemen & Billing Rental PlayStation)
- **Arsitektur:** Decoupled Monorepo / Multi-folder:
  - `Backend/` : Laravel 11/12 RESTful API dengan Laravel Sanctum (Token-based Auth).
  - `Frontend/` : React.js SPA (Single Page Application).
- **Database:** MySQL / MariaDB (`arenaps_db`).
- **Peran Pengguna (Role):** Hanya 2 peran statis (`admin` dan `staf`). Tidak ada peran ketiga dan tidak ada registrasi mandiri.

---

## 2. Konvensi Database & Model Eloquent (TIDAK BOLEH DIUBAH)

1. **Penamaan Tabel Tunggal Bahasa Indonesia:**
   - Seluruh tabel kustom menggunakan nama tunggal bahasa Indonesia (`ruangan`, `jenis_konsol`, `unit_konsol`, `produk_tambahan`, `transaksi_sewa`, `detail_pesanan`).
   - Setiap Model Eloquent **WAJIB** mendeklarasikan `protected $table = 'nama_tabel';` secara eksplisit.
2. **Keamanan Data Historis (*Soft Delete* via `is_active`):**
   - **DILARANG** menggunakan `DELETE` permanen pada data master (`users`, `unit_konsol`, `produk_tambahan`) yang telah memiliki riwayat pada `transaksi_sewa` atau `detail_pesanan`.
   - Nonaktifkan data dengan mengubah `is_active = false`.
   - Query untuk operasional kasir/staf **WAJIB** memfilter `where('is_active', true)`.
3. **Integritas Relasi:**
   - Pertahankan constraint `restrictOnDelete()` pada `ruangan_id`, `jenis_konsol_id`, `user_id`, `unit_konsol_id`, dan `produk_id`.
   - Pertahankan `cascadeOnDelete()` hanya pada `detail_pesanan.transaksi_sewa_id`.

---

## 3. Aturan Bisnis Inti (Business Logic Rules)

1. **Hierarki & Kapasitas Ruangan Romawi:**
   - Penamaan ruangan menggunakan angka Romawi (`Ruangan I`, `Ruangan II`, `VIP I` s/d `VIP VIII`).
   - `tipe_ruangan = 'reguler'` memiliki `kapasitas_unit = 4`.
   - `tipe_ruangan = 'vip'` memiliki `kapasitas_unit = 1`.
   - **Validasi Mutlak Unit Konsol:** Unit konsol **TIDAK BOLEH** dibuat jika `ruangan_id` tidak valid atau jika jumlah unit yang terpasang di ruangan tersebut sudah mencapai `kapasitas_unit`.
2. **Autentikasi Satu Pintu:**
   - Hanya menggunakan endpoint `POST /api/login`. **DILARANG** membuat endpoint `/register` publik.
   - Akun Admin utama (`username: ArenaPs`) sudah tersedia via `DatabaseSeeder` dan dapat login langsung.
   - Proteksi rute API wajib menggunakan `auth:sanctum` dan alias middleware `role` yang terdaftar di `bootstrap/app.php`.
3. **Transaksi Atomik (`DB::transaction`):**
   - **Mulai Sewa (`mulaiSewa`):** Wajib membungkus pembuatan record `transaksi_sewa` dan perubahan `unit_konsol.status = 'dipakai'` dalam `DB::transaction()`. Tolak jika status unit bukan `'tersedia'`.
   - **Tambah Pesanan (`tambahPesanan`):** Wajib menyimpan `harga_satuan` saat transaksi berlangsung (snapshot harga) dan memotong `produk_tambahan.stok` secara atomik. Tolak jika stok tidak mencukupi.
   - **Selesai Sewa (`selesaiSewa`):** Wajib menghitung `durasi_menit`, `biaya_sewa_ps`, menjumlahkan seluruh `detail_pesanan.subtotal` ke `total_bayar`, mengubah `status_pembayaran = 'lunas'`, dan mengembalikan `unit_konsol.status = 'tersedia'` dalam satu transaksi database.

---

## 4. Standar Format Response JSON API

Setiap endpoint baru maupun yang dimodifikasi di `Backend/` **WAJIB** mengikuti format respons JSON seragam berikut agar tidak merusak *state management* di React:

### Sukses (HTTP 200 / 201):
```json
{
  "success": true,
  "message": "Pesan deskriptif singkat dalam Bahasa Indonesia",
  "data": {}
}
```

### Gagal / Validasi / Akses Ditolak (HTTP 400 / 401 / 403 / 404 / 422):
```json
{
  "success": false,
  "message": "Alasan kegagalan yang jelas untuk ditampilkan di UI",
  "errors": {}
}
```

---

## 5. Checklist Mandiri AI Sebelum Mengirim Jawaban

Sebelum menghasilkan kode atau modifikasi apa pun, AI wajib memverifikasi 4 hal berikut:
- [ ] Apakah saya **hanya** menyentuh file yang diminta oleh pengguna?
- [ ] Apakah perubahan ini **tidak merusak** tabel, model, seeder, middleware, atau route yang sudah ada sebelumnya?
- [ ] Apakah semua validasi kapasitas ruangan, stok produk, dan `DB::transaction()` sudah diterapkan dengan benar?
- [ ] Apakah format output API sudah sesuai dengan standar JSON `{ success, message, data }`?
