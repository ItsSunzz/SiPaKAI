<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Tabel master data aset TI (menggantikan assets)
        Schema::create('aset', function (Blueprint $table) {
            $table->id();
            $table->string('kode_aset', 100)->unique();   // ID Aset / No. Inventaris
            $table->string('nama');
            $table->string('tipe', 30)->nullable();        // Fisik | Jaringan | Informasi | dll
            $table->string('merk_tipe', 150)->nullable();
            $table->string('nomor_seri', 100)->nullable()->index();
            $table->string('lokasi')->nullable();
            $table->decimal('nilai_buku', 16, 2)->nullable();
            $table->string('status', 25)->default('active'); // active | awaiting_destruction | destroyed | unfit
            $table->string('nama_pemegang')->nullable();     // Pemegang terakhir dari BAST
            $table->string('nipp_pemegang', 50)->nullable();
            $table->timestamps();

            $table->index('status');
        });

        // Tabel rincian item dokumen (menggantikan document_items)
        Schema::create('item_dokumen', function (Blueprint $table) {
            $table->id();
            $table->foreignId('dokumen_id')->constrained('dokumen')->cascadeOnDelete();
            $table->unsignedInteger('baris_ke');
            $table->foreignId('aset_id')->nullable()->constrained('aset');
            $table->json('snapshot_aset')->nullable();     // snapshot data aset saat dokumen dibuat
            $table->unsignedInteger('jumlah')->nullable();
            $table->text('alasan')->nullable();            // alasan pemusnahan (DSP-01)
            $table->string('metode')->nullable();          // metode pemusnahan (DSP-02)
            $table->string('lokasi')->nullable();          // lokasi aset (DSP-03)
            $table->text('catatan')->nullable();           // keterangan
            $table->string('nama_aplikasi', 150)->nullable(); // HO-02
            $table->string('username_aplikasi', 150)->nullable();
            $table->text('password_aplikasi')->nullable();    // terenkripsi
            $table->timestamps();

            $table->unique(['dokumen_id', 'baris_ke']);
            $table->index('aset_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('item_dokumen');
        Schema::dropIfExists('aset');
    }
};
