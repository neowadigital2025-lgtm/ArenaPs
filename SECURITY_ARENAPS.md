# Panduan & Checklist Keamanan Web — Sistem Informasi Rental PS (ArenaPs)

Dokumen ini disusun sebagai standar pengecekan keamanan (*security checklist*) dan panduan praktik terbaik untuk aplikasi web **ArenaPs** (Frontend React + Backend API).

---

## 1. Keamanan Autentikasi & Halaman Login

### A. Validasi Tab Role (Staf vs Admin)
* Halaman login mengirim role yang dipilih dan backend menolak jika tidak cocok dengan role akun.

### B. Proteksi Brute Force (*Rate Limiting*)
* Login membatasi lima percobaan gagal per menit berdasarkan IP dan email, lalu mengembalikan HTTP `429 Too Many Requests`.

### C. Pesan Error Generik (*Anti User Enumeration*)
* Gunakan pesan error yang seragam saat kredensial salah, misalnya: `"Email atau kata sandi tidak sesuai."`
* Hindari membedakan pesan antara `"Email tidak terdaftar"` dan `"Password salah"` agar pihak luar tidak dapat menebak daftar email petugas/admin yang aktif.

### D. Kebijakan Kata Sandi (*Password Policy*)
* Minimal 8 karakter dengan kombinasi huruf besar, huruf kecil, dan angka.
* Di sisi database/backend, kata sandi **wajib** di-hash menggunakan algoritma kuat seperti **Bcrypt** atau **Argon2** (dilarang keras menyimpan plain-text atau MD5/SHA1).

---

## 2. Manajemen Sesi, Token & Otorisasi (RBAC)

### A. Penyimpanan Token Autentikasi
* SPA menggunakan sesi Sanctum melalui cookie `HttpOnly`, bukan menyimpan bearer token di `localStorage`.
* Sesi idle berakhir setelah 120 menit. Personal access token lama dibatasi masa berlakunya menjadi 12 jam.
* Saat produksi, gunakan HTTPS, aktifkan `SESSION_SECURE_COOKIE`, dan sesuaikan `SESSION_DOMAIN`, `SANCTUM_STATEFUL_DOMAINS`, serta `CORS_ALLOWED_ORIGINS` dengan domain frontend/API.

### B. Proteksi Rute Frontend (*Protected Routes*)
* Pastikan halaman `/admin/dashboard` dan `/staf/dashboard` dibungkus oleh komponen pengecek autentikasi.
* Jika pengguna belum login atau token sudah kedaluwarsa (`401 Unauthorized`), arahkan otomatis kembali ke halaman `/login`.
* Jika akun berstatus `staf` mencoba mengetik URL `/admin/dashboard` secara manual di browser, sistem harus mengalihkan ke `/staf/dashboard` atau menampilkan halaman `403 Forbidden`.

### C. Otorisasi Sisi Backend (*Role-Based Access Control*)
* **Aturan Utama:** Jangan pernah mempercayai validasi dari sisi React saja.
* Setiap endpoint API khusus Admin (seperti pengaturan tarif sewa PS, kelola akun staf, hapus riwayat transaksi, atau laporan keuangan) wajib dilindungi oleh *middleware* pengecek role `admin` di server.

---

## 3. Keamanan Transaksi & Operasional Rental PS

Karena sistem ini mengelola transaksi harian dan keuangan rental PS, perhatikan celah logika bisnis (*business logic flaws*) berikut:

* **Validasi Perhitungan Biaya di Server:**
  * Perhitungan total biaya sewa (durasi main × tarif PS4/PS5 + tambahan F&B/stik) **wajib dihitung ulang di sisi server**. Jangan mengambil nilai total harga langsung dari input frontend yang bisa dimanipulasi lewat Inspect Element.
* **Pencatatan Log Aktivitas (*Audit Trail*):**
  * Catat setiap aksi sensitif (siapa yang login, pembatalan transaksi, perubahan durasi billing, dan perubahan harga) beserta waktu (*timestamp*) dan ID pengguna untuk mencegah kecurangan internal.
* **Mencegah Penghapusan Permanen (*Soft Delete*):**
  * Gunakan fitur *soft delete* pada data transaksi dan pelanggan agar riwayat keuangan tetap terlacak meskipun data dihapus dari tampilan kasir.

---

## 4. Perlindungan Serangan Web Umum

### A. Cross-Site Scripting (XSS)
* Hindari penggunaan `dangerouslySetInnerHTML` di React kecuali teks sudah dibersihkan (*sanitized*) menggunakan pustaka seperti `DOMPurify`.
* Lakukan sanitasi pada kolom input bebas seperti nama pelanggan, nomor bilik/TV, atau catatan transaksi.

### B. SQL Injection
* Di sisi backend, selalu gunakan *Prepared Statements* / *Parameterized Queries* atau ORM bawaan framework (seperti Eloquent/Prisma/Sequelize). Jangan menggabungkan variabel input langsung ke dalam string query SQL.

### C. Konfigurasi CORS & HTTPS
* **HTTPS Wajib:** Saat aplikasi dijalankan secara online (produksi), wajib menggunakan sertifikat SSL/HTTPS agar data login dan sesi terenkripsi.
* **CORS:** Origin dikonfigurasi melalui `CORS_ALLOWED_ORIGINS`; jangan memasukkan wildcard `*` untuk produksi.

---

## 5. Checklist Pengujian Mandiri Sebelum Rilis

Gunakan daftar ini untuk menguji aplikasi sebelum digunakan secara penuh:

- [ ] **Uji Akses Tanpa Login:** Buka `/admin/dashboard` dan `/staf/dashboard` di mode *Incognito* browser -> Pastikan otomatis dialihkan ke `/login`.
- [ ] **Uji Lintas Peran:** Login sebagai `staf`, lalu coba akses URL atau API milik `admin` -> Pastikan ditolak (`403 Forbidden`).
- [ ] **Uji Brute Force:** Salah masukkan password 6 kali berturut-turut -> Pastikan akun/IP tertahan sementara.
- [ ] **Uji Token Kedaluwarsa:** Hapus atau ubah isi token di DevTools (`F12` > Application) lalu refresh halaman -> Pastikan sistem langsung logout otomatis.
- [ ] **Uji Manipulasi Harga:** Coba ubah payload harga/durasi lewat Postman atau DevTools Network -> Pastikan backend menolak atau menghitung ulang berdasarkan tarif database.
- [ ] **Audit Dependensi:** Jalankan `npm audit` di folder proyek React dan pastikan tidak ada kerentanan tingkat *High* atau *Critical*.
