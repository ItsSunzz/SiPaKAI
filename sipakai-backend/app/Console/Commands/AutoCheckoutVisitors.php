<?php

namespace App\Console\Commands;

use App\Models\Tamu;
use App\Services\SignatureService;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

class AutoCheckoutVisitors extends Command
{
    protected $signature = 'sipakai:auto-checkout-visitors
                            {--dry-run : Periksa tamu tanpa mengubah database}';

    protected $description = 'Checkout otomatis tamu 15 menit setelah jam rencana selesai';

    /**
     * Toleransi waktu sebelum Auto Checkout.
     */
    private const GRACE_MINUTES = 15;

    public function handle(SignatureService $signatures): int
    {
        $timezone = config('app.timezone', 'Asia/Jakarta');
        $now = Carbon::now($timezone);

        $query = Tamu::query()
            ->whereNull('jam_keluar')
            ->whereNotNull('estimated_end_time')
            ->whereNotNull('jam_masuk')
            ->whereDate('tanggal_kunjungan', '<=', $now->toDateString())
            ->orderBy('id');

        if (! $query->exists()) {
            $this->info('Tidak ada tamu yang perlu diperiksa.');

            return self::SUCCESS;
        }

        $setting = DB::table('visitor_settings')
            ->where('id', 1)
            ->first();

        $defaultPath = $setting?->default_officer_signature_path;

        if (! $signatures->exists($defaultPath)) {
            $this->error(
                'TTD petugas default belum tersedia. Auto Checkout dibatalkan.'
            );

            Log::warning('Auto Checkout dibatalkan: TTD default tidak tersedia.');

            return self::FAILURE;
        }

        $disk = Storage::disk(config('sipakai.signature_disk'));

        $processed = 0;
        $skipped = 0;
        $failed = 0;

        $query->chunkById(100, function ($visitors) use (
            $timezone,
            $now,
            $defaultPath,
            $disk,
            $signatures,
            &$processed,
            &$skipped,
            &$failed
        ) {
            foreach ($visitors as $visitor) {
                try {
                    $result = DB::transaction(function () use (
                        $visitor,
                        $timezone,
                        $now,
                        $defaultPath,
                        $disk,
                        $signatures
                    ) {
                        $locked = Tamu::query()
                            ->whereKey($visitor->id)
                            ->lockForUpdate()
                            ->first();

                        if (
                            ! $locked ||
                            $locked->jam_keluar ||
                            ! $locked->estimated_end_time ||
                            ! $locked->jam_masuk
                        ) {
                            return 'skipped';
                        }

                        $visitDate = $locked->getRawOriginal(
                            'tanggal_kunjungan'
                        );

                        $timeIn = $locked->getRawOriginal('jam_masuk');

                        $estimatedEnd = $locked->getRawOriginal(
                            'estimated_end_time'
                        );

                        if (! $visitDate || ! $timeIn || ! $estimatedEnd) {
                            return 'skipped';
                        }

                        // Waktu check-in.
                        $checkInAt = Carbon::parse(
                            $visitDate . ' ' . $timeIn,
                            $timezone
                        );

                        // Waktu rencana selesai.
                        $checkoutAt = Carbon::parse(
                            $visitDate . ' ' . $estimatedEnd,
                            $timezone
                        );

                        // Jika jam selesai lebih kecil atau sama dengan
                        // jam masuk, berarti selesai pada hari berikutnya.
                        if ($checkoutAt->lessThanOrEqualTo($checkInAt)) {
                            $checkoutAt->addDay();
                        }

                        // Tambahkan toleransi 15 menit.
                        $autoCheckoutAt = $checkoutAt->copy()
                            ->addMinutes(self::GRACE_MINUTES);

                        // Belum waktunya Auto Checkout.
                        if ($autoCheckoutAt->greaterThan($now)) {
                            return 'skipped';
                        }

                        if ($this->option('dry-run')) {
                            $this->line(
                                "Siap checkout: ID {$locked->id} - "
                                . "{$locked->nama} - "
                                . "Rencana: {$checkoutAt->format('d-m-Y H:i')} - "
                                . "Auto Checkout: {$autoCheckoutAt->format('d-m-Y H:i')}"
                            );

                            return 'dry-run';
                        }

                        // Pastikan tanda tangan default masih tersedia.
                        if (! $signatures->exists($defaultPath)) {
                            throw new \RuntimeException(
                                'File TTD default tidak ditemukan.'
                            );
                        }

                        $source = ltrim(
                            str_replace('\\', '/', $defaultPath),
                            '/'
                        );

                        $extension = strtolower(
                            pathinfo($source, PATHINFO_EXTENSION)
                        );

                        if (! in_array($extension, ['png', 'jpg', 'jpeg'], true)) {
                            $extension = 'png';
                        }

                        // Buat snapshot tanda tangan untuk riwayat kunjungan.
                        $snapshotPath = 'visitors/officers/auto-checkout-'
                            . $locked->id . '-'
                            . Str::uuid() . '.'
                            . $extension;

                        if (! $disk->copy($source, $snapshotPath)) {
                            throw new \RuntimeException(
                                'Gagal menyalin TTD default.'
                            );
                        }

                        // Simpan jam checkout setelah toleransi 15 menit.
                        $locked->jam_keluar = $autoCheckoutAt->format('H:i:s');

                        $locked->ttd_petugas_path = $snapshotPath;

                        $locked->checkout_status = 'auto';
                        $locked->checkout_type = 'auto';

                        $locked->checkout_confirmed_by = null;
                        $locked->checkout_confirmed_at = $autoCheckoutAt;

                        $locked->save();

                        return 'processed';
                    });

                    if ($result === 'processed') {
                        $processed++;
                    } else {
                        $skipped++;
                    }
                } catch (Throwable $e) {
                    $failed++;

                    Log::error('Auto Checkout gagal.', [
                        'visitor_id' => $visitor->id,
                        'error' => $e->getMessage(),
                    ]);

                    $this->error(
                        "Gagal checkout tamu ID {$visitor->id}: "
                        . $e->getMessage()
                    );
                }
            }
        });

        if ($this->option('dry-run')) {
            $this->info(
                'Pemeriksaan selesai. Tidak ada data yang diubah.'
            );
        } else {
            $this->info(
                "Auto Checkout berhasil: {$processed} tamu."
            );
        }

        $this->info("Dilewati: {$skipped} tamu.");
        $this->info("Gagal: {$failed} tamu.");

        return $failed > 0 ? self::FAILURE : self::SUCCESS;
    }
}
