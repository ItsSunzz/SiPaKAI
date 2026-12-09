<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Sinkronkan data aset yang sudah berstatus destroyed agar status_ci juga 'Destroyed'
        DB::table('aset')
            ->where('status', 'destroyed')
            ->update(['status_ci' => 'Destroyed']);

        // Sebaliknya jika status_ci 'Destroyed' maka status diupdate ke 'destroyed'
        DB::table('aset')
            ->where('status_ci', 'Destroyed')
            ->update(['status' => 'destroyed']);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // No-op karena ini migrasi data sinkronisasi status
    }
};
