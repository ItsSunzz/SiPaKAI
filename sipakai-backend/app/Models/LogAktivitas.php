<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use App\Models\Dokumen;

/** Append-only audit trail sistem SIPAKAI. */
class LogAktivitas extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'log_aktivitas';

    protected $fillable = [
        'user_id', 'aksi', 'action', 'subjek_tipe', 'subject_type',
        'subjek_id', 'subject_id', 'data_lama', 'old_values',
        'data_baru', 'new_values', 'ip_address', 'user_agent',
    ];

    protected $appends = [
        'action', 'subject_type', 'subject_id', 'old_values', 'new_values',
        'document_number', 'asset_summary'
    ];

    protected function casts(): array
    {
        return [
            'data_lama' => 'array',
            'data_baru' => 'array',
            'created_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function dokumen(): BelongsTo
    {
        return $this->belongsTo(Dokumen::class, 'subjek_id');
    }

    public function getDocumentNumberAttribute(): ?string
    {
        if (in_array(strtolower((string) $this->subjek_tipe), ['dokumen', 'document'], true)) {
            if ($this->relationLoaded('dokumen') && $this->dokumen) {
                $nomor = $this->dokumen->nomor ?? $this->dokumen->number;
                if (! empty($nomor)) {
                    return $nomor;
                }
            }
        }

        return $this->data_baru['nomor']
            ?? $this->data_baru['number']
            ?? $this->data_lama['nomor']
            ?? $this->data_lama['number']
            ?? null;
    }

    public function getAssetSummaryAttribute(): ?array
    {
        if (in_array(strtolower((string) $this->subjek_tipe), ['dokumen', 'document'], true)) {
            if ($this->relationLoaded('dokumen') && $this->dokumen) {
                $doc = $this->dokumen;
                $firstItem = $doc->items?->first();
                if ($firstItem) {
                    $snapshot = $firstItem->snapshot_aset ?? [];
                    $name = $snapshot['name'] ?? $snapshot['nama'] ?? $firstItem->nama_aplikasi ?? null;
                    $code = $snapshot['code'] ?? $snapshot['kode_aset'] ?? $firstItem->username_aplikasi ?? null;
                    $count = $doc->items->count();

                    return [
                        'title' => $name ? ($count > 1 ? "{$count} Unit {$name}" : $name) : null,
                        'tag' => $code ? "Tag: {$code}" : null,
                    ];
                }

                if (! empty($doc->data)) {
                    $data = $doc->data;
                    $name = $data['nama_aset'] ?? $data['asset_name'] ?? $data['nama_barang'] ?? null;
                    $tag = $data['id_aset'] ?? $data['no_inventaris'] ?? $data['serial_number'] ?? null;
                    if ($name || $tag) {
                        return [
                            'title' => $name,
                            'tag' => $tag ? "Tag: {$tag}" : null,
                        ];
                    }
                }
            }
        }

        return null;
    }

    // Alias kompatibilitas
    public function getActionAttribute(): ?string
    {
        return $this->attributes['aksi'] ?? null;
    }

    public function setActionAttribute(?string $value): void
    {
        $this->attributes['aksi'] = $value;
    }

    public function getSubjectTypeAttribute(): ?string
    {
        return $this->attributes['subjek_tipe'] ?? null;
    }

    public function setSubjectTypeAttribute(?string $value): void
    {
        $this->attributes['subjek_tipe'] = $value;
    }

    public function getSubjectIdAttribute(): mixed
    {
        return $this->attributes['subjek_id'] ?? null;
    }

    public function setSubjectIdAttribute(mixed $value): void
    {
        $this->attributes['subjek_id'] = $value;
    }

    public function getOldValuesAttribute(): ?array
    {
        $val = $this->attributes['data_lama'] ?? null;

        return is_string($val) ? json_decode($val, true) : $val;
    }

    public function setOldValuesAttribute(mixed $value): void
    {
        $this->attributes['data_lama'] = is_array($value) ? json_encode($value) : $value;
    }

    public function getNewValuesAttribute(): ?array
    {
        $val = $this->attributes['data_baru'] ?? null;

        return is_string($val) ? json_decode($val, true) : $val;
    }

    public function setNewValuesAttribute(mixed $value): void
    {
        $this->attributes['data_baru'] = is_array($value) ? json_encode($value) : $value;
    }
}
