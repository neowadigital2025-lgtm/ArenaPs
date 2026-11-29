<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class JenisKonsol extends Model
{
    protected $table = 'jenis_konsol';

    protected $fillable = [
        'nama_jenis',
        'harga_per_jam',
    ];

    public function unitKonsol()
    {
        return $this->hasMany(UnitKonsol::class, 'jenis_konsol_id');
    }
}
