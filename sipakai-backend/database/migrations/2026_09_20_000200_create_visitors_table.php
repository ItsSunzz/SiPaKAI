<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('tamu')) {
            Schema::create('tamu', function (Blueprint $table) {
                $table->id();
                $table->date('tanggal_kunjungan');
                $table->string('nomor_kartu_tamu', 50);
                $table->string('nama');
                $table->string('instansi')->nullable();
                $table->string('keperluan');
                $table->string('tujuan_nama');
                $table->string('telepon', 30)->nullable();
                $table->time('jam_masuk');
                $table->time('jam_keluar')->nullable();
                $table->string('ttd_tamu_path');
                $table->string('ttd_petugas_path')->nullable();
                $table->char('checkout_token_hash', 64)->unique();
                $table->foreignId('divalidasi_oleh')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('divalidasi_pada')->nullable();
                $table->timestamps();

                $table->index('tanggal_kunjungan');
            });
        }

        try {
            DB::statement('CREATE VIEW IF NOT EXISTS visitors AS SELECT id, tanggal_kunjungan AS visit_date, nomor_kartu_tamu AS visitor_card_no, nama AS name, instansi AS institution, keperluan AS purpose, tujuan_nama AS host_name, telepon AS phone, jam_masuk AS time_in, jam_keluar AS time_out, ttd_tamu_path AS visitor_signature_path, ttd_petugas_path AS officer_signature_path, checkout_token_hash, divalidasi_oleh AS validated_by, divalidasi_pada AS validated_at, created_at, updated_at FROM tamu');
        } catch (Throwable $e) {
        }
    }

    public function down(): void
    {
        try {
            DB::statement('DROP VIEW IF EXISTS visitors');
        } catch (Throwable $e) {
        }
        Schema::dropIfExists('tamu');
    }
};
