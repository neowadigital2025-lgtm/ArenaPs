<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Ruangan extends Model
{
    protected $table = 'ruangan';

    protected $fillable = [
        'nama_ruangan',
        'tipe_ruangan',
        'kapasitas_unit',
    ];

    public function unitKonsol()
    {
        return $this->hasMany(UnitKonsol::class, 'ruangan_id');
    }
}
