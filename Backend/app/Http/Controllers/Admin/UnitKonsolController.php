<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\JenisKonsol;
use App\Models\Ruangan;
use App\Models\UnitKonsol;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class UnitKonsolController extends Controller
{
    public function index(): JsonResponse
    {
        $unitKonsol = UnitKonsol::query()
            ->with(['ruangan', 'jenisKonsol'])
            ->orderBy('nama_unit')
            ->get();

        return $this->successResponse('Daftar unit konsol berhasil dimuat.', $unitKonsol);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validatePayload($request, [
            'ruangan_id' => ['required', 'integer', 'exists:ruangan,id'],
            'jenis_konsol_id' => ['required', 'integer', 'exists:jenis_konsol,id'],
            'nama_unit' => ['required', 'string', 'max:50'],
            'status' => ['required', 'in:tersedia,perbaikan'],
        ]);

        if ($data instanceof JsonResponse) {
            return $data;
        }

        return DB::transaction(function () use ($data): JsonResponse {
            $ruangan = Ruangan::query()
                ->lockForUpdate()
                ->find($data['ruangan_id']);

            if (!$ruangan) {
                return $this->errorResponse('Ruangan tidak ditemukan.', [], 404);
            }

            $compatibilityError = $this->validateRoomConsoleCompatibility(
                $ruangan,
                $data['jenis_konsol_id'],
            );
            if ($compatibilityError) {
                return $compatibilityError;
            }

            $unitCount = UnitKonsol::query()
                ->where('ruangan_id', $ruangan->id)
                ->where('is_active', true)
                ->count();

            if ($unitCount >= $ruangan->kapasitas_unit) {
                return $this->errorResponse(
                    'Kapasitas ruangan sudah penuh.',
                    ['ruangan_id' => ['Pilih ruangan lain atau tambah kapasitas ruangan.']],
                    422,
                );
            }

            $unitKonsol = UnitKonsol::create($data)
                ->load(['ruangan', 'jenisKonsol']);

            return $this->successResponse('Unit konsol berhasil ditambahkan.', $unitKonsol, 201);
        });
    }

    public function show(string $id): JsonResponse
    {
        $unitKonsol = UnitKonsol::query()
            ->with(['ruangan', 'jenisKonsol'])
            ->find($id);

        if (!$unitKonsol) {
            return $this->errorResponse('Unit konsol tidak ditemukan.', [], 404);
        }

        return $this->successResponse('Detail unit konsol berhasil dimuat.', $unitKonsol);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $unitKonsol = UnitKonsol::find($id);
        if (!$unitKonsol) {
            return $this->errorResponse('Unit konsol tidak ditemukan.', [], 404);
        }

        $data = $this->validatePayload($request, [
            'ruangan_id' => ['required', 'integer', 'exists:ruangan,id'],
            'jenis_konsol_id' => ['required', 'integer', 'exists:jenis_konsol,id'],
            'nama_unit' => ['required', 'string', 'max:50'],
            'status' => ['required', 'in:tersedia,dipakai,perbaikan'],
        ]);

        if ($data instanceof JsonResponse) {
            return $data;
        }

        if (
            ($unitKonsol->status === 'dipakai' && $data['status'] !== 'dipakai')
            || ($unitKonsol->status !== 'dipakai' && $data['status'] === 'dipakai')
        ) {
            return $this->errorResponse(
                'Status Dipakai hanya dapat diubah melalui proses transaksi sewa.',
                ['status' => ['Selesaikan atau mulai transaksi melalui alur transaksi sewa.']],
                422,
            );
        }

        return DB::transaction(function () use ($data, $unitKonsol): JsonResponse {
            $ruangan = Ruangan::query()
                ->lockForUpdate()
                ->find($data['ruangan_id']);

            if (!$ruangan) {
                return $this->errorResponse('Ruangan tidak ditemukan.', [], 404);
            }

            $compatibilityError = $this->validateRoomConsoleCompatibility(
                $ruangan,
                $data['jenis_konsol_id'],
            );
            if ($compatibilityError) {
                return $compatibilityError;
            }

            $unitCount = UnitKonsol::query()
                ->where('ruangan_id', $ruangan->id)
                ->where('is_active', true)
                ->where('id', '!=', $unitKonsol->id)
                ->count();

            if ($unitCount >= $ruangan->kapasitas_unit) {
                return $this->errorResponse(
                    'Kapasitas ruangan sudah penuh.',
                    ['ruangan_id' => ['Pilih ruangan lain atau tambah kapasitas ruangan.']],
                    422,
                );
            }

            $unitKonsol->update($data);

            return $this->successResponse(
                'Unit konsol berhasil diperbarui.',
                $unitKonsol->fresh()->load(['ruangan', 'jenisKonsol']),
            );
        });
    }

    public function destroy(string $id): JsonResponse
    {
        $unitKonsol = UnitKonsol::find($id);
        if (!$unitKonsol) {
            return $this->errorResponse('Unit konsol tidak ditemukan.', [], 404);
        }

        if ($unitKonsol->status === 'dipakai') {
            return $this->errorResponse(
                'Unit konsol yang sedang dipakai tidak dapat dihapus.',
                [],
                409,
            );
        }

        if ($unitKonsol->transaksiSewa()->exists()) {
            $unitKonsol->update(['is_active' => false]);

            return $this->successResponse(
                'Unit konsol dinonaktifkan karena memiliki riwayat transaksi.',
                $unitKonsol->fresh()->load(['ruangan', 'jenisKonsol']),
            );
        }

        $unitKonsol->delete();

        return $this->successResponse('Unit konsol berhasil dihapus.');
    }

    private function validateRoomConsoleCompatibility(
        Ruangan $ruangan,
        int|string $jenisKonsolId,
    ): ?JsonResponse {
        $jenisKonsol = JenisKonsol::query()->find($jenisKonsolId);

        if (!$jenisKonsol) {
            return $this->errorResponse('Jenis konsol tidak ditemukan.', [], 404);
        }

        $isVipConsole = str_contains(strtolower($jenisKonsol->nama_jenis), 'vip');
        $isVipRoom = $ruangan->tipe_ruangan === 'vip';

        if ($isVipConsole !== $isVipRoom) {
            return $this->errorResponse(
                'Jenis konsol tidak sesuai dengan tipe ruangan yang dipilih (VIP harus di ruangan VIP, Reguler di ruangan Reguler).',
                ['jenis_konsol_id' => ['Pilih jenis konsol yang sesuai dengan tipe ruangan.']],
                422,
            );
        }

        return null;
    }
}
