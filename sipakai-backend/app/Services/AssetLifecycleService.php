<?php

namespace App\Services;

use App\Models\Aset;
use App\Models\Dokumen;
use Illuminate\Validation\ValidationException;

/** Status aset mengikuti dokumen yang disetujui. */
class AssetLifecycleService
{
    /** Jenis dokumen yang tidak boleh memuat aset yang sudah dimusnahkan. */
    private const BLOCKED_WHEN_DESTROYED = ['dsp01', 'dsp02', 'dsp03', 'ho01', 'ho02'];

    public function assertAvailable(Dokumen $doc): void
    {
        if (! in_array($doc->type, self::BLOCKED_WHEN_DESTROYED, true)) {
            return;
        }

        $codes = $doc->items()
            ->whereHas('aset', fn ($q) => $q->where('status', Aset::DESTROYED)->orWhere('status_ci', Aset::CI_STATUS_DESTROYED))
            ->get()
            ->map(fn ($it) => $it->snapshot_aset['code'] ?? $it->asset_snapshot['code'] ?? '#'.$it->aset_id)
            ->all();

        if ($codes) {
            throw ValidationException::withMessages([
                'items' => 'Aset berikut sudah berstatus dimusnahkan (Destroyed) dan tidak dapat diajukan: '.implode(', ', $codes).'.',
            ]);
        }
    }

    /** Dipanggil saat approval terakhir (dokumen berstatus approved). */
    public function applyApproval(Dokumen $doc): void
    {
        $ids = $doc->items()->whereNotNull('aset_id')->pluck('aset_id');

        if ($ids->isEmpty()) {
            return;
        }

        $new = null;

        switch ($doc->type) {
            case 'dsp01':
                Aset::whereIn('id', $ids)->where('status', Aset::ACTIVE)->update(['status' => Aset::AWAITING_DESTRUCTION]);
                $new = ['status' => Aset::AWAITING_DESTRUCTION];
                break;

            case 'dsp02':
            case 'dsp03':
                $status = ($doc->type === 'dsp03' && ($doc->data['status_kondisi'] ?? null) === 'Tidak Layak-Rusak')
                    ? Aset::UNFIT
                    : Aset::DESTROYED;

                $updatePayload = ['status' => $status];
                if ($status === Aset::DESTROYED) {
                    $updatePayload['status_ci'] = Aset::CI_STATUS_DESTROYED;
                }

                Aset::whereIn('id', $ids)->where('status', '!=', Aset::DESTROYED)->update($updatePayload);
                $new = $updatePayload;
                break;

            case 'ho01':
                $holder = [
                    'nama_pemegang' => $doc->data['penerima']['nama'] ?? null,
                    'nipp_pemegang' => $doc->data['penerima']['nipp'] ?? null,
                ];
                Aset::whereIn('id', $ids)->update($holder);
                $new = $holder;
                break;
        }

        if ($new) {
            ActivityLogger::record('document.assets_updated', $doc, [], $new + ['asset_ids' => $ids->all()]);
        }
    }
}
