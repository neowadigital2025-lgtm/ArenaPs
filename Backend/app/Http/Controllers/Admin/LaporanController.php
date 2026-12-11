<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\TransaksiSewa;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class LaporanController extends Controller
{
    public function pemasukan(Request $request): JsonResponse
    {
        $dateRange = $this->resolveDateRange($request);
        if ($dateRange instanceof JsonResponse) {
            return $dateRange;
        }

        [$startDate, $endDate] = $dateRange;
        $transactions = TransaksiSewa::query()
            ->where('status_pembayaran', 'lunas')
            ->whereBetween('waktu_mulai', [$startDate, $endDate]);

        $totalPendapatan = (int) (clone $transactions)->sum('total_bayar');
        $pendapatanSewa = (int) (clone $transactions)->sum('biaya_sewa_ps');
        $pendapatanProduk = (int) DB::table('detail_pesanan')
            ->join('transaksi_sewa', 'transaksi_sewa.id', '=', 'detail_pesanan.transaksi_sewa_id')
            ->where('transaksi_sewa.status_pembayaran', 'lunas')
            ->whereBetween('transaksi_sewa.waktu_mulai', [$startDate, $endDate])
            ->sum('detail_pesanan.subtotal');

        $dailyTotals = (clone $transactions)
            ->selectRaw('DATE(waktu_mulai) as tanggal, SUM(total_bayar) as total')
            ->groupByRaw('DATE(waktu_mulai)')
            ->orderBy('tanggal')
            ->pluck('total', 'tanggal');

        $grafikHarian = [];
        for ($date = $startDate->copy()->startOfDay(); $date->lte($endDate); $date->addDay()) {
            $tanggal = $date->toDateString();
            $grafikHarian[] = [
                'tanggal' => $tanggal,
                'total' => (int) ($dailyTotals[$tanggal] ?? 0),
            ];
        }

        return $this->successResponse(
            'Laporan pemasukan berhasil dimuat. Metode pembayaran belum tersedia pada data transaksi.',
            [
                'start_date' => $startDate->toDateString(),
                'end_date' => $endDate->toDateString(),
                'total_pendapatan' => $totalPendapatan,
                'pendapatan_tunai' => null,
                'pendapatan_qris' => null,
                'metode_pembayaran_tersedia' => false,
                'pendapatan_sewa' => $pendapatanSewa,
                'pendapatan_produk' => $pendapatanProduk,
                'grafik_harian' => $grafikHarian,
            ],
        );
    }

    public function riwayatTransaksi(Request $request): JsonResponse
    {
        $dateRange = $this->resolveDateRange($request);
        if ($dateRange instanceof JsonResponse) {
            return $dateRange;
        }

        [$startDate, $endDate] = $dateRange;
        $transactions = TransaksiSewa::query()
            ->with([
                'user:id,name',
                'unitKonsol:id,nama_unit,jenis_konsol_id',
                'unitKonsol.jenisKonsol:id,nama_jenis',
                'detailPesanan:id,transaksi_sewa_id,produk_id,qty,harga_satuan,subtotal',
                'detailPesanan.produkTambahan:id,nama_produk',
            ])
            ->where('status_pembayaran', 'lunas')
            ->whereBetween('waktu_mulai', [$startDate, $endDate])
            ->latest('waktu_mulai')
            ->get()
            ->map(function (TransaksiSewa $transaction): array {
                return [
                    ...$transaction->toArray(),
                    'metode_pembayaran' => null,
                ];
            });

        return $this->successResponse(
            'Riwayat transaksi lunas berhasil dimuat. Metode pembayaran belum tersedia pada data transaksi.',
            $transactions,
        );
    }

    private function resolveDateRange(Request $request): array|JsonResponse
    {
        $dates = $this->validatePayload($request, [
            'start_date' => ['nullable', 'date_format:Y-m-d'],
            'end_date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        if ($dates instanceof JsonResponse) {
            return $dates;
        }

        $startDate = isset($dates['start_date'])
            ? Carbon::createFromFormat('Y-m-d', $dates['start_date'])->startOfDay()
            : now()->startOfMonth();
        $endDate = isset($dates['end_date'])
            ? Carbon::createFromFormat('Y-m-d', $dates['end_date'])->endOfDay()
            : now()->endOfMonth();

        if ($startDate->gt($endDate)) {
            return $this->errorResponse(
                'Tanggal awal tidak boleh melewati tanggal akhir.',
                ['end_date' => ['Tanggal akhir harus sama dengan atau setelah tanggal awal.']],
                422,
            );
        }

        return [$startDate, $endDate];
    }
}
