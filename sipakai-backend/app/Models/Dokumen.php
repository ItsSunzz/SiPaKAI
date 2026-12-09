<?php

namespace App\Models;

use App\Services\DocumentItemService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Collection;

class Dokumen extends Model
{
    use SoftDeletes;

    public const DRAFT = 'draft';

    public const IN_REVIEW = 'in_review';

    public const APPROVED = 'approved';

    public const REJECTED = 'rejected';

    protected $table = 'dokumen';

    public ?array $tempItems = null;

    protected $fillable = [
        'tipe', 'type', 'nomor', 'number', 'pemohon_id', 'requester_id', 'parent_id',
        'status', 'penyetuju_id', 'current_approver_id', 'data', 'items',
        'signature_path', 'requester_signature_path', 'penandatangan_id', 'handover_signature_path',
        'submitted_at', 'completed_at',
    ];

    protected $hidden = ['signature_path', 'requester_signature_path', 'handover_signature_path'];

    protected $appends = ['type', 'number', 'requester_id', 'current_approver_id', 'handover_signer_id'];

    protected static function booted(): void
    {
        static::saved(function (Dokumen $doc) {
            if ($doc->tempItems !== null) {
                app(DocumentItemService::class)->replace($doc, $doc->tempItems);
                $doc->tempItems = null;
            }
        });
    }

    public function setItemsAttribute(mixed $value): void
    {
        if (is_array($value)) {
            $this->tempItems = $value;
        }
    }

    protected function casts(): array
    {
        return [
            'data' => 'array',
            'submitted_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function newEloquentBuilder($query): Builder
    {
        return new class($query) extends Builder
        {
            protected function mapColumn(string $column): string
            {
                return match ($column) {
                    'type' => 'tipe',
                    'number' => 'nomor',
                    'requester_id' => 'pemohon_id',
                    'current_approver_id' => 'penyetuju_id',
                    'requester_signature_path' => 'signature_path',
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

            public function orWhereNull($column)
            {
                if (is_string($column)) {
                    $column = $this->mapColumn($column);
                }

                return parent::orWhereNull($column);
            }

            public function orWhereNotNull($column)
            {
                if (is_string($column)) {
                    $column = $this->mapColumn($column);
                }

                return parent::orWhereNotNull($column);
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

    public function pemohon(): BelongsTo
    {
        return $this->belongsTo(User::class, 'pemohon_id');
    }

    public function requester(): BelongsTo
    {
        return $this->pemohon();
    }

    public function penyetuju(): BelongsTo
    {
        return $this->belongsTo(User::class, 'penyetuju_id');
    }

    public function currentApprover(): BelongsTo
    {
        return $this->penyetuju();
    }

    public function penandatangan(): BelongsTo
    {
        return $this->belongsTo(User::class, 'penandatangan_id');
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(ItemDokumen::class, 'dokumen_id')->orderBy('baris_ke');
    }

    public function persetujuan(): HasMany
    {
        return $this->hasMany(Persetujuan::class, 'dokumen_id')->orderBy('step');
    }

    public function approvals(): HasMany
    {
        return $this->persetujuan();
    }

    /**
     * Ambil daftar persetujuan pada siklus pengajuan terakhir (setelah penolakan sebelumnya bila pernah direvisi).
     */
    public function currentCycleApprovals(): Collection
    {
        $this->loadMissing('approvals.approver');

        $cycles = [];
        $current = collect();

        foreach ($this->approvals->sortBy('step') as $approval) {
            $current->push($approval);
            if ($approval->action === Persetujuan::REJECTED) {
                $cycles[] = $current->values();
                $current = collect();
            }
        }

        if ($current->isNotEmpty() || empty($cycles)) {
            $cycles[] = $current->values();
        }

        return end($cycles) ?: collect();
    }

    // Accessor & Mutator alias bahasa inggris
    public function getTypeAttribute(): ?string
    {
        return $this->attributes['tipe'] ?? null;
    }

    public function setTypeAttribute(?string $value): void
    {
        $this->attributes['tipe'] = $value;
    }

    public function getNumberAttribute(): ?string
    {
        return $this->attributes['nomor'] ?? null;
    }

    public function setNumberAttribute(?string $value): void
    {
        $this->attributes['nomor'] = $value;
    }

    public function getRequesterIdAttribute(): ?int
    {
        return $this->attributes['pemohon_id'] ?? null;
    }

    public function setRequesterIdAttribute(?int $value): void
    {
        $this->attributes['pemohon_id'] = $value;
    }

    public function getCurrentApproverIdAttribute(): ?int
    {
        return $this->attributes['penyetuju_id'] ?? null;
    }

    public function setCurrentApproverIdAttribute(?int $value): void
    {
        $this->attributes['penyetuju_id'] = $value;
    }

    public function getHandoverSignerIdAttribute(): ?int
    {
        return $this->attributes['penandatangan_id'] ?? null;
    }

    public function setHandoverSignerIdAttribute(?int $value): void
    {
        $this->attributes['penandatangan_id'] = $value;
    }

    public function getRequesterSignaturePathAttribute(): ?string
    {
        return $this->attributes['signature_path'] ?? null;
    }

    public function setRequesterSignaturePathAttribute(?string $value): void
    {
        $this->attributes['signature_path'] = $value;
    }

    public function canBeViewedBy(User $user): bool
    {
        $chain = array_map('intval', array_filter([
            $this->data['verifikator_1_id'] ?? null,
            $this->data['verifikator_2_id'] ?? null,
            $this->data['verifikator_3_id'] ?? null,
            $this->data['verifikator_4_id'] ?? null,
            ...((array) ($this->data['approval_chain'] ?? [])),
        ]));

        return $user->isVerifier()
            || $this->pemohon_id === $user->id
            || $this->penandatangan_id === $user->id
            || $this->penyetuju_id === $user->id
            || in_array((int) $user->id, $chain, true)
            || $this->persetujuan()->where('penyetuju_id', $user->id)->exists()
            || (! empty($user->nip) && (
                ($this->data['penerima']['nipp'] ?? null) === $user->nip
                || ($this->data['penerima']['nipp_identitas'] ?? null) === $user->nip
                || ($this->data['penerima_nip'] ?? null) === $user->nip
            ));
    }
}
