<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DetailPesanan extends Model
{
    protected $table = 'detail_pesanan';

    protected $fillable = [
        'transaksi_sewa_id',
        'produk_id',
        'qty',
        'harga_satuan',
        'subtotal',
    ];

    public function transaksiSewa()
    {
        return $this->belongsTo(TransaksiSewa::class, 'transaksi_sewa_id');
    }

    public function produk()
    {
        return $this->belongsTo(ProdukTambahan::class, 'produk_id');
    }

    public function produkTambahan()
    {
        return $this->belongsTo(ProdukTambahan::class, 'produk_id');
    }
}
