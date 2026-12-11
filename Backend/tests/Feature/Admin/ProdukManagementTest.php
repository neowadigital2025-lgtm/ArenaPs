<?php

namespace Tests\Feature\Admin;

use App\Models\DetailPesanan;
use App\Models\JenisKonsol;
use App\Models\ProdukTambahan;
use App\Models\Ruangan;
use App\Models\TransaksiSewa;
use App\Models\UnitKonsol;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProdukManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin Produk Test',
            'username' => 'admin-produk-test',
            'email' => 'admin-produk-test@arenaps.com',
            'password' => 'Password123',
            'role' => 'admin',
        ]);

        Sanctum::actingAs($this->admin);
    }

    public function test_products_are_ordered_by_lowest_stock_first(): void
    {
        ProdukTambahan::create([
            'nama_produk' => 'Minuman Stok Banyak',
            'harga' => 5000,
            'stok' => 20,
        ]);
        ProdukTambahan::create([
            'nama_produk' => 'Snack Stok Habis',
            'harga' => 3000,
            'stok' => 0,
        ]);
        ProdukTambahan::create([
            'nama_produk' => 'Snack Stok Sedikit',
            'harga' => 4000,
            'stok' => 2,
        ]);

        $this->getJson('/api/admin/produk')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.0.nama_produk', 'Snack Stok Habis')
            ->assertJsonPath('data.1.nama_produk', 'Snack Stok Sedikit')
            ->assertJsonPath('data.2.nama_produk', 'Minuman Stok Banyak');
    }

    public function test_product_creation_validates_unique_names_and_allows_zero_values(): void
    {
        $payload = [
            'nama_produk' => 'Es Teh',
            'harga' => 0,
            'stok' => 0,
        ];

        $this->postJson('/api/admin/produk', $payload)
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.nama_produk', 'Es Teh')
            ->assertJsonPath('data.harga', 0)
            ->assertJsonPath('data.stok', 0);

        $this->postJson('/api/admin/produk', $payload)
            ->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonValidationErrors('nama_produk');

        $this->postJson('/api/admin/produk', [
            'nama_produk' => 'Harga Invalid',
            'harga' => -1,
            'stok' => -1,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['harga', 'stok']);
    }

    public function test_partial_update_can_change_stock_without_resending_other_fields(): void
    {
        $product = ProdukTambahan::create([
            'nama_produk' => 'Kopi Susu',
            'harga' => 7000,
            'stok' => 3,
        ]);

        $this->patchJson("/api/admin/produk/{$product->id}", ['stok' => 8])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.stok', 8)
            ->assertJsonPath('data.nama_produk', 'Kopi Susu')
            ->assertJsonPath('data.harga', 7000);

        $this->assertDatabaseHas('produk_tambahan', [
            'id' => $product->id,
            'stok' => 8,
            'harga' => 7000,
        ]);
    }

    public function test_product_with_order_history_cannot_be_deleted(): void
    {
        $room = Ruangan::create([
            'nama_ruangan' => 'Ruangan I',
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ]);
        $consoleType = JenisKonsol::create([
            'nama_jenis' => 'PS5',
            'harga_per_jam' => 15000,
        ]);
        $unit = UnitKonsol::create([
            'ruangan_id' => $room->id,
            'jenis_konsol_id' => $consoleType->id,
            'nama_unit' => 'Unit Test',
            'status' => 'tersedia',
        ]);
        $transaction = TransaksiSewa::create([
            'kode_transaksi' => 'TRX-PRODUK-001',
            'user_id' => $this->admin->id,
            'unit_konsol_id' => $unit->id,
            'nama_pelanggan' => 'Pelanggan Test',
            'waktu_mulai' => now(),
            'durasi_menit' => 0,
            'biaya_sewa_ps' => 0,
            'total_bayar' => 0,
            'status_pembayaran' => 'belum_bayar',
        ]);
        $product = ProdukTambahan::create([
            'nama_produk' => 'Roti Bakar',
            'harga' => 10000,
            'stok' => 4,
        ]);
        DetailPesanan::create([
            'transaksi_sewa_id' => $transaction->id,
            'produk_id' => $product->id,
            'qty' => 1,
            'harga_satuan' => 10000,
            'subtotal' => 10000,
        ]);

        $this->deleteJson("/api/admin/produk/{$product->id}")
            ->assertConflict()
            ->assertJsonPath('success', false)
            ->assertJsonPath(
                'message',
                'Produk tidak dapat dihapus karena sudah tercatat pada riwayat pesanan. Atur stok menjadi 0 sebagai gantinya.',
            );

        $this->assertDatabaseHas('produk_tambahan', ['id' => $product->id]);

        $unusedProduct = ProdukTambahan::create([
            'nama_produk' => 'Air Mineral',
            'harga' => 3000,
            'stok' => 6,
        ]);

        $this->deleteJson("/api/admin/produk/{$unusedProduct->id}")
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertDatabaseMissing('produk_tambahan', ['id' => $unusedProduct->id]);
    }
}
