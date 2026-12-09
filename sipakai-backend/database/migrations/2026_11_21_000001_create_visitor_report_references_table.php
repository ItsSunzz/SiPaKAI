<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('visitor_report_counters', function (Blueprint $table) {
            $table->char('month_key', 6)->primary(); // YYYYMM
            $table->unsignedInteger('last_number')->default(0);
            $table->timestamps();
        });

        Schema::create('visitor_report_references', function (Blueprint $table) {
            $table->id();
            $table->char('month_key', 6);
            $table->unsignedInteger('sequence_number');
            $table->char('snapshot_hash', 64);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['month_key', 'sequence_number'], 'visitor_report_month_sequence_unique');
            $table->unique(['month_key', 'snapshot_hash'], 'visitor_report_month_snapshot_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('visitor_report_references');
        Schema::dropIfExists('visitor_report_counters');
    }
};
