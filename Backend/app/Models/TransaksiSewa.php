<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TransaksiSewa extends Model
{
    protected $table = 'transaksi_sewa';

    protected $fillable = [
        'kode_transaksi',
        'user_id',
        'unit_konsol_id',
        'nama_pelanggan',
        'waktu_mulai',
        'waktu_selesai',
        'durasi_menit',
        'biaya_sewa_ps',
        'total_bayar',
        'status_pembayaran',
    ];

    protected function casts(): array
    {
        return [
            'waktu_mulai' => 'datetime',
            'waktu_selesai' => 'datetime',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function unitKonsol()
    {
        return $this->belongsTo(UnitKonsol::class, 'unit_konsol_id');
    }

    public function detailPesanan()
    {
        return $this->hasMany(DetailPesanan::class, 'transaksi_sewa_id');
    }
}
