<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class StafController extends Controller
{
    private const ACTIVE_THRESHOLD_MINUTES = 5;

    public function index(): JsonResponse
    {
        $now = now();
        $staff = User::query()
            ->where('role', 'staf')
            ->select(['users.id', 'users.name', 'users.username', 'users.email', 'users.role', 'users.created_at'])
            ->withCount('transaksiSewa')
            ->withCount('tokens')
            ->selectSub(
                DB::table('sessions')
                    ->selectRaw('MAX(last_activity)')
                    ->whereColumn('sessions.user_id', 'users.id'),
                'last_activity',
            )
            ->latest('users.created_at')
            ->get()
            ->map(function (User $member): array {
                $isOnline = (int) $member->tokens_count > 0;
                $sessionTimestamp = $member->getAttribute('last_activity');
                $logoutTimestamp = Cache::get('staff:last_logout:'.$member->id);
                $wasLoggedOut = $logoutTimestamp !== null
                    && (
                        $sessionTimestamp === null
                        || (int) $sessionTimestamp <= (int) $logoutTimestamp
                    );
                $timestamp = $wasLoggedOut ? $logoutTimestamp : $sessionTimestamp;
                $lastActiveAt = $timestamp !== null
                    ? Carbon::createFromTimestamp((int) $timestamp)
                    : null;
                $isActive = !$wasLoggedOut
                    && $lastActiveAt !== null
                    && $lastActiveAt->greaterThanOrEqualTo(
                        now()->subMinutes(self::ACTIVE_THRESHOLD_MINUTES),
                    );

                return [
                    ...$this->staffData($member),
                    'transaksi_sewa_count' => (int) $member->transaksi_sewa_count,
                    'tokens_count' => (int) $member->tokens_count,
                    'is_online' => $isOnline,
                    'last_active_at' => $lastActiveAt?->toIso8601String(),
                    'is_active' => $isActive,
                    'activity_status' => $wasLoggedOut
                        ? 'logged_out'
                        : ($lastActiveAt === null ? 'never_active' : ($isActive ? 'active' : 'inactive')),
                ];
            });

        $mostActiveStaff = User::query()
            ->where('role', 'staf')
            ->withCount([
                'transaksiSewa as transaksi_bulan_ini_count' => function ($query) use ($now): void {
                    $query->whereMonth('created_at', $now->month)
                        ->whereYear('created_at', $now->year);
                },
            ])
            ->orderByDesc('transaksi_bulan_ini_count')
            ->orderBy('name')
            ->first();

        $transactionsToday = DB::table('transaksi_sewa')
            ->join('users', 'users.id', '=', 'transaksi_sewa.user_id')
            ->where('users.role', 'staf')
            ->whereDate('transaksi_sewa.created_at', $now->toDateString())
            ->count();

        return $this->successResponse('Daftar staf berhasil dimuat.', [
            'staff' => $staff,
            'summary' => [
                'total_staf' => User::query()->where('role', 'staf')->count(),
                'staf_teraktif' => $mostActiveStaff && $mostActiveStaff->transaksi_bulan_ini_count > 0
                    ? [
                        'nama' => $mostActiveStaff->name,
                        'jumlah_transaksi' => (int) $mostActiveStaff->transaksi_bulan_ini_count,
                    ]
                    : null,
                'transaksi_hari_ini' => $transactionsToday,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validatePayload($request, [
            'name' => ['required', 'string', 'max:255'],
            'username' => [
                'required',
                'string',
                'max:50',
                Rule::unique('users', 'username'),
            ],
            'email' => [
                'required',
                'email',
                'max:255',
                Rule::unique('users', 'email'),
            ],
            'password' => [
                'required',
                'string',
                Password::min(8)->mixedCase()->numbers(),
            ],
        ]);

        if ($data instanceof JsonResponse) {
            return $data;
        }

        $staff = User::create([
            'name' => $data['name'],
            'username' => $data['username'],
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
            'role' => 'staf',
        ]);

        return $this->successResponse(
            'Akun staf berhasil ditambahkan.',
            $this->staffData($staff),
            201,
        );
    }

    public function show(string $id): JsonResponse
    {
        $staff = User::query()
            ->where('role', 'staf')
            ->find($id);

        if (!$staff) {
            return $this->errorResponse('Akun staf tidak ditemukan.', [], 404);
        }

        return $this->successResponse(
            'Detail akun staf berhasil dimuat.',
            $this->staffData($staff),
        );
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $staff = User::query()
            ->where('role', 'staf')
            ->find($id);

        if (!$staff) {
            return $this->errorResponse('Akun staf tidak ditemukan.', [], 404);
        }

        $data = $this->validatePayload($request, [
            'name' => ['required', 'string', 'max:255'],
            'username' => [
                'required',
                'string',
                'max:50',
                Rule::unique('users', 'username')->ignore($staff->id),
            ],
            'email' => [
                'required',
                'email',
                'max:255',
                Rule::unique('users', 'email')->ignore($staff->id),
            ],
            'password' => [
                'nullable',
                'string',
                Password::min(8)->mixedCase()->numbers(),
            ],
            'admin_password' => ['required_with:password', 'string'],
        ]);

        if ($data instanceof JsonResponse) {
            return $data;
        }

        $newPassword = $data['password'] ?? null;
        $adminPassword = $data['admin_password'] ?? null;
        unset($data['password'], $data['admin_password']);

        if ($newPassword !== null && $newPassword !== '') {
            $admin = $request->user();
            if (!$admin || !Hash::check($adminPassword ?? '', $admin->password)) {
                return $this->errorResponse(
                    'Password admin tidak sesuai.',
                    ['admin_password' => ['Password admin yang dimasukkan tidak benar.']],
                    422,
                );
            }

            $data['password'] = Hash::make($newPassword);
        }

        $staff->update($data);

        return $this->successResponse(
            $newPassword ? 'Data staf berhasil diperbarui dan password direset.' : 'Data staf berhasil diperbarui.',
            $this->staffData($staff->fresh()),
        );
    }

    public function destroy(string $id): JsonResponse
    {
        $staff = User::query()
            ->where('role', 'staf')
            ->find($id);

        if (!$staff) {
            return $this->errorResponse('Akun staf tidak ditemukan.', [], 404);
        }

        if ($staff->transaksiSewa()->exists()) {
            return $this->errorResponse(
                'Akun staf tidak dapat dihapus karena sudah mencatat transaksi.',
                [],
                409,
            );
        }

        Cache::forget('staff:last_logout:'.$staff->id);
        $staff->tokens()->delete();
        $staff->delete();

        return $this->successResponse('Akun staf berhasil dihapus.');
    }

    private function staffData(User $staff): array
    {
        return $staff->only([
            'id',
            'name',
            'username',
            'email',
            'role',
            'created_at',
        ]);
    }
}
