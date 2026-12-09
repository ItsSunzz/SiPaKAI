<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('dokumen', 'penandatangan_id')) {
            DB::statement('DROP VIEW IF EXISTS documents');

            Schema::table('dokumen', function (Blueprint $table) {
                $table->foreignId('penandatangan_id')
                    ->nullable()
                    ->after('penyetuju_id')
                    ->constrained('users')
                    ->nullOnDelete();
                $table->string('handover_signature_path')->nullable()->after('signature_path');
            });

            DB::statement('CREATE VIEW documents AS SELECT id, tipe AS type, nomor AS number, pemohon_id AS requester_id, parent_id, status, penyetuju_id AS current_approver_id, penandatangan_id AS handover_signer_id, data, signature_path AS requester_signature_path, handover_signature_path, submitted_at, completed_at, created_at, updated_at, deleted_at FROM dokumen');
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('dokumen', 'penandatangan_id')) {
            DB::statement('DROP VIEW IF EXISTS documents');

            Schema::table('dokumen', function (Blueprint $table) {
                $table->dropForeign(['penandatangan_id']);
                $table->dropColumn('penandatangan_id');
                $table->dropColumn('handover_signature_path');
            });

            DB::statement('CREATE VIEW documents AS SELECT id, tipe AS type, nomor AS number, pemohon_id AS requester_id, parent_id, status, penyetuju_id AS current_approver_id, data, signature_path AS requester_signature_path, submitted_at, completed_at, created_at, updated_at, deleted_at FROM dokumen');
        }
    }
};
