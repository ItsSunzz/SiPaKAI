<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('aset', function (Blueprint $table) {
            $table->string('status_ci', 50)->nullable()->after('status');
            $table->string('tier_1', 100)->nullable()->after('tipe');
            $table->string('tier_2', 100)->nullable()->after('tier_1');
            $table->string('tier_3', 150)->nullable()->after('tier_2');
            $table->string('company', 200)->nullable()->after('tier_3');

            $table->index('status_ci');
            $table->index('tier_1');
            $table->index('tier_2');
        });
    }

    public function down(): void
    {
        Schema::table('aset', function (Blueprint $table) {
            $table->dropIndex(['status_ci']);
            $table->dropIndex(['tier_1']);
            $table->dropIndex(['tier_2']);
            $table->dropColumn(['status_ci', 'tier_1', 'tier_2', 'tier_3', 'company']);
        });
    }
};
