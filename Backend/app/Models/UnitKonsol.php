<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UnitKonsol extends Model
{
    protected $table = 'unit_konsol';

    protected $fillable = [
        'ruangan_id',
        'jenis_konsol_id',
        'nama_unit',
        'status',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function ruangan()
    {
        return $this->belongsTo(Ruangan::class, 'ruangan_id');
    }

    public function jenisKonsol()
    {
        return $this->belongsTo(JenisKonsol::class, 'jenis_konsol_id');
    }

    public function transaksiSewa()
    {
        return $this->hasMany(TransaksiSewa::class, 'unit_konsol_id');
    }

    public function transaksiAktif()
    {
        return $this->hasOne(TransaksiSewa::class, 'unit_konsol_id')
            ->whereNull('waktu_selesai')
            ->latestOfMany();
    }
}
