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

class LaporanKeuanganTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin Laporan Test',
            'username' => 'admin-laporan-test',
            'email' => 'admin-laporan-test@arenaps.com',
            'password' => 'Password123',
            'role' => 'admin',
        ]);

        Sanctum::actingAs($this->admin);
    }

    public function test_income_report_totals_paid_revenue_by_source_for_the_date_range(): void
    {
        $date = now()->startOfMonth()->addDays(2);
        $transaction = $this->createTransaction(
            'TRX-LAPORAN-001',
            $date,
            20000,
            30000,
        );
        $product = ProdukTambahan::create([
            'nama_produk' => 'Es Teh Laporan',
            'harga' => 10000,
            'stok' => 5,
        ]);
        DetailPesanan::create([
            'transaksi_sewa_id' => $transaction->id,
            'produk_id' => $product->id,
            'qty' => 1,
            'harga_satuan' => 10000,
            'subtotal' => 10000,
        ]);

        $this->createTransaction(
            'TRX-LAPORAN-002',
            $date->copy()->subMonth(),
            50000,
            50000,
        );
        $this->createTransaction(
            'TRX-LAPORAN-003',
            $date->copy()->addDay(),
            8000,
            8000,
            'belum_bayar',
        );

        $response = $this->getJson('/api/admin/laporan/pemasukan?start_date='.$date->toDateString().'&end_date='.$date->toDateString());

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.total_pendapatan', 30000)
            ->assertJsonPath('data.pendapatan_tunai', null)
            ->assertJsonPath('data.pendapatan_qris', null)
            ->assertJsonPath('data.metode_pembayaran_tersedia', false)
            ->assertJsonPath('data.pendapatan_sewa', 20000)
            ->assertJsonPath('data.pendapatan_produk', 10000)
            ->assertJsonPath('data.grafik_harian.0.tanggal', $date->toDateString())
            ->assertJsonPath('data.grafik_harian.0.total', 30000);
    }

    public function test_transaction_history_is_paid_only_latest_first_and_includes_required_relations(): void
    {
        $date = now()->startOfMonth()->addDays(3);
        $cashier = User::create([
            'name' => 'Kasir Laporan',
            'username' => 'kasir-laporan',
            'email' => 'kasir-laporan@arenaps.com',
            'password' => 'Password123',
            'role' => 'staf',
        ]);
        $older = $this->createTransaction(
            'TRX-LAPORAN-004',
            $date->copy()->addHours(8),
            15000,
            15000,
            'lunas',
            $cashier,
        );
        $newer = $this->createTransaction(
            'TRX-LAPORAN-005',
            $date->copy()->addHours(12),
            20000,
            28000,
            'lunas',
            $cashier,
        );
        $product = ProdukTambahan::create([
            'nama_produk' => 'Roti Bakar Laporan',
            'harga' => 8000,
            'stok' => 3,
        ]);
        DetailPesanan::create([
            'transaksi_sewa_id' => $newer->id,
            'produk_id' => $product->id,
            'qty' => 1,
            'harga_satuan' => 8000,
            'subtotal' => 8000,
        ]);
        $this->createTransaction(
            'TRX-LAPORAN-006',
            $date->copy()->addHours(13),
            9000,
            9000,
            'belum_bayar',
            $cashier,
        );

        $response = $this->getJson('/api/admin/laporan/transaksi?start_date='.$date->toDateString().'&end_date='.$date->toDateString());

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $newer->id)
            ->assertJsonPath('data.0.user.name', 'Kasir Laporan')
            ->assertJsonPath('data.0.unit_konsol.jenis_konsol.nama_jenis', 'PS5-005')
            ->assertJsonPath('data.0.detail_pesanan.0.produk_tambahan.nama_produk', 'Roti Bakar Laporan')
            ->assertJsonPath('data.0.metode_pembayaran', null)
            ->assertJsonPath('data.1.id', $older->id);
    }

    public function test_date_range_validation_rejects_invalid_and_reversed_dates(): void
    {
        $this->getJson('/api/admin/laporan/pemasukan?start_date=2026-02-30')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('start_date');

        $this->getJson('/api/admin/laporan/transaksi?start_date=2026-12-10&end_date=2026-12-01')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('end_date');
    }

    private function createTransaction(
        string $code,
        \Illuminate\Support\Carbon $startedAt,
        int $rentalCost,
        int $total,
        string $paymentStatus = 'lunas',
        ?User $cashier = null,
    ): TransaksiSewa {
        $suffix = substr($code, -3);
        $room = Ruangan::create([
            'nama_ruangan' => 'Ruangan '.$suffix,
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ]);
        $consoleType = JenisKonsol::create([
            'nama_jenis' => 'PS5-'.$suffix,
            'harga_per_jam' => 15000,
        ]);
        $unit = UnitKonsol::create([
            'ruangan_id' => $room->id,
            'jenis_konsol_id' => $consoleType->id,
            'nama_unit' => 'Unit '.$suffix,
            'status' => 'tersedia',
        ]);

        return TransaksiSewa::create([
            'kode_transaksi' => $code,
            'user_id' => ($cashier ?? $this->admin)->id,
            'unit_konsol_id' => $unit->id,
            'nama_pelanggan' => 'Pelanggan '.$suffix,
            'waktu_mulai' => $startedAt,
            'durasi_menit' => 60,
            'biaya_sewa_ps' => $rentalCost,
            'total_bayar' => $total,
            'status_pembayaran' => $paymentStatus,
        ]);
    }
}
