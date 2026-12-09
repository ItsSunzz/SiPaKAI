<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Penomoran berurutan per jenis dokumen dan tahun (menggantikan document_sequences)
        Schema::create('urutan_dokumen', function (Blueprint $table) {
            $table->id();
            $table->string('tipe_dokumen', 10);
            $table->unsignedSmallInteger('tahun');
            $table->unsignedInteger('nomor_terakhir')->default(0);
            $table->timestamps();

            $table->unique(['tipe_dokumen', 'tahun']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('urutan_dokumen');
    }
};
