<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ItemDokumen extends Model
{
    protected $table = 'item_dokumen';

    protected $fillable = [
        'dokumen_id', 'document_id', 'baris_ke', 'line_no', 'aset_id', 'asset_id',
        'snapshot_aset', 'asset_snapshot', 'jumlah', 'quantity', 'alasan', 'reason',
        'metode', 'method', 'lokasi', 'location', 'catatan', 'note',
        'nama_aplikasi', 'app_name', 'username_aplikasi', 'app_username',
        'password_aplikasi', 'app_secret',
    ];

    protected $hidden = ['password_aplikasi', 'app_secret'];

    protected $appends = [
        'document_id', 'line_no', 'asset_id', 'asset_snapshot', 'quantity',
        'reason', 'method', 'location', 'note', 'app_name', 'app_username',
        'nama_aset', 'jenis_aset', 'id_aset', 'alasan_pemusnahan', 'nama_barang', 'no_inventaris',
    ];

    protected function casts(): array
    {
        return ['snapshot_aset' => 'array'];
    }

    public function dokumen(): BelongsTo
    {
        return $this->belongsTo(Dokumen::class, 'dokumen_id');
    }

    public function document(): BelongsTo
    {
        return $this->dokumen();
    }

    public function aset(): BelongsTo
    {
        return $this->belongsTo(Aset::class, 'aset_id');
    }

    public function asset(): BelongsTo
    {
        return $this->aset();
    }

    // Alias kompatibilitas
    public function getDocumentIdAttribute(): ?int
    {
        return $this->attributes['dokumen_id'] ?? null;
    }

    public function setDocumentIdAttribute(?int $value): void
    {
        $this->attributes['dokumen_id'] = $value;
    }

    public function getLineNoAttribute(): ?int
    {
        return $this->attributes['baris_ke'] ?? null;
    }

    public function setLineNoAttribute(?int $value): void
    {
        $this->attributes['baris_ke'] = $value;
    }

    public function getAssetIdAttribute(): ?int
    {
        return $this->attributes['aset_id'] ?? null;
    }

    public function setAssetIdAttribute(?int $value): void
    {
        $this->attributes['aset_id'] = $value;
    }

    public function getAssetSnapshotAttribute(): ?array
    {
        $val = $this->attributes['snapshot_aset'] ?? null;

        return is_string($val) ? json_decode($val, true) : $val;
    }

    public function setAssetSnapshotAttribute(mixed $value): void
    {
        $this->attributes['snapshot_aset'] = is_array($value) ? json_encode($value) : $value;
    }

    public function getQuantityAttribute(): ?int
    {
        return $this->attributes['jumlah'] ?? null;
    }

    public function setQuantityAttribute(?int $value): void
    {
        $this->attributes['jumlah'] = $value;
    }

    public function getReasonAttribute(): ?string
    {
        return $this->attributes['alasan'] ?? null;
    }

    public function setReasonAttribute(?string $value): void
    {
        $this->attributes['alasan'] = $value;
    }

    public function getMethodAttribute(): ?string
    {
        return $this->attributes['metode'] ?? null;
    }

    public function setMethodAttribute(?string $value): void
    {
        $this->attributes['metode'] = $value;
    }

    public function getLocationAttribute(): ?string
    {
        return $this->attributes['lokasi'] ?? null;
    }

    public function setLocationAttribute(?string $value): void
    {
        $this->attributes['lokasi'] = $value;
    }

    public function getNoteAttribute(): ?string
    {
        return $this->attributes['catatan'] ?? null;
    }

    public function setNoteAttribute(?string $value): void
    {
        $this->attributes['catatan'] = $value;
    }

    public function getAppNameAttribute(): ?string
    {
        return $this->attributes['nama_aplikasi'] ?? null;
    }

    public function setAppNameAttribute(?string $value): void
    {
        $this->attributes['nama_aplikasi'] = $value;
    }

    public function getAppUsernameAttribute(): ?string
    {
        return $this->attributes['username_aplikasi'] ?? null;
    }

    public function setAppUsernameAttribute(?string $value): void
    {
        $this->attributes['username_aplikasi'] = $value;
    }

    public function getAppSecretAttribute(): ?string
    {
        return $this->attributes['password_aplikasi'] ?? null;
    }

    public function setAppSecretAttribute(?string $value): void
    {
        $this->attributes['password_aplikasi'] = $value;
    }

    public function getNamaAsetAttribute(): ?string
    {
        $s = $this->snapshot_aset;

        return $s['name'] ?? $this->aset?->nama ?? null;
    }

    public function getJenisAsetAttribute(): ?string
    {
        $s = $this->snapshot_aset;

        return $s['type'] ?? $this->aset?->tipe ?? 'Fisik';
    }

    public function getIdAsetAttribute(): ?string
    {
        $s = $this->snapshot_aset;

        return $s['code'] ?? $this->aset?->kode_aset ?? null;
    }

    public function getAlasanPemusnahanAttribute(): ?string
    {
        return $this->attributes['alasan'] ?? $this->attributes['catatan'] ?? null;
    }

    public function getNamaBarangAttribute(): ?string
    {
        return $this->getNamaAsetAttribute();
    }

    public function getNoInventarisAttribute(): ?string
    {
        return $this->getIdAsetAttribute();
    }
}
