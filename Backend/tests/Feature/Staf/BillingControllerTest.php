<?php

namespace Tests\Feature\Staf;

use App\Models\JenisKonsol;
use App\Models\ProdukTambahan;
use App\Models\Ruangan;
use App\Models\TransaksiSewa;
use App\Models\UnitKonsol;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BillingControllerTest extends TestCase
{
    use RefreshDatabase;

    private User $staf;

    protected function setUp(): void
    {
        parent::setUp();

        $this->staf = User::create([
            'name' => 'Staf Test',
            'username' => 'staf-test',
            'email' => 'staf-test@arenaps.com',
            'password' => 'Password123',
            'role' => 'staf',
        ]);

        Sanctum::actingAs($this->staf);
    }

    public function test_denah_unit_returns_active_units_and_status_summary(): void
    {
        $ruangan = Ruangan::create([
            'nama_ruangan' => 'VIP I',
            'tipe_ruangan' => 'vip',
            'kapasitas_unit' => 1,
        ]);
        $jenisKonsol = JenisKonsol::create([
            'nama_jenis' => 'PS5 VIP',
            'harga_per_jam' => 25000,
        ]);

        UnitKonsol::create([
            'ruangan_id' => $ruangan->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit Tersedia',
            'status' => 'tersedia',
        ]);
        UnitKonsol::create([
            'ruangan_id' => $ruangan->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit Perbaikan',
            'status' => 'perbaikan',
            'is_active' => false,
        ]);

        $response = $this->getJson('/api/staf/denah-unit')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.summary.total_unit', 1)
            ->assertJsonPath('data.summary.tersedia', 1)
            ->assertJsonPath('data.summary.dipakai', 0)
            ->assertJsonPath('data.summary.perbaikan', 0)
            ->assertJsonPath('data.ruangan.0.unit_konsol.0.nama_unit', 'Unit Tersedia')
            ->assertJsonPath('data.ruangan.0.unit_konsol.0.jenis_konsol.nama_jenis', 'PS5 VIP');

        $this->assertNull($response->json('data.ruangan.0.unit_konsol.0.transaksi_aktif'));
    }

    public function test_selesai_sewa_stamps_checkout_and_releases_unit(): void
    {
        $ruangan = Ruangan::create([
            'nama_ruangan' => 'Ruangan I',
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ]);
        $jenisKonsol = JenisKonsol::create([
            'nama_jenis' => 'PS4',
            'harga_per_jam' => 15000,
        ]);
        $unit = UnitKonsol::create([
            'ruangan_id' => $ruangan->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit 1',
            'status' => 'dipakai',
        ]);
        $transaksi = TransaksiSewa::create([
            'kode_transaksi' => 'TRX-TEST-1',
            'user_id' => $this->staf->id,
            'unit_konsol_id' => $unit->id,
            'nama_pelanggan' => 'Pelanggan Test',
            'waktu_mulai' => now()->subHour(),
            'durasi_menit' => 120,
            'biaya_sewa_ps' => 30000,
            'total_bayar' => 30000,
            'status_pembayaran' => 'lunas',
        ]);

        $this->postJson("/api/staf/transaksi/{$transaksi->id}/selesai")
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'selesai')
            ->assertJsonPath('data.transaksi.status_pembayaran', 'lunas');

        $this->assertNotNull($transaksi->fresh()->waktu_selesai);
        $this->assertSame('tersedia', $unit->fresh()->status);

        $this->postJson("/api/staf/transaksi/{$transaksi->id}/selesai")
            ->assertStatus(409)
            ->assertJsonPath('success', false);
    }

    public function test_mulai_sewa_collects_full_payment_and_deducts_initial_order_stock(): void
    {
        $ruangan = Ruangan::create([
            'nama_ruangan' => 'VIP II',
            'tipe_ruangan' => 'vip',
            'kapasitas_unit' => 1,
        ]);
        $jenisKonsol = JenisKonsol::create([
            'nama_jenis' => 'PS5',
            'harga_per_jam' => 25000,
        ]);
        $unit = UnitKonsol::create([
            'ruangan_id' => $ruangan->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit VIP 2',
            'status' => 'tersedia',
        ]);
        $product = ProdukTambahan::create([
            'nama_produk' => 'Air Mineral',
            'harga' => 7000,
            'stok' => 3,
        ]);

        $this->postJson('/api/staf/transaksi/mulai', [
            'unit_konsol_id' => $unit->id,
            'nama_pelanggan' => 'Pelanggan Lunas',
            'durasi_jam' => 2,
            'metode_bayar' => 'qris',
            'pesanan' => [
                ['produk_id' => $product->id, 'qty' => 2],
            ],
        ])
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.transaksi.status_pembayaran', 'lunas')
            ->assertJsonPath('data.transaksi.durasi_menit', 120)
            ->assertJsonPath('data.transaksi.biaya_sewa_ps', 50000)
            ->assertJsonPath('data.transaksi.total_bayar', 64000)
            ->assertJsonPath('data.metode_bayar', 'qris');

        $this->assertSame('dipakai', $unit->fresh()->status);
        $this->assertSame(1, $product->fresh()->stok);
        $this->assertDatabaseHas('detail_pesanan', [
            'produk_id' => $product->id,
            'qty' => 2,
            'harga_satuan' => 7000,
            'subtotal' => 14000,
        ]);
        $this->assertNull(TransaksiSewa::query()->latest('id')->first()->waktu_selesai);
    }

    public function test_mulai_sewa_rejects_unavailable_units_and_insufficient_stock_atomically(): void
    {
        $ruangan = Ruangan::create([
            'nama_ruangan' => 'Ruangan II',
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ]);
        $jenisKonsol = JenisKonsol::create([
            'nama_jenis' => 'PS4',
            'harga_per_jam' => 15000,
        ]);
        $unit = UnitKonsol::create([
            'ruangan_id' => $ruangan->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit Tersedia',
            'status' => 'tersedia',
        ]);
        $product = ProdukTambahan::create([
            'nama_produk' => 'Snack',
            'harga' => 5000,
            'stok' => 1,
        ]);
        $payload = [
            'unit_konsol_id' => $unit->id,
            'nama_pelanggan' => 'Pelanggan Test',
            'durasi_jam' => 1,
            'metode_bayar' => 'tunai',
            'pesanan' => [
                ['produk_id' => $product->id, 'qty' => 2],
            ],
        ];

        $this->postJson('/api/staf/transaksi/mulai', $payload)
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertSame('tersedia', $unit->fresh()->status);
        $this->assertSame(1, $product->fresh()->stok);
        $this->assertDatabaseCount('transaksi_sewa', 0);

        $unit->update(['status' => 'dipakai']);
        $payload['pesanan'] = [];

        $this->postJson('/api/staf/transaksi/mulai', $payload)
            ->assertStatus(409)
            ->assertJsonPath('success', false);

        $this->assertDatabaseCount('transaksi_sewa', 0);
    }
}
