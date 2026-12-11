<?php

namespace Tests\Feature\Admin;

use App\Models\JenisKonsol;
use App\Models\Ruangan;
use App\Models\TransaksiSewa;
use App\Models\UnitKonsol;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StafManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin Staf Test',
            'username' => 'admin-staf-test',
            'email' => 'admin-staf-test@arenaps.com',
            'password' => 'AdminSecure123',
            'role' => 'admin',
        ]);

        Sanctum::actingAs($this->admin);
    }

    public function test_index_lists_only_staff_in_newest_order_without_passwords(): void
    {
        $olderStaff = $this->createStaff('Petugas Lama', 'staf-lama');
        $newerStaff = $this->createStaff('Petugas Baru', 'staf-baru');
        $olderStaff->forceFill(['created_at' => now()->subDay()])->save();
        $newerStaff->forceFill(['created_at' => now()])->save();

        $this->getJson('/api/admin/staf')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.staff.0.id', $newerStaff->id)
            ->assertJsonPath('data.staff.1.id', $olderStaff->id)
            ->assertJsonPath('data.staff.0.transaksi_sewa_count', 0)
            ->assertJsonPath('data.staff.0.tokens_count', 0)
            ->assertJsonPath('data.staff.0.is_online', false)
            ->assertJsonMissingPath('data.staff.0.password')
            ->assertJsonMissingPath('data.staff.1.password')
            ->assertJsonPath('data.summary.total_staf', 2)
            ->assertJsonPath('data.summary.staf_teraktif', null)
            ->assertJsonPath('data.summary.transaksi_hari_ini', 0);
    }

    public function test_index_reports_last_activity_and_marks_staff_active_for_five_minutes(): void
    {
        $activeStaff = $this->createStaff('Kasir Aktif', 'kasir-aktif');
        $inactiveStaff = $this->createStaff('Kasir Tidak Aktif', 'kasir-tidak-aktif');
        $neverActiveStaff = $this->createStaff('Kasir Baru', 'kasir-baru');
        $lastActiveAt = now()->subMinutes(3)->startOfSecond();
        $activeStaff->createToken('active-session');

        DB::table('sessions')->insert([
            [
                'id' => 'active-staff-session',
                'user_id' => $activeStaff->id,
                'payload' => '',
                'last_activity' => $lastActiveAt->timestamp,
            ],
            [
                'id' => 'inactive-staff-session',
                'user_id' => $inactiveStaff->id,
                'payload' => '',
                'last_activity' => now()->subMinutes(6)->timestamp,
            ],
            [
                'id' => 'older-active-staff-session',
                'user_id' => $activeStaff->id,
                'payload' => '',
                'last_activity' => now()->subMinutes(10)->timestamp,
            ],
        ]);

        $response = $this->getJson('/api/admin/staf')->assertOk();
        $staffById = collect($response->json('data.staff'))->keyBy('id');

        $this->assertTrue($staffById[$activeStaff->id]['is_active']);
        $this->assertTrue($staffById[$activeStaff->id]['is_online']);
        $this->assertSame(1, $staffById[$activeStaff->id]['tokens_count']);
        $this->assertSame(
            $lastActiveAt->toIso8601String(),
            $staffById[$activeStaff->id]['last_active_at'],
        );
        $this->assertFalse($staffById[$inactiveStaff->id]['is_active']);
        $this->assertFalse($staffById[$inactiveStaff->id]['is_online']);
        $this->assertNotNull($staffById[$inactiveStaff->id]['last_active_at']);
        $this->assertFalse($staffById[$neverActiveStaff->id]['is_active']);
        $this->assertFalse($staffById[$neverActiveStaff->id]['is_online']);
        $this->assertNull($staffById[$neverActiveStaff->id]['last_active_at']);
    }

    public function test_index_marks_explicitly_logged_out_staff_and_preserves_logout_time(): void
    {
        $staff = $this->createStaff('Kasir Logout', 'kasir-logout');
        $logoutAt = now()->subMinute()->startOfSecond();
        Cache::forever('staff:last_logout:'.$staff->id, $logoutAt->timestamp);

        $response = $this->getJson('/api/admin/staf')->assertOk();
        $staffData = collect($response->json('data.staff'))->firstWhere('id', $staff->id);

        $this->assertFalse($staffData['is_active']);
        $this->assertFalse($staffData['is_online']);
        $this->assertSame(0, $staffData['tokens_count']);
        $this->assertSame('logged_out', $staffData['activity_status']);
        $this->assertSame(
            $logoutAt->timestamp,
            strtotime($staffData['last_active_at']),
        );
    }

    public function test_index_returns_staff_counts_and_dashboard_summary(): void
    {
        $mostActiveStaff = $this->createStaff('Kasir Paling Aktif', 'kasir-paling-aktif');
        $otherStaff = $this->createStaff('Kasir Lain', 'kasir-lain');
        $room = Ruangan::create([
            'nama_ruangan' => 'Ruangan Statistik',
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
            'nama_unit' => 'Unit Statistik',
            'status' => 'tersedia',
        ]);
        $today = now()->startOfDay()->addHour();
        $monthStart = now()->startOfMonth()->addDays(4);
        $previousMonth = now()->subMonth()->startOfMonth()->addDay();

        $this->createTransaction($mostActiveStaff, $unit, 'TRX-STAT-B-001', $today);
        $this->createTransaction($mostActiveStaff, $unit, 'TRX-STAT-B-002', $monthStart);
        $this->createTransaction($mostActiveStaff, $unit, 'TRX-STAT-B-003', $monthStart->copy()->addDay());
        $this->createTransaction($otherStaff, $unit, 'TRX-STAT-A-001', $today);
        $this->createTransaction($otherStaff, $unit, 'TRX-STAT-A-002', $monthStart->copy()->addDays(2));

        for ($number = 1; $number <= 5; $number++) {
            $this->createTransaction(
                $otherStaff,
                $unit,
                "TRX-STAT-OLD-{$number}",
                $previousMonth->copy()->addDays($number),
            );
        }

        $this->createTransaction($this->admin, $unit, 'TRX-STAT-ADMIN-001', $today);

        $response = $this->getJson('/api/admin/staf')->assertOk();
        $staffById = collect($response->json('data.staff'))->keyBy('id');

        $response->assertJsonPath('data.summary.total_staf', 2)
            ->assertJsonPath('data.summary.staf_teraktif.nama', 'Kasir Paling Aktif')
            ->assertJsonPath('data.summary.staf_teraktif.jumlah_transaksi', 3)
            ->assertJsonPath('data.summary.transaksi_hari_ini', 2);

        $this->assertSame(3, $staffById[$mostActiveStaff->id]['transaksi_sewa_count']);
        $this->assertSame(7, $staffById[$otherStaff->id]['transaksi_sewa_count']);
    }

    public function test_store_enforces_secure_password_and_hashes_new_staff_password(): void
    {
        $this->postJson('/api/admin/staf', [
            'name' => 'Kasir Baru',
            'username' => 'kasir-baru',
            'email' => 'kasir-baru@arenaps.com',
            'password' => 'short1A',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('password');

        $response = $this->postJson('/api/admin/staf', [
            'name' => 'Kasir Baru',
            'username' => 'kasir-baru',
            'email' => 'kasir-baru@arenaps.com',
            'password' => 'KasirAman123',
        ]);

        $response->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.role', 'staf')
            ->assertJsonPath('data.username', 'kasir-baru')
            ->assertJsonMissingPath('data.password');

        $staff = User::where('username', 'kasir-baru')->firstOrFail();
        $this->assertTrue(Hash::check('KasirAman123', $staff->password));
        $this->assertNotSame('KasirAman123', $staff->password);
    }

    public function test_update_allows_unchanged_unique_fields_and_preserves_or_resets_password(): void
    {
        $staff = $this->createStaff('Kasir Lama', 'kasir-lama');
        $oldPassword = 'PasswordLama123';

        $this->putJson("/api/admin/staf/{$staff->id}", [
            'name' => 'Kasir Diperbarui',
            'username' => $staff->username,
            'email' => $staff->email,
            'password' => 'PasswordBaru123',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('admin_password');

        $this->putJson("/api/admin/staf/{$staff->id}", [
            'name' => 'Kasir Diperbarui',
            'username' => $staff->username,
            'email' => $staff->email,
            'password' => '',
        ])->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.name', 'Kasir Diperbarui')
            ->assertJsonMissingPath('data.password');

        $staff->refresh();
        $this->assertTrue(Hash::check($oldPassword, $staff->password));

        $this->putJson("/api/admin/staf/{$staff->id}", [
            'name' => 'Kasir Diperbarui',
            'username' => $staff->username,
            'email' => $staff->email,
            'password' => 'PasswordBaru123',
            'admin_password' => 'PasswordAdminSalah123',
        ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Password admin tidak sesuai.')
            ->assertJsonValidationErrors('admin_password');

        $staff->refresh();
        $this->assertTrue(Hash::check($oldPassword, $staff->password));

        $this->putJson("/api/admin/staf/{$staff->id}", [
            'name' => 'Kasir Diperbarui',
            'username' => $staff->username,
            'email' => $staff->email,
            'password' => 'PasswordBaru123',
            'admin_password' => 'AdminSecure123',
        ])->assertOk()
            ->assertJsonPath('message', 'Data staf berhasil diperbarui dan password direset.')
            ->assertJsonMissingPath('data.password');

        $staff->refresh();
        $this->assertTrue(Hash::check('PasswordBaru123', $staff->password));
        $this->assertFalse(Hash::check($oldPassword, $staff->password));
    }

    public function test_staff_with_transactions_cannot_be_deleted(): void
    {
        $staff = $this->createStaff('Kasir Riwayat', 'kasir-riwayat');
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
        TransaksiSewa::create([
            'kode_transaksi' => 'TRX-STAF-001',
            'user_id' => $staff->id,
            'unit_konsol_id' => $unit->id,
            'nama_pelanggan' => 'Pelanggan Test',
            'waktu_mulai' => now(),
            'durasi_menit' => 60,
            'biaya_sewa_ps' => 15000,
            'total_bayar' => 15000,
            'status_pembayaran' => 'lunas',
        ]);

        $this->deleteJson("/api/admin/staf/{$staff->id}")
            ->assertConflict()
            ->assertJsonPath('success', false)
            ->assertJsonPath(
                'message',
                'Akun staf tidak dapat dihapus karena sudah mencatat transaksi.',
            );

        $this->assertDatabaseHas('users', ['id' => $staff->id]);
    }

    public function test_staff_without_transactions_can_be_deleted(): void
    {
        $staff = $this->createStaff('Kasir Tanpa Riwayat', 'kasir-tanpa-riwayat');

        $this->deleteJson("/api/admin/staf/{$staff->id}")
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertDatabaseMissing('users', ['id' => $staff->id]);
    }

    private function createStaff(string $name, string $username): User
    {
        return User::create([
            'name' => $name,
            'username' => $username,
            'email' => "{$username}@arenaps.com",
            'password' => 'PasswordLama123',
            'role' => 'staf',
        ]);
    }

    private function createTransaction(
        User $staff,
        UnitKonsol $unit,
        string $code,
        Carbon $createdAt,
    ): void {
        $transaction = TransaksiSewa::create([
            'kode_transaksi' => $code,
            'user_id' => $staff->id,
            'unit_konsol_id' => $unit->id,
            'nama_pelanggan' => 'Pelanggan Statistik',
            'waktu_mulai' => $createdAt,
            'durasi_menit' => 60,
            'biaya_sewa_ps' => 15000,
            'total_bayar' => 15000,
            'status_pembayaran' => 'lunas',
        ]);
        $transaction->forceFill(['created_at' => $createdAt])->saveQuietly();
    }
}
