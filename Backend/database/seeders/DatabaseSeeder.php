<?php

namespace Database\Seeders;

use App\Models\User;
use App\Models\Ruangan;
use App\Models\JenisKonsol;
use App\Models\UnitKonsol;
use App\Models\ProdukTambahan;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Akun Admin Bawaan (Tinggal Login Tanpa Daftar)
        User::create([
            'name' => 'Administrator ArenaPs',
            'username' => 'ArenaPs',
            'email' => 'admin@arenaps.com',
            'password' => Hash::make('AdminArenaPs'),
            'role' => 'admin',
        ]);

        // Akun Petugas Staf
        User::create([
            'name' => 'Staf Kasir 1',
            'username' => 'staf1',
            'email' => 'staf1@arenaps.com',
            'password' => Hash::make('stafArenaPs1'),
            'role' => 'staf',
        ]);

        User::create([
            'name' => 'Staf Kasir 2',
            'username' => 'staf2',
            'email' => 'staf2@arenaps.com',
            'password' => Hash::make('stafArenaPs2'),
            'role' => 'staf',
        ]);

        // 2. Jenis Konsol & Tarif Per Jam
        $ps4 = JenisKonsol::create([
            'nama_jenis' => 'PS4 Reguler',
            'harga_per_jam' => 8000,
        ]);

        $ps4Vip = JenisKonsol::create([
            'nama_jenis' => 'PS4 VIP Private',
            'harga_per_jam' => 12000,
        ]);

        $ps5 = JenisKonsol::create([
            'nama_jenis' => 'PS5 Reguler',
            'harga_per_jam' => 18000,
        ]);

        $ps5Vip = JenisKonsol::create([
            'nama_jenis' => 'PS5 VIP Private',
            'harga_per_jam' => 22000,
        ]);

        // 3. Ruangan Reguler (2 Ruangan @ 4 Unit)
        $ruangan1 = Ruangan::create([
            'nama_ruangan' => 'Ruangan I',
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ]);

        $ruangan2 = Ruangan::create([
            'nama_ruangan' => 'Ruangan II',
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ]);

        // Ruangan I: 4 Unit PS4 (TV 01 - TV 04)
        for ($i = 1; $i <= 4; $i++) {
            UnitKonsol::create([
                'ruangan_id' => $ruangan1->id,
                'jenis_konsol_id' => $ps4->id,
                'nama_unit' => 'TV 0' . $i,
                'status' => 'tersedia',
                'is_active' => true,
            ]);
        }

        // Ruangan II: 4 Unit PS5 (TV 05 - TV 08)
        for ($i = 5; $i <= 8; $i++) {
            UnitKonsol::create([
                'ruangan_id' => $ruangan2->id,
                'jenis_konsol_id' => $ps5->id,
                'nama_unit' => 'TV 0' . $i,
                'status' => 'tersedia',
                'is_active' => true,
            ]);
        }

        // 4. Ruangan VIP (8 Ruangan: VIP I - VIP VIII @ 1 Unit)
        $romawiVip = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

        foreach ($romawiVip as $index => $angkaRomawi) {
            $ruanganVip = Ruangan::create([
                'nama_ruangan' => 'VIP ' . $angkaRomawi,
                'tipe_ruangan' => 'vip',
                'kapasitas_unit' => 1,
            ]);

            // VIP I - IV pakai PS4 VIP, VIP V - VIII pakai PS5 VIP
            $jenisKonsolVip = ($index < 4) ? $ps4Vip->id : $ps5Vip->id;

            UnitKonsol::create([
                'ruangan_id' => $ruanganVip->id,
                'jenis_konsol_id' => $jenisKonsolVip,
                'nama_unit' => 'Unit VIP ' . $angkaRomawi,
                'status' => 'tersedia',
                'is_active' => true,
            ]);
        }

        // 5. Contoh Produk Tambahan (Kantin)
        ProdukTambahan::create([
            'nama_produk' => 'Indomie Goreng / Rebus',
            'harga' => 7000,
            'stok' => 25,
        ]);

        ProdukTambahan::create([
            'nama_produk' => 'Es Teh Manis',
            'harga' => 4000,
            'stok' => 40,
        ]);

        ProdukTambahan::create([
            'nama_produk' => 'Kopi Hitam / Susu',
            'harga' => 5000,
            'stok' => 30,
        ]);
    }
}
