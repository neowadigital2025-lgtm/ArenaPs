<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('unit_konsol', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ruangan_id')->constrained('ruangan')->restrictOnDelete();
            $table->foreignId('jenis_konsol_id')->constrained('jenis_konsol')->restrictOnDelete();
            $table->string('nama_unit', 50);
            $table->enum('status', ['tersedia', 'dipakai', 'perbaikan'])->default('tersedia');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('unit_konsol');
    }
};
