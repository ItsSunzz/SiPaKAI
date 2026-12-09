<?php

namespace App\Console\Commands;

use App\Models\Document;
use App\Models\DocumentItem;
use App\Services\ActivityLogger;
use Illuminate\Console\Command;

/**
 * Password sementara di BAST User Aplikasi (HO-02) tidak disimpan selamanya.
 * Dihapus N hari setelah dokumen selesai (atau setelah draft/ditolak tidak disentuh N hari).
 */
class PurgeDocumentSecrets extends Command
{
    protected $signature = 'sipakai:purge-secrets';

    protected $description = 'Hapus password aplikasi (HO-02) yang sudah melewati masa retensi';

    public function handle(): int
    {
        $days = (int) config('sipakai.secret_retention_days');

        if ($days <= 0) {
            $this->info('Retensi dinonaktifkan (SIPAKAI_SECRET_RETENTION_DAYS <= 0).');

            return self::SUCCESS;
        }

        $cutoff = now()->subDays($days);

        $count = DocumentItem::whereNotNull('app_secret')
            ->whereHas('document', fn ($q) => $q->where('type', 'ho02')->where(fn ($w) => $w
                ->where(fn ($a) => $a->whereNotNull('completed_at')->where('completed_at', '<=', $cutoff))
                ->orWhere(fn ($b) => $b->whereIn('status', [Document::DRAFT, Document::REJECTED])->where('updated_at', '<=', $cutoff))))
            ->update(['app_secret' => null]);

        ActivityLogger::record('system.purge_secrets', null, [], ['count' => $count, 'retention_days' => $days]);

        $this->info("Password dihapus dari {$count} baris.");

        return self::SUCCESS;
    }
}
