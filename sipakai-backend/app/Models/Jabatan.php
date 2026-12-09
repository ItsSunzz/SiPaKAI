<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Jabatan extends Model
{
    protected $table = 'jabatan';

    protected $fillable = ['kode', 'nama', 'is_approver', 'urutan', 'is_active'];

    protected function casts(): array
    {
        return [
            'is_approver' => 'boolean',
            'is_active' => 'boolean',
            'urutan' => 'integer',
        ];
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'jabatan_id');
    }

    public function __toString(): string
    {
        return (string) ($this->nama ?? '');
    }

    // Alias kompatibilitas
    public function getCodeAttribute(): ?string
    {
        return $this->kode;
    }

    public function setCodeAttribute(?string $value): void
    {
        $this->attributes['kode'] = $value;
    }

    public function getNameAttribute(): ?string
    {
        return $this->nama;
    }

    public function setNameAttribute(?string $value): void
    {
        $this->attributes['nama'] = $value;
    }

    public function getSortOrderAttribute(): int
    {
        return (int) ($this->urutan ?? 0);
    }

    public function setSortOrderAttribute(int $value): void
    {
        $this->attributes['urutan'] = $value;
    }
}
