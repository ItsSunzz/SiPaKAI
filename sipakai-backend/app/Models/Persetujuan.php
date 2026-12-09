<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Persetujuan extends Model
{
    public const PENDING = 'pending';

    public const APPROVED = 'approved';

    public const REJECTED = 'rejected';

    public const FORWARDED = 'forwarded';

    protected $table = 'persetujuan';

    protected $fillable = [
        'dokumen_id', 'document_id', 'step', 'penyetuju_id', 'approver_id',
        'aksi', 'action', 'catatan', 'note', 'signature_path', 'acted_at',
    ];

    protected $hidden = ['signature_path'];

    protected $appends = ['document_id', 'approver_id', 'action', 'note'];

    protected function casts(): array
    {
        return ['acted_at' => 'datetime'];
    }

    public function newEloquentBuilder($query): Builder
    {
        return new class($query) extends Builder
        {
            protected function mapColumn(string $column): string
            {
                return match ($column) {
                    'document_id' => 'dokumen_id',
                    'approver_id' => 'penyetuju_id',
                    'action' => 'aksi',
                    'note' => 'catatan',
                    default => $column,
                };
            }

            public function where($column, $operator = null, $value = null, $boolean = 'and')
            {
                if (is_string($column)) {
                    $column = $this->mapColumn($column);
                }

                return parent::where($column, $operator, $value, $boolean);
            }

            public function orWhere($column, $operator = null, $value = null)
            {
                if (is_string($column)) {
                    $column = $this->mapColumn($column);
                }

                return parent::orWhere($column, $operator, $value);
            }

            public function whereNull($columns, $boolean = 'and', $not = false)
            {
                if (is_string($columns)) {
                    $columns = $this->mapColumn($columns);
                } elseif (is_array($columns)) {
                    $columns = array_map([$this, 'mapColumn'], $columns);
                }

                return parent::whereNull($columns, $boolean, $not);
            }

            public function whereNotNull($columns, $boolean = 'and')
            {
                if (is_string($columns)) {
                    $columns = $this->mapColumn($columns);
                } elseif (is_array($columns)) {
                    $columns = array_map([$this, 'mapColumn'], $columns);
                }

                return parent::whereNotNull($columns, $boolean);
            }

            public function whereIn($column, $values, $boolean = 'and', $not = false)
            {
                if (is_string($column)) {
                    $column = $this->mapColumn($column);
                }

                return parent::whereIn($column, $values, $boolean, $not);
            }

            public function whereNotIn($column, $values, $boolean = 'and')
            {
                if (is_string($column)) {
                    $column = $this->mapColumn($column);
                }

                return parent::whereNotIn($column, $values, $boolean);
            }

            public function orderBy($column, $direction = 'asc')
            {
                if (is_string($column)) {
                    $column = $this->mapColumn($column);
                }

                return parent::orderBy($column, $direction);
            }
        };
    }

    public function dokumen(): BelongsTo
    {
        return $this->belongsTo(Dokumen::class, 'dokumen_id');
    }

    public function document(): BelongsTo
    {
        return $this->dokumen();
    }

    public function penyetuju(): BelongsTo
    {
        return $this->belongsTo(User::class, 'penyetuju_id');
    }

    public function approver(): BelongsTo
    {
        return $this->penyetuju();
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

    public function getApproverIdAttribute(): ?int
    {
        return $this->attributes['penyetuju_id'] ?? null;
    }

    public function setApproverIdAttribute(?int $value): void
    {
        $this->attributes['penyetuju_id'] = $value;
    }

    public function getActionAttribute(): ?string
    {
        return $this->attributes['aksi'] ?? null;
    }

    public function setActionAttribute(?string $value): void
    {
        $this->attributes['aksi'] = $value;
    }

    public function getNoteAttribute(): ?string
    {
        return $this->attributes['catatan'] ?? null;
    }

    public function setNoteAttribute(?string $value): void
    {
        $this->attributes['catatan'] = $value;
    }
}
