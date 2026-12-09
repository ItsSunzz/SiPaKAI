<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('jabatan')) {
            Schema::create('jabatan', function (Blueprint $table) {
                $table->id();
                $table->string('kode', 30)->unique();
                $table->string('nama', 100);
                $table->boolean('is_approver')->default(false);
                $table->unsignedSmallInteger('urutan')->default(0);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('users')) {
            Schema::create('users', function (Blueprint $table) {
                $table->id();
                $table->string('nip', 50)->unique();
                $table->string('nama');
                $table->foreignId('jabatan_id')->nullable()->constrained('jabatan')->nullOnDelete();
                $table->string('unit_kerja')->nullable();
                $table->string('role', 20)->default('user');
                $table->string('password');
                $table->string('signature_path')->nullable();
                $table->string('signature_type', 10)->nullable();
                $table->string('signature_pin')->nullable();
                $table->boolean('is_active')->default(true);
                $table->rememberToken();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('password_reset_tokens')) {
            Schema::create('password_reset_tokens', function (Blueprint $table) {
                $table->string('email')->primary();
                $table->string('token');
                $table->timestamp('created_at')->nullable();
            });
        }

        if (! Schema::hasTable('sessions')) {
            Schema::create('sessions', function (Blueprint $table) {
                $table->string('id')->primary();
                $table->foreignId('user_id')->nullable()->index();
                $table->string('ip_address', 45)->nullable();
                $table->text('user_agent')->nullable();
                $table->longText('payload');
                $table->integer('last_activity')->index();
            });
        }

        try {
            DB::statement('CREATE VIEW IF NOT EXISTS positions AS SELECT id, kode AS code, nama AS name, is_approver, urutan AS sort_order, is_active, created_at, updated_at FROM jabatan');
        } catch (Throwable $e) {
            // view may already exist or driver syntax difference
        }
    }

    public function down(): void
    {
        try {
            DB::statement('DROP VIEW IF EXISTS positions');
        } catch (Throwable $e) {
        }
        Schema::dropIfExists('sessions');
        Schema::dropIfExists('password_reset_tokens');
        Schema::dropIfExists('users');
        Schema::dropIfExists('jabatan');
    }
};
