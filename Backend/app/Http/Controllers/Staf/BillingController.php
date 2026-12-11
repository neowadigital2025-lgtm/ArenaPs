<?php

namespace App\Http\Controllers\Staf;

use App\Http\Controllers\Controller;
use App\Models\DetailPesanan;
use App\Models\ProdukTambahan;
use App\Models\Ruangan;
use App\Models\TransaksiSewa;
use App\Models\UnitKonsol;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class BillingController extends Controller
{
    public function denahUnit(): JsonResponse
    {
        $ruangan = Ruangan::query()
            ->with([
                'unitKonsol' => fn ($query) => $query
                    ->where('is_active', true)
                    ->with([
                        'jenisKonsol',
                        'transaksiAktif.detailPesanan.produkTambahan',
                    ]),
            ])
            ->orderBy('nama_ruangan')
            ->get();

        $units = $ruangan->flatMap(fn (Ruangan $room) => $room->unitKonsol);

        return $this->successResponse('Denah unit berhasil dimuat.', [
            'summary' => [
                'total_unit' => $units->count(),
                'tersedia' => $units->where('status', 'tersedia')->count(),
                'dipakai' => $units->where('status', 'dipakai')->count(),
                'perbaikan' => $units->where('status', 'perbaikan')->count(),
            ],
            'ruangan' => $ruangan,
            'produk' => ProdukTambahan::query()
                ->where('stok', '>', 0)
                ->orderBy('nama_produk')
                ->get(),
        ]);
    }

    public function mulaiSewa(Request $request): JsonResponse
    {
        $validated = $this->validatePayload($request, [
            'unit_konsol_id' => ['required', 'integer', 'exists:unit_konsol,id'],
            'nama_pelanggan' => ['required', 'string', 'max:100'],
            'durasi_jam' => ['required', 'integer', 'min:1'],
            'metode_bayar' => ['required', 'in:tunai,qris'],
            'pesanan' => ['sometimes', 'array'],
            'pesanan.*.produk_id' => ['required', 'integer', 'distinct', 'exists:produk_tambahan,id'],
            'pesanan.*.qty' => ['required', 'integer', 'min:1'],
        ]);

        if ($validated instanceof JsonResponse) {
            return $validated;
        }

        $result = DB::transaction(function () use ($validated, $request) {
            $unit = UnitKonsol::with('jenisKonsol')
                ->lockForUpdate()
                ->findOrFail($validated['unit_konsol_id']);

            if (!$unit->is_active || $unit->status !== 'tersedia') {
                return $this->errorResponse(
                    'Unit konsol tidak tersedia untuk disewa.',
                    ['unit_konsol_id' => ['Pilih unit lain yang masih tersedia.']],
                    409,
                );
            }

            $orderItems = $validated['pesanan'] ?? [];
            $productIds = collect($orderItems)->pluck('produk_id')->all();
            $products = ProdukTambahan::query()
                ->whereIn('id', $productIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            foreach ($orderItems as $index => $item) {
                $product = $products->get($item['produk_id']);

                if (!$product) {
                    return $this->errorResponse(
                        'Produk pesanan tidak ditemukan.',
                        ["pesanan.{$index}.produk_id" => ['Pilih produk yang tersedia.']],
                        422,
                    );
                }

                if ($product->stok < $item['qty']) {
                    return $this->errorResponse(
                        "Stok {$product->nama_produk} tidak mencukupi.",
                        ["pesanan.{$index}.qty" => ['Kurangi jumlah produk atau hapus dari pesanan.']],
                        422,
                    );
                }
            }

            $durasiMenit = $validated['durasi_jam'] * 60;
            $biayaSewa = $unit->jenisKonsol->harga_per_jam * $validated['durasi_jam'];
            $totalPesanan = 0;

            foreach ($orderItems as $item) {
                $product = $products->get($item['produk_id']);
                $subtotal = $product->harga * $item['qty'];
                $product->decrement('stok', $item['qty']);
                $totalPesanan += $subtotal;
            }

            do {
                $kodeTransaksi = 'TRX-'.now()->format('Ymd').'-'.Str::upper(Str::random(6));
            } while (TransaksiSewa::query()->where('kode_transaksi', $kodeTransaksi)->exists());

            $waktuMulai = now();
            $transaksi = TransaksiSewa::create([
                'kode_transaksi' => $kodeTransaksi,
                'user_id' => $request->user()->id,
                'unit_konsol_id' => $unit->id,
                'nama_pelanggan' => $validated['nama_pelanggan'],
                'waktu_mulai' => $waktuMulai,
                'waktu_selesai' => null,
                'durasi_menit' => $durasiMenit,
                'biaya_sewa_ps' => $biayaSewa,
                'total_bayar' => $biayaSewa + $totalPesanan,
                'status_pembayaran' => 'lunas',
            ]);

            foreach ($orderItems as $item) {
                $product = $products->get($item['produk_id']);

                DetailPesanan::create([
                    'transaksi_sewa_id' => $transaksi->id,
                    'produk_id' => $product->id,
                    'qty' => $item['qty'],
                    'harga_satuan' => $product->harga,
                    'subtotal' => $product->harga * $item['qty'],
                ]);
            }

            $unit->status = 'dipakai';
            $unit->save();

            return [
                'transaksi' => $transaksi->load([
                    'detailPesanan.produkTambahan',
                    'unitKonsol.ruangan',
                    'unitKonsol.jenisKonsol',
                ]),
                'metode_bayar' => $validated['metode_bayar'],
            ];
        });

        if ($result instanceof JsonResponse) {
            return $result;
        }

        return $this->successResponse('Pembayaran lunas dan sesi bilik berhasil dimulai.', $result, 201);
    }

    public function selesaiSewa(string $id): JsonResponse
    {
        $result = DB::transaction(function () use ($id) {
            $transaksi = TransaksiSewa::query()
                ->lockForUpdate()
                ->find($id);

            if (!$transaksi) {
                return $this->errorResponse('Transaksi tidak ditemukan.', [], 404);
            }

            if ($transaksi->waktu_selesai !== null) {
                return $this->errorResponse('Sesi sewa ini sudah selesai.', [], 409);
            }

            $unit = UnitKonsol::query()
                ->lockForUpdate()
                ->find($transaksi->unit_konsol_id);

            if (!$unit) {
                return $this->errorResponse('Unit konsol transaksi tidak ditemukan.', [], 409);
            }

            $transaksi->waktu_selesai = now();
            $transaksi->save();

            $unit->status = 'tersedia';
            $unit->save();

            return [
                'transaksi' => $transaksi->fresh(),
                'status' => 'selesai',
            ];
        });

        if ($result instanceof JsonResponse) {
            return $result;
        }

        return $this->successResponse('Sesi sewa berhasil diselesaikan.', $result);
    }
}
