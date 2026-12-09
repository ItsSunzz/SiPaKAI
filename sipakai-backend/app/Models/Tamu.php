<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Tamu extends Model
{
    protected $table = 'tamu';

    protected $fillable = [
        'tanggal_kunjungan', 'visit_date', 'nomor_kartu_tamu', 'visitor_card_no',
        'nama', 'name', 'instansi', 'institution', 'keperluan', 'purpose',
        'tujuan_nama', 'host_name', 'telepon', 'phone', 'jam_masuk', 'time_in',
        'jam_keluar', 'time_out', 'ttd_tamu_path', 'visitor_signature_path',
        'ttd_petugas_path', 'officer_signature_path', 'checkout_token_hash',
        'checkout_token', 'divalidasi_oleh', 'validated_by', 'divalidasi_pada', 'validated_at',
        'estimated_end_time',
        'checkout_requested_at',
        'checkout_status',
        'checkout_confirmed_by',
        'checkout_confirmed_at',
        'checkout_type',
    ];

    protected $hidden = [
        'ttd_tamu_path', 'visitor_signature_path',
        'ttd_petugas_path', 'officer_signature_path',
        'checkout_token_hash',
    ];

    protected $appends = [
        'visit_date', 'visitor_card_no', 'name', 'institution', 'purpose',
        'host_name', 'phone', 'time_in', 'time_out', 'validated_by', 'validated_at',
    ];

    protected function casts(): array
    {
        return [
            'tanggal_kunjungan' => 'date:Y-m-d',
            'divalidasi_pada' => 'datetime',
            'checkout_requested_at' => 'datetime',
            'checkout_confirmed_at' => 'datetime',
        ];
    }

    public function newEloquentBuilder($query): Builder
    {
        return new class($query) extends Builder
        {
            protected function mapColumn(string $column): string
            {
                return match ($column) {
                    'visit_date' => 'tanggal_kunjungan',
                    'visitor_card_no' => 'nomor_kartu_tamu',
                    'name' => 'nama',
                    'institution' => 'instansi',
                    'purpose' => 'keperluan',
                    'host_name' => 'tujuan_nama',
                    'phone' => 'telepon',
                    'time_in' => 'jam_masuk',
                    'time_out' => 'jam_keluar',
                    'visitor_signature_path' => 'ttd_tamu_path',
                    'officer_signature_path' => 'ttd_petugas_path',
                    'validated_by' => 'divalidasi_oleh',
                    'validated_at' => 'divalidasi_pada',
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

            public function whereDate($column, $operator, $value = null, $boolean = 'and')
            {
                if (is_string($column)) {
                    $column = $this->mapColumn($column);
                }

                return parent::whereDate($column, $operator, $value, $boolean);
            }

            public function whereNull($columns, $boolean = 'and', $not = false)
            {
                if (is_string($columns)) {
                    $columns = $this->mapColumn($columns);
                }

                return parent::whereNull($columns, $boolean, $not);
            }

            public function orderBy($column, $direction = 'asc')
            {
                if (is_string($column)) {
                    $column = $this->mapColumn($column);
                }

                return parent::orderBy($column, $direction);
            }

            public function latest($column = 'created_at')
            {
                if (is_string($column)) {
                    $column = $this->mapColumn($column);
                }

                return parent::latest($column);
            }
        };
    }

    public function validator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'divalidasi_oleh');
    }

    public function verifyCheckoutToken(string $token): bool
    {
        if (! empty($this->checkout_token_hash)) {
            return hash_equals($this->checkout_token_hash, hash('sha256', $token));
        }

        return hash_equals((string) ($this->attributes['checkout_token'] ?? ''), $token);
    }

    // Alias kompatibilitas
    public function getVisitDateAttribute(): ?string
    {
        return $this->attributes['tanggal_kunjungan'] ?? null;
    }

    public function setVisitDateAttribute(?string $value): void
    {
        $this->attributes['tanggal_kunjungan'] = $value;
    }

    public function getVisitorCardNoAttribute(): ?string
    {
        return $this->attributes['nomor_kartu_tamu'] ?? null;
    }

    public function setVisitorCardNoAttribute(?string $value): void
    {
        $this->attributes['nomor_kartu_tamu'] = $value;
    }

    public function getNameAttribute(): ?string
    {
        return $this->attributes['nama'] ?? null;
    }

    public function setNameAttribute(?string $value): void
    {
        $this->attributes['nama'] = $value;
    }

    public function getInstitutionAttribute(): ?string
    {
        return $this->attributes['instansi'] ?? null;
    }

    public function setInstitutionAttribute(?string $value): void
    {
        $this->attributes['instansi'] = $value;
    }

    public function getPurposeAttribute(): ?string
    {
        return $this->attributes['keperluan'] ?? null;
    }

    public function setPurposeAttribute(?string $value): void
    {
        $this->attributes['keperluan'] = $value;
    }

    public function getHostNameAttribute(): ?string
    {
        return $this->attributes['tujuan_nama'] ?? null;
    }

    public function setHostNameAttribute(?string $value): void
    {
        $this->attributes['tujuan_nama'] = $value;
    }

    public function getPhoneAttribute(): ?string
    {
        return $this->attributes['telepon'] ?? null;
    }

    public function setPhoneAttribute(?string $value): void
    {
        $this->attributes['telepon'] = $value;
    }

    public function getTimeInAttribute(): ?string
    {
        return $this->attributes['jam_masuk'] ?? null;
    }

    public function setTimeInAttribute(?string $value): void
    {
        $this->attributes['jam_masuk'] = $value;
    }

    public function getTimeOutAttribute(): ?string
    {
        return $this->attributes['jam_keluar'] ?? null;
    }

    public function setTimeOutAttribute(?string $value): void
    {
        $this->attributes['jam_keluar'] = $value;
    }

    public function getVisitorSignaturePathAttribute(): ?string
    {
        return $this->attributes['ttd_tamu_path'] ?? null;
    }

    public function setVisitorSignaturePathAttribute(?string $value): void
    {
        $this->attributes['ttd_tamu_path'] = $value;
    }

    public function getOfficerSignaturePathAttribute(): ?string
    {
        return $this->attributes['ttd_petugas_path'] ?? null;
    }

    public function setOfficerSignaturePathAttribute(?string $value): void
    {
        $this->attributes['ttd_petugas_path'] = $value;
    }

    public ?string $plain_checkout_token = null;

    public function setCheckoutTokenAttribute(?string $value): void
    {
        if ($value !== null) {
            $this->attributes['checkout_token_hash'] = hash('sha256', $value);
            $this->plain_checkout_token = $value;
        }
    }

    public function getCheckoutTokenAttribute(): ?string
    {
        return $this->plain_checkout_token ?? $this->attributes['checkout_token'] ?? null;
    }

    public function getValidatedByAttribute(): ?int
    {
        return $this->attributes['divalidasi_oleh'] ?? null;
    }

    public function setValidatedByAttribute(?int $value): void
    {
        $this->attributes['divalidasi_oleh'] = $value;
    }

    public function getValidatedAtAttribute(): mixed
    {
        return $this->attributes['divalidasi_pada'] ?? null;
    }

    public function setValidatedAtAttribute(mixed $value): void
    {
        $this->attributes['divalidasi_pada'] = $value;
    }
    public function checkoutConfirmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'checkout_confirmed_by');
    }
}
