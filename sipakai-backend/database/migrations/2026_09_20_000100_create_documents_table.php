<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('dokumen')) {
            Schema::create('dokumen', function (Blueprint $table) {
                $table->id();
                $table->string('tipe', 10);
                $table->string('nomor')->nullable()->unique();
                $table->foreignId('pemohon_id')->constrained('users');
                $table->foreignId('parent_id')->nullable()->constrained('dokumen')->nullOnDelete();
                $table->string('status', 15)->default('draft');
                $table->foreignId('penyetuju_id')->nullable()->constrained('users')->nullOnDelete();
                $table->json('data');
                $table->string('signature_path')->nullable();
                $table->timestamp('submitted_at')->nullable();
                $table->timestamp('completed_at')->nullable();
                $table->timestamps();
                $table->softDeletes();

                $table->index(['tipe', 'status']);
            });
        }

        if (! Schema::hasTable('persetujuan')) {
            Schema::create('persetujuan', function (Blueprint $table) {
                $table->id();
                $table->foreignId('dokumen_id')->constrained('dokumen')->cascadeOnDelete();
                $table->unsignedInteger('step');
                $table->foreignId('penyetuju_id')->constrained('users');
                $table->string('aksi', 15)->default('pending');
                $table->text('catatan')->nullable();
                $table->string('signature_path')->nullable();
                $table->timestamp('acted_at')->nullable();
                $table->timestamps();

                $table->unique(['dokumen_id', 'step']);
                $table->index(['penyetuju_id', 'aksi']);
            });
        }

        try {
            DB::statement('CREATE VIEW IF NOT EXISTS documents AS SELECT id, tipe AS type, nomor AS number, pemohon_id AS requester_id, parent_id, status, penyetuju_id AS current_approver_id, data, signature_path AS requester_signature_path, submitted_at, completed_at, created_at, updated_at, deleted_at FROM dokumen');
        } catch (Throwable $e) {
        }

        try {
            DB::statement('CREATE VIEW IF NOT EXISTS approvals AS SELECT id, dokumen_id AS document_id, step, penyetuju_id AS approver_id, aksi AS action, catatan AS note, signature_path, acted_at, created_at, updated_at FROM persetujuan');
        } catch (Throwable $e) {
        }
    }

    public function down(): void
    {
        try {
            DB::statement('DROP VIEW IF EXISTS approvals');
            DB::statement('DROP VIEW IF EXISTS documents');
        } catch (Throwable $e) {
        }
        Schema::dropIfExists('persetujuan');
        Schema::dropIfExists('dokumen');
    }
};
