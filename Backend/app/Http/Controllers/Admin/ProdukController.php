<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ProdukTambahan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ProdukController extends Controller
{
    public function index(): JsonResponse
    {
        $produk = ProdukTambahan::query()
            ->orderBy('stok')
            ->orderBy('nama_produk')
            ->get();

        return $this->successResponse('Daftar produk berhasil dimuat.', $produk);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validatePayload($request, [
            'nama_produk' => [
                'required',
                'string',
                'max:100',
                Rule::unique('produk_tambahan', 'nama_produk'),
            ],
            'harga' => ['required', 'integer', 'min:0'],
            'stok' => ['required', 'integer', 'min:0'],
        ]);

        if ($data instanceof JsonResponse) {
            return $data;
        }

        $produk = ProdukTambahan::create($data);

        return $this->successResponse('Produk berhasil ditambahkan.', $produk, 201);
    }

    public function show(string $id): JsonResponse
    {
        $produk = ProdukTambahan::find($id);
        if (!$produk) {
            return $this->errorResponse('Produk tidak ditemukan.', [], 404);
        }

        return $this->successResponse('Detail produk berhasil dimuat.', $produk);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $produk = ProdukTambahan::find($id);
        if (!$produk) {
            return $this->errorResponse('Produk tidak ditemukan.', [], 404);
        }

        $fieldRequirement = $request->isMethod('patch') ? 'sometimes' : 'required';
        $data = $this->validatePayload($request, [
            'nama_produk' => [
                $fieldRequirement,
                'string',
                'max:100',
                Rule::unique('produk_tambahan', 'nama_produk')->ignore($produk->id),
            ],
            'harga' => [$fieldRequirement, 'integer', 'min:0'],
            'stok' => [$fieldRequirement, 'integer', 'min:0'],
        ]);

        if ($data instanceof JsonResponse) {
            return $data;
        }

        if ($data === []) {
            return $this->errorResponse(
                'Minimal satu data produk harus dikirim.',
                ['data' => ['Isi nama produk, harga, atau stok yang ingin diperbarui.']],
                422,
            );
        }

        $produk->update($data);

        return $this->successResponse(
            'Produk berhasil diperbarui.',
            $produk->fresh(),
        );
    }

    public function destroy(string $id): JsonResponse
    {
        $produk = ProdukTambahan::find($id);
        if (!$produk) {
            return $this->errorResponse('Produk tidak ditemukan.', [], 404);
        }

        if ($produk->detailPesanan()->exists()) {
            return $this->errorResponse(
                'Produk tidak dapat dihapus karena sudah tercatat pada riwayat pesanan. Atur stok menjadi 0 sebagai gantinya.',
                [],
                409,
            );
        }

        $produk->delete();

        return $this->successResponse('Produk berhasil dihapus.');
    }
}
