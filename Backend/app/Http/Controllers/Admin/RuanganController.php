<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Ruangan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RuanganController extends Controller
{
    public function index(): JsonResponse
    {
        $ruangan = Ruangan::query()
            ->withCount('unitKonsol')
            ->orderBy('nama_ruangan')
            ->get();

        return $this->successResponse('Daftar ruangan berhasil dimuat.', $ruangan);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validatePayload($request, [
            'nama_ruangan' => ['required', 'string', 'max:50'],
            'tipe_ruangan' => ['required', 'in:reguler,vip'],
            'kapasitas_unit' => ['required', 'integer', 'min:1'],
        ]);

        if ($data instanceof JsonResponse) {
            return $data;
        }

        $data['nama_ruangan'] = trim($data['nama_ruangan']);

        if ($this->hasDuplicateRoomName($data['nama_ruangan'])) {
            return $this->errorResponse(
                'Nama ruangan sudah digunakan.',
                ['nama_ruangan' => ['Ruangan dengan nama tersebut sudah terdaftar.']],
                422,
            );
        }

        $ruangan = Ruangan::create($data)->loadCount('unitKonsol');

        return $this->successResponse('Ruangan berhasil ditambahkan.', $ruangan, 201);
    }

    public function show(string $id): JsonResponse
    {
        $ruangan = Ruangan::query()
            ->withCount('unitKonsol')
            ->find($id);

        if (!$ruangan) {
            return $this->errorResponse('Ruangan tidak ditemukan.', [], 404);
        }

        return $this->successResponse('Detail ruangan berhasil dimuat.', $ruangan);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $ruangan = Ruangan::find($id);
        if (!$ruangan) {
            return $this->errorResponse('Ruangan tidak ditemukan.', [], 404);
        }

        $data = $this->validatePayload($request, [
            'nama_ruangan' => ['required', 'string', 'max:50'],
            'tipe_ruangan' => ['required', 'in:reguler,vip'],
            'kapasitas_unit' => ['required', 'integer', 'min:1'],
        ]);

        if ($data instanceof JsonResponse) {
            return $data;
        }

        $data['nama_ruangan'] = trim($data['nama_ruangan']);

        if ($this->hasDuplicateRoomName($data['nama_ruangan'], $ruangan->id)) {
            return $this->errorResponse(
                'Nama ruangan sudah digunakan.',
                ['nama_ruangan' => ['Ruangan dengan nama tersebut sudah terdaftar.']],
                422,
            );
        }

        $capacity = (int) $data['kapasitas_unit'];
        $isReducingCapacity = $capacity < (int) $ruangan->kapasitas_unit;

        if (
            $isReducingCapacity
            && $ruangan->unitKonsol()
                ->where('is_active', true)
                ->where('status', 'dipakai')
                ->exists()
        ) {
            return $this->errorResponse(
                'Kapasitas tidak dapat dikurangi saat ada unit yang sedang dipakai.',
                ['kapasitas_unit' => ['Tunggu sampai semua unit selesai digunakan.']],
                422,
            );
        }

        $unitCount = $ruangan->unitKonsol()
            ->where('is_active', true)
            ->count();
        if ($unitCount > $capacity) {
            return $this->errorResponse(
                'Kapasitas tidak dapat lebih kecil dari jumlah unit terpasang.',
                ['kapasitas_unit' => ['Kurangi jumlah unit terpasang terlebih dahulu.']],
                422,
            );
        }

        $ruangan->update($data);

        return $this->successResponse(
            'Ruangan berhasil diperbarui.',
            $ruangan->fresh()->loadCount('unitKonsol'),
        );
    }

    public function destroy(string $id): JsonResponse
    {
        $ruangan = Ruangan::find($id);
        if (!$ruangan) {
            return $this->errorResponse('Ruangan tidak ditemukan.', [], 404);
        }

        if ($ruangan->unitKonsol()->exists()) {
            return $this->errorResponse(
                'Ruangan tidak dapat dihapus karena masih memiliki unit konsol.',
                [],
                409,
            );
        }

        $ruangan->delete();

        return $this->successResponse('Ruangan berhasil dihapus.');
    }

    private function hasDuplicateRoomName(string $roomName, int|string|null $ignoreId = null): bool
    {
        $query = Ruangan::query()
            ->whereRaw('LOWER(TRIM(nama_ruangan)) = ?', [mb_strtolower(trim($roomName))]);

        if ($ignoreId !== null) {
            $query->where('id', '!=', $ignoreId);
        }

        return $query->exists();
    }
}
