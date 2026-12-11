<?php
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Admin\StafController;
use App\Http\Controllers\Admin\RuanganController;
use App\Http\Controllers\Admin\JenisKonsolController;
use App\Http\Controllers\Admin\UnitKonsolController;
use App\Http\Controllers\Admin\ProdukController;
use App\Http\Controllers\Admin\LaporanController;
use App\Http\Controllers\Staf\BillingController;

// ==========================================
// 1. PUBLIC ROUTES (Tanpa Token / Belum Login)
// ==========================================
// POST http://localhost:8000/api/login


Route::post('/login', [AuthController::class, 'login']);


// ==========================================
// 2. PROTECTED ROUTES (Wajib Bawa Bearer Token Sanctum)
// ==========================================
Route::middleware('auth:sanctum')->group(function () {

    // POST http://localhost:8000/api/logout
    Route::post('/logout', [AuthController::class, 'logout']);
    
    // GET http://localhost:8000/api/me (Cek data user & role yang sedang login)
    Route::get('/me', [AuthController::class, 'me']);


    // --------------------------------------
    // A. HAK AKSES KHUSUS ADMIN (/api/admin/...)
    // --------------------------------------
    Route::middleware('role:admin')->prefix('admin')->group(function () {
        
        // Kelola Akun Petugas Staf (GET, POST, PUT, DELETE /api/admin/staf)
        Route::apiResource('/staf', StafController::class);

        // Kelola Master Data Ruangan (GET, POST, PUT, DELETE /api/admin/ruangan)
        Route::apiResource('/ruangan', RuanganController::class);

        // Kelola Jenis Konsol & Tarif Per Jam (GET, POST, PUT, DELETE /api/admin/jenis-konsol)
        Route::apiResource('/jenis-konsol', JenisKonsolController::class);

        // Kelola Unit Konsol & Validasi Kapasitas Ruangan (GET, POST, PUT, DELETE /api/admin/unit-konsol)
        Route::apiResource('/unit-konsol', UnitKonsolController::class);

        // Kelola Menu Makanan & Minuman / Kantin (GET, POST, PUT, DELETE /api/admin/produk)
        Route::apiResource('/produk', ProdukController::class);

        // Laporan Keuangan & Riwayat Transaksi
        // GET http://localhost:8000/api/admin/laporan/pemasukan
        Route::get('/laporan/pemasukan', [LaporanController::class, 'pemasukan']);
        // GET http://localhost:8000/api/admin/laporan/transaksi
        Route::get('/laporan/transaksi', [LaporanController::class, 'riwayatTransaksi']);
    });

    // --------------------------------------
    // B. HAK AKSES PETUGAS STAF & ADMIN (/api/staf/...)
    // --------------------------------------
    Route::middleware('role:staf,admin')->prefix('staf')->group(function () {
        
        // Denah Ruangan & Status Unit Real-time
        // GET http://localhost:8000/api/staf/denah-unit
        Route::get('/denah-unit', [BillingController::class, 'denahUnit']);

        // Mulai Sewa PS (Check-in pelanggan -> status unit otomatis jadi 'dipakai')
        // POST http://localhost:8000/api/staf/transaksi/mulai
        Route::post('/transaksi/mulai', [BillingController::class, 'mulaiSewa']);

        // Tambah Pesanan Makanan/Minuman ke Transaksi yang Sedang Berjalan
        // POST http://localhost:8000/api/staf/transaksi/{id}/tambah-pesanan
        Route::post('/transaksi/{id}/tambah-pesanan', [BillingController::class, 'tambahPesanan']);

        // Hentikan Sewa & Pembayaran (Check-out -> hitung total & ubah unit jadi 'tersedia')
        // POST http://localhost:8000/api/staf/transaksi/{id}/selesai
        Route::post('/transaksi/{id}/selesai', [BillingController::class, 'selesaiSewa']);

        // Lihat Daftar Transaksi Aktif & Detail Transaksi
        // GET http://localhost:8000/api/staf/transaksi/aktif
        Route::get('/transaksi/aktif', [BillingController::class, 'transaksiAktif']);
        // GET http://localhost:8000/api/staf/transaksi/{id}
        Route::get('/transaksi/{id}', [BillingController::class, 'detailTransaksi']);
    });
});
