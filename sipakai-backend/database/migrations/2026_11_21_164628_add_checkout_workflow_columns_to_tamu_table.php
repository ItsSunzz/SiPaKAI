
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tamu', function (Blueprint $table) {
            $table->time('estimated_end_time')
                ->nullable()
                ->after('jam_masuk');

            $table->timestamp('checkout_requested_at')
                ->nullable()
                ->after('estimated_end_time');

            $table->string('checkout_status', 30)
                ->default('not_requested')
                ->after('checkout_requested_at');

            $table->foreignId('checkout_confirmed_by')
                ->nullable()
                ->after('checkout_status')
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamp('checkout_confirmed_at')
                ->nullable()
                ->after('checkout_confirmed_by');

            $table->string('checkout_type', 30)
                ->nullable()
                ->after('checkout_confirmed_at');

            $table->index(
                ['checkout_status', 'estimated_end_time'],
                'tamu_checkout_status_estimated_end_index'
            );
        });
    }

    public function down(): void
    {
        Schema::table('tamu', function (Blueprint $table) {
            $table->dropIndex(
                'tamu_checkout_status_estimated_end_index'
            );

            $table->dropConstrainedForeignId('checkout_confirmed_by');

            $table->dropColumn([
                'estimated_end_time',
                'checkout_requested_at',
                'checkout_status',
                'checkout_confirmed_at',
                'checkout_type',
            ]);
        });
    }
};
