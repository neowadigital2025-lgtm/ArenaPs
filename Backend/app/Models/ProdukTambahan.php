<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProdukTambahan extends Model
{
    protected $table = 'produk_tambahan';

    protected $fillable = [
        'nama_produk',
        'harga',
        'stok',
    ];

    public function detailPesanan()
    {
        return $this->hasMany(DetailPesanan::class, 'produk_id');
    }
}
