<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens; // <-- 1. Tambahkan baris ini


class User extends Authenticatable
{
    use Notifiable;
    use HasApiTokens;
    

    protected $fillable = [
        'name',
        'username',
        'email',
        'password',
        'role',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
        ];
    }

    public function transaksiSewa()
    {
        return $this->hasMany(TransaksiSewa::class, 'user_id');
    }
}
