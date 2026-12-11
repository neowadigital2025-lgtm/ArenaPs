<?php

namespace Tests\Feature\Admin;

use App\Models\JenisKonsol;
use App\Models\Ruangan;
use App\Models\TransaksiSewa;
use App\Models\UnitKonsol;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class UnitRuanganManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin Test',
            'username' => 'admin-test',
            'email' => 'admin-test@arenaps.com',
            'password' => 'Password123',
            'role' => 'admin',
        ]);

        Sanctum::actingAs($this->admin);
    }

    public function test_room_capacity_is_enforced_when_adding_a_console_unit(): void
    {
        $ruangan = Ruangan::create([
            'nama_ruangan' => 'Ruangan I',
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ]);
        $jenisKonsol = JenisKonsol::create([
            'nama_jenis' => 'PS5',
            'harga_per_jam' => 15000,
        ]);

        for ($number = 1; $number <= 4; $number++) {
            $this->postJson('/api/admin/unit-konsol', [
                'ruangan_id' => $ruangan->id,
                'jenis_konsol_id' => $jenisKonsol->id,
                'nama_unit' => "Unit {$number}",
                'status' => 'tersedia',
            ])->assertCreated();
        }

        $this->postJson('/api/admin/unit-konsol', [
            'ruangan_id' => $ruangan->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit 5',
            'status' => 'tersedia',
        ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Kapasitas ruangan sudah penuh.')
            ->assertJsonValidationErrors('ruangan_id');
    }

    public function test_room_names_are_unique_ignoring_case_and_surrounding_whitespace(): void
    {
        $existingRoom = Ruangan::create([
            'nama_ruangan' => 'Ruang VIP I',
            'tipe_ruangan' => 'vip',
            'kapasitas_unit' => 1,
        ]);
        $otherRoom = Ruangan::create([
            'nama_ruangan' => 'Ruangan II',
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ]);

        $this->postJson('/api/admin/ruangan', [
            'nama_ruangan' => '  ruang vip i  ',
            'tipe_ruangan' => 'vip',
            'kapasitas_unit' => 1,
        ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Nama ruangan sudah digunakan.')
            ->assertJsonValidationErrors('nama_ruangan');

        $this->putJson("/api/admin/ruangan/{$otherRoom->id}", [
            'nama_ruangan' => ' RUANG VIP I ',
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Nama ruangan sudah digunakan.')
            ->assertJsonValidationErrors('nama_ruangan');

        $this->putJson("/api/admin/ruangan/{$existingRoom->id}", [
            'nama_ruangan' => 'ruang vip i',
            'tipe_ruangan' => 'vip',
            'kapasitas_unit' => 1,
        ])->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.nama_ruangan', 'ruang vip i');
    }

    public function test_room_capacity_can_be_customized_and_reduction_obeys_unit_state(): void
    {
        $response = $this->postJson('/api/admin/ruangan', [
            'nama_ruangan' => 'Ruangan Kapasitas Besar',
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ])->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.kapasitas_unit', 4);

        $ruangan = Ruangan::findOrFail($response->json('data.id'));
        $this->putJson("/api/admin/ruangan/{$ruangan->id}", [
            'nama_ruangan' => $ruangan->nama_ruangan,
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 6,
        ])->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.kapasitas_unit', 6);

        $jenisKonsol = JenisKonsol::create([
            'nama_jenis' => 'PS4 Reguler',
            'harga_per_jam' => 15000,
        ]);
        $unitDipakai = UnitKonsol::create([
            'ruangan_id' => $ruangan->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit Dipakai',
            'status' => 'dipakai',
        ]);
        $unitTersedia = UnitKonsol::create([
            'ruangan_id' => $ruangan->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit Tersedia',
            'status' => 'tersedia',
        ]);

        $this->putJson("/api/admin/ruangan/{$ruangan->id}", [
            'nama_ruangan' => $ruangan->nama_ruangan,
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 5,
        ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonPath(
                'message',
                'Kapasitas tidak dapat dikurangi saat ada unit yang sedang dipakai.',
            )
            ->assertJsonValidationErrors('kapasitas_unit');

        $unitDipakai->update(['status' => 'tersedia']);

        $this->putJson("/api/admin/ruangan/{$ruangan->id}", [
            'nama_ruangan' => $ruangan->nama_ruangan,
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 1,
        ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonPath(
                'message',
                'Kapasitas tidak dapat lebih kecil dari jumlah unit terpasang.',
            )
            ->assertJsonValidationErrors('kapasitas_unit');

        $unitTersedia->delete();

        $this->putJson("/api/admin/ruangan/{$ruangan->id}", [
            'nama_ruangan' => $ruangan->nama_ruangan,
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 1,
        ])->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.kapasitas_unit', 1);
    }

    public function test_store_rejects_a_console_type_that_does_not_match_the_room_type(): void
    {
        $ruangan = Ruangan::create([
            'nama_ruangan' => 'Ruangan I',
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ]);
        $jenisKonsol = JenisKonsol::create([
            'nama_jenis' => 'PS5 VIP',
            'harga_per_jam' => 20000,
        ]);

        $this->postJson('/api/admin/unit-konsol', [
            'ruangan_id' => $ruangan->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit VIP',
            'status' => 'tersedia',
        ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonPath(
                'message',
                'Jenis konsol tidak sesuai dengan tipe ruangan yang dipilih (VIP harus di ruangan VIP, Reguler di ruangan Reguler).',
            )
            ->assertJsonValidationErrors('jenis_konsol_id');
    }

    public function test_update_rejects_a_console_type_that_does_not_match_the_room_type(): void
    {
        $ruanganReguler = Ruangan::create([
            'nama_ruangan' => 'Ruangan I',
            'tipe_ruangan' => 'reguler',
            'kapasitas_unit' => 4,
        ]);
        $ruanganVip = Ruangan::create([
            'nama_ruangan' => 'VIP I',
            'tipe_ruangan' => 'vip',
            'kapasitas_unit' => 1,
        ]);
        $jenisKonsol = JenisKonsol::create([
            'nama_jenis' => 'PS4',
            'harga_per_jam' => 15000,
        ]);
        $unitKonsol = UnitKonsol::create([
            'ruangan_id' => $ruanganReguler->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit Reguler',
            'status' => 'tersedia',
        ]);

        $this->putJson("/api/admin/unit-konsol/{$unitKonsol->id}", [
            'ruangan_id' => $ruanganVip->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit Reguler',
            'status' => 'tersedia',
        ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonPath(
                'message',
                'Jenis konsol tidak sesuai dengan tipe ruangan yang dipilih (VIP harus di ruangan VIP, Reguler di ruangan Reguler).',
            )
            ->assertJsonValidationErrors('jenis_konsol_id');

        $this->assertDatabaseHas('unit_konsol', [
            'id' => $unitKonsol->id,
            'ruangan_id' => $ruanganReguler->id,
        ]);
    }

    public function test_store_rejects_case_insensitive_duplicate_console_type_names(): void
    {
        JenisKonsol::create([
            'nama_jenis' => 'PS5 VIP',
            'harga_per_jam' => 20000,
        ]);

        $this->postJson('/api/admin/jenis-konsol', [
            'nama_jenis' => 'ps5 vip',
            'harga_per_jam' => 25000,
        ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Nama jenis konsol sudah digunakan.')
            ->assertJsonValidationErrors('nama_jenis');
    }

    public function test_update_rejects_duplicate_name_but_allows_the_current_console_type_name(): void
    {
        $existingType = JenisKonsol::create([
            'nama_jenis' => 'PS5 VIP',
            'harga_per_jam' => 20000,
        ]);
        $otherType = JenisKonsol::create([
            'nama_jenis' => 'PS4 Reguler',
            'harga_per_jam' => 15000,
        ]);

        $this->putJson("/api/admin/jenis-konsol/{$otherType->id}", [
            'nama_jenis' => 'ps5 vip',
            'harga_per_jam' => 18000,
        ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Nama jenis konsol sudah digunakan.')
            ->assertJsonValidationErrors('nama_jenis');

        $this->putJson("/api/admin/jenis-konsol/{$existingType->id}", [
            'nama_jenis' => 'ps5 VIP',
            'harga_per_jam' => 22000,
        ])->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.nama_jenis', 'ps5 VIP');
    }

    public function test_used_resources_cannot_be_deleted_and_historical_units_are_deactivated(): void
    {
        $ruangan = Ruangan::create([
            'nama_ruangan' => 'VIP I',
            'tipe_ruangan' => 'vip',
            'kapasitas_unit' => 1,
        ]);
        $jenisKonsol = JenisKonsol::create([
            'nama_jenis' => 'PS4',
            'harga_per_jam' => 10000,
        ]);
        $unitDipakai = UnitKonsol::create([
            'ruangan_id' => $ruangan->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit Aktif',
            'status' => 'dipakai',
        ]);

        $this->deleteJson("/api/admin/ruangan/{$ruangan->id}")->assertConflict();
        $this->deleteJson("/api/admin/jenis-konsol/{$jenisKonsol->id}")->assertConflict();
        $this->deleteJson("/api/admin/unit-konsol/{$unitDipakai->id}")->assertConflict();

        $unitHistoris = UnitKonsol::create([
            'ruangan_id' => $ruangan->id,
            'jenis_konsol_id' => $jenisKonsol->id,
            'nama_unit' => 'Unit Historis',
            'status' => 'tersedia',
        ]);
        TransaksiSewa::create([
            'kode_transaksi' => 'TRX-ADMIN-001',
            'user_id' => $this->admin->id,
            'unit_konsol_id' => $unitHistoris->id,
            'nama_pelanggan' => 'Pelanggan Test',
            'waktu_mulai' => now(),
            'durasi_menit' => 0,
            'biaya_sewa_ps' => 0,
            'total_bayar' => 0,
            'status_pembayaran' => 'belum_bayar',
        ]);

        $this->deleteJson("/api/admin/unit-konsol/{$unitHistoris->id}")
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertDatabaseHas('unit_konsol', [
            'id' => $unitHistoris->id,
            'is_active' => 0,
        ]);
    }
}
