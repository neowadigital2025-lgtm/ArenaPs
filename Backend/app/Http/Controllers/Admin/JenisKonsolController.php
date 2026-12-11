<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\JenisKonsol;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class JenisKonsolController extends Controller
{
    public function index(): JsonResponse
    {
        $jenisKonsol = JenisKonsol::query()
            ->orderBy('nama_jenis')
            ->get();

        return $this->successResponse('Daftar jenis konsol berhasil dimuat.', $jenisKonsol);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validatePayload($request, [
            'nama_jenis' => ['required', 'string', 'max:50'],
            'harga_per_jam' => ['required', 'integer', 'min:1'],
        ]);

        if ($data instanceof JsonResponse) {
            return $data;
        }

        if ($this->hasDuplicateName($data['nama_jenis'])) {
            return $this->errorResponse(
                'Nama jenis konsol sudah digunakan.',
                ['nama_jenis' => ['Jenis konsol dengan nama tersebut sudah terdaftar.']],
                422,
            );
        }

        $jenisKonsol = JenisKonsol::create($data);

        return $this->successResponse('Jenis konsol berhasil ditambahkan.', $jenisKonsol, 201);
    }

    public function show(string $id): JsonResponse
    {
        $jenisKonsol = JenisKonsol::find($id);
        if (!$jenisKonsol) {
            return $this->errorResponse('Jenis konsol tidak ditemukan.', [], 404);
        }

        return $this->successResponse('Detail jenis konsol berhasil dimuat.', $jenisKonsol);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $jenisKonsol = JenisKonsol::find($id);
        if (!$jenisKonsol) {
            return $this->errorResponse('Jenis konsol tidak ditemukan.', [], 404);
        }

        $data = $this->validatePayload($request, [
            'nama_jenis' => ['required', 'string', 'max:50'],
            'harga_per_jam' => ['required', 'integer', 'min:1'],
        ]);

        if ($data instanceof JsonResponse) {
            return $data;
        }

        if ($this->hasDuplicateName($data['nama_jenis'], $jenisKonsol->id)) {
            return $this->errorResponse(
                'Nama jenis konsol sudah digunakan.',
                ['nama_jenis' => ['Jenis konsol dengan nama tersebut sudah terdaftar.']],
                422,
            );
        }

        $jenisKonsol->update($data);

        return $this->successResponse('Jenis konsol berhasil diperbarui.', $jenisKonsol->fresh());
    }

    public function destroy(string $id): JsonResponse
    {
        $jenisKonsol = JenisKonsol::find($id);
        if (!$jenisKonsol) {
            return $this->errorResponse('Jenis konsol tidak ditemukan.', [], 404);
        }

        if ($jenisKonsol->unitKonsol()->exists()) {
            return $this->errorResponse(
                'Jenis konsol tidak dapat dihapus karena masih digunakan oleh unit konsol.',
                [],
                409,
            );
        }

        $jenisKonsol->delete();

        return $this->successResponse('Jenis konsol berhasil dihapus.');
    }

    private function hasDuplicateName(string $namaJenis, int|string|null $ignoreId = null): bool
    {
        $query = JenisKonsol::query()
            ->whereRaw('LOWER(TRIM(nama_jenis)) = ?', [mb_strtolower(trim($namaJenis))]);

        if ($ignoreId !== null) {
            $query->where('id', '!=', $ignoreId);
        }

        return $query->exists();
    }
}
