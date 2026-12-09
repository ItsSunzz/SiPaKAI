<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UrutanDokumen extends Model
{
    protected $table = 'urutan_dokumen';

    protected $fillable = [
        'tipe_dokumen', 'doc_type', 'tahun', 'year', 'nomor_terakhir', 'last_number',
    ];

    // Alias kompatibilitas
    public function getDocTypeAttribute(): ?string
    {
        return $this->attributes['tipe_dokumen'] ?? null;
    }

    public function setDocTypeAttribute(?string $value): void
    {
        $this->attributes['tipe_dokumen'] = $value;
    }

    public function getYearAttribute(): ?int
    {
        return $this->attributes['tahun'] ?? null;
    }

    public function setYearAttribute(?int $value): void
    {
        $this->attributes['tahun'] = $value;
    }

    public function getLastNumberAttribute(): ?int
    {
        return $this->attributes['nomor_terakhir'] ?? null;
    }

    public function setLastNumberAttribute(?int $value): void
    {
        $this->attributes['nomor_terakhir'] = $value;
    }
}
