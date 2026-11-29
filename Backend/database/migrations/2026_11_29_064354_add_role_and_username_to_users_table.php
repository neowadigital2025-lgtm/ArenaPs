<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Ubah kolom 'name' bawaan Laravel atau biarkan tetap 'name' (di bawah ini tetap memakai 'name' agar cocok dengan Auth bawaan)
            $table->string('username', 50)->unique()->after('name');
            $table->enum('role', ['admin', 'staf'])->default('staf')->after('password');
            
            // Opsional: buat email boleh kosong jika login hanya pakai username/password
            $table->string('email')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['username', 'role']);
            $table->string('email')->nullable(false)->change();
        });
    }
};
