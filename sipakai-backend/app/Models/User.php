<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    public const ROLE_SUPER_ADMIN = 'super_admin';

    public const ROLE_ADMIN = 'admin';

    public const ROLE_USER = 'user';

    public const ROLE_SATPAM = 'satpam';

    protected $fillable = [
        'nip',
        'email',
        'nama',
        'name',
        'jabatan_id',
        'jabatan',
        'position_id',
        'unit_kerja',
        'role',
        'password',
        'is_active',
        'signature_path',
        'signature_type',
        'signature_pin',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'signature_path',
        'signature_pin',
    ];

    protected $appends = [
        'name',
        'nama',
        'jabatan',
        'has_signature',
        'is_approver_position',
    ];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'is_active' => 'boolean',
        ];
    }

    public function newEloquentBuilder($query): Builder
    {
        return new class($query) extends Builder
        {
            protected function mapColumn(string $column): string
            {
                if ($column === 'name') {
                    return 'nama';
                }
                if ($column === 'position_id' || $column === 'jabatan') {
                    return 'jabatan_id';
                }

                return $column;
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

    public function jabatanRelasi(): BelongsTo
    {
        return $this->belongsTo(Jabatan::class, 'jabatan_id');
    }

    public function position(): BelongsTo
    {
        return $this->belongsTo(Position::class, 'jabatan_id');
    }

    public function getNameAttribute(): ?string
    {
        return $this->attributes['nama'] ?? $this->attributes['name'] ?? null;
    }

    public function setNameAttribute(?string $value): void
    {
        $this->attributes['nama'] = $value;
    }

    public function getNamaAttribute(): ?string
    {
        return $this->attributes['nama'] ?? $this->attributes['name'] ?? null;
    }

    public function setNamaAttribute(?string $value): void
    {
        $this->attributes['nama'] = $value;
    }

    public function getJabatanAttribute(): ?string
    {
        if ($this->relationLoaded('jabatanRelasi') && $this->getRelation('jabatanRelasi')) {
            return $this->getRelation('jabatanRelasi')->nama;
        }
        if ($this->relationLoaded('position') && $this->getRelation('position')) {
            return $this->getRelation('position')->nama;
        }
        if (! empty($this->attributes['jabatan'])) {
            return $this->attributes['jabatan'];
        }
        if (! empty($this->attributes['jabatan_id']) && Schema::hasTable('jabatan')) {
            return Jabatan::where('id', $this->attributes['jabatan_id'])->value('nama');
        }

        return null;
    }

    public function setJabatanAttribute($value): void
    {
        if (is_numeric($value)) {
            $this->attributes['jabatan_id'] = (int) $value;
        } elseif ($value instanceof Jabatan || $value instanceof Position) {
            $this->attributes['jabatan_id'] = $value->id;
        } elseif (is_string($value)) {
            if (Schema::hasTable('jabatan')) {
                $j = Jabatan::where('kode', $value)->orWhere('nama', $value)->first();
                if (! $j) {
                    $code = strtoupper(substr(preg_replace('/[^a-zA-Z0-9]/', '', $value) ?: 'STAFF', 0, 10));
                    $isApprover = (bool) preg_match(self::approverRegex(), $value);
                    $j = Jabatan::firstOrCreate(
                        ['kode' => $code],
                        ['nama' => $value, 'is_approver' => $isApprover, 'urutan' => 99, 'is_active' => true]
                    );
                }
                $this->attributes['jabatan_id'] = $j->id;
            } else {
                $this->attributes['jabatan'] = $value;
            }
        }
    }

    public function getPositionIdAttribute(): ?int
    {
        return $this->attributes['jabatan_id'] ?? null;
    }

    public function setPositionIdAttribute(?int $value): void
    {
        $this->attributes['jabatan_id'] = $value;
    }

    public function getHasSignatureAttribute(): bool
    {
        return ! empty($this->signature_path);
    }

    /** Jabatan Asmen / Manager / KDaop / VP atau level Admin/Super Admin (pihak berwenang/verifikator). */
    public function getIsApproverPositionAttribute(): bool
    {
        if ($this->isAdminLevel()) {
            return true;
        }

        if (! empty($this->jabatan_id)) {
            $j = $this->relationLoaded('jabatanRelasi') ? $this->getRelation('jabatanRelasi') : $this->jabatanRelasi;
            if ($j && $j->is_approver) {
                return true;
            }
        }

        return (bool) preg_match(self::approverRegex(), (string) $this->jabatan);
    }

    public function isVerifier(): bool
    {
        return $this->isAdminLevel() || $this->is_approver_position;
    }

    public static function approverRegex(): string
    {
        $words = array_map(fn ($w) => preg_quote($w, '/'), config('sipakai.approver_jabatan') ?? ['Manager', 'Asmen', 'KDaop', 'VP']);

        return '/\b('.implode('|', $words).')\b/i';
    }

    public function isAdminLevel(): bool
    {
        return in_array($this->role, [self::ROLE_ADMIN, self::ROLE_SUPER_ADMIN], true);
    }

    public function isSuperAdmin(): bool
    {
        return $this->role === self::ROLE_SUPER_ADMIN;
    }
}
