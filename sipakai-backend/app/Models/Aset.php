<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Aset extends Model
{
    public const ACTIVE = 'active';

    public const AWAITING_DESTRUCTION = 'awaiting_destruction';

    public const DESTROYED = 'destroyed';

    public const UNFIT = 'unfit';

    public const STATUSES = [self::ACTIVE, self::AWAITING_DESTRUCTION, self::DESTROYED, self::UNFIT];

    public const CI_STATUS_DEPLOYED = 'Deployed';

    public const CI_STATUS_EOL = 'End of Life';

    public const CI_STATUS_INVENTORY = 'In Inventory';

    public const CI_STATUS_IN_REPAIR = 'In Repair';

    public const CI_STATUS_ON_LOAN = 'On Loan';

    public const CI_STATUS_DESTROYED = 'Destroyed';

    public const CI_STATUSES = [
        self::CI_STATUS_DEPLOYED,
        self::CI_STATUS_EOL,
        self::CI_STATUS_INVENTORY,
        self::CI_STATUS_IN_REPAIR,
        self::CI_STATUS_ON_LOAN,
        self::CI_STATUS_DESTROYED,
    ];

    /** Status CI operasional yang dapat dipilih untuk aset aktif. */
    public const CI_OPERATIONAL_STATUSES = [
        self::CI_STATUS_DEPLOYED,
        self::CI_STATUS_EOL,
        self::CI_STATUS_INVENTORY,
        self::CI_STATUS_IN_REPAIR,
        self::CI_STATUS_ON_LOAN,
    ];

    protected $table = 'aset';

    protected $fillable = [
        'kode_aset', 'asset_code', 'ci_id',
        'nama', 'name', 'product_name',
        'tipe', 'type',
        'tier_1', 'tier_2', 'tier_3',
        'merk_tipe', 'brand_series', 'manufacturer',
        'nomor_seri', 'serial_number',
        'lokasi', 'location', 'site',
        'company',
        'nilai_buku', 'book_value',
        'status', 'status_ci',
        'nama_pemegang', 'holder_name',
        'nipp_pemegang', 'holder_nipp',
    ];

    protected $appends = [
        'asset_code', 'ci_id',
        'name', 'product_name',
        'type', 'jenis_aset',
        'brand_series', 'manufacturer',
        'serial_number',
        'location', 'site',
        'book_value',
        'is_destroyed',
    ];

    protected static function booted(): void
    {
        static::saving(function (Aset $aset) {
            if ($aset->status === self::DESTROYED || strcasecmp((string) $aset->status_ci, self::CI_STATUS_DESTROYED) === 0) {
                $aset->status = self::DESTROYED;
                $aset->status_ci = self::CI_STATUS_DESTROYED;
            }
        });
    }

    protected function casts(): array
    {
        return ['nilai_buku' => 'decimal:2'];
    }

    public function items(): HasMany
    {
        return $this->hasMany(ItemDokumen::class, 'aset_id');
    }

    /**
     * Petakan Tier 1 / Tipe aset ke salah satu opsi jenis_aset DSP-01 & DSP-02
     * (Fisik, Jaringan, Informasi, Informasi HC, Informasi SC).
     */
    public static function mapToJenisAset(?string $tier1OrTipe): string
    {
        $val = strtolower(trim((string) $tier1OrTipe));

        return match (true) {
            $val === 'jaringan' || str_contains($val, 'network') => 'Jaringan',
            $val === 'informasi hc' => 'Informasi HC',
            $val === 'informasi sc' => 'Informasi SC',
            $val === 'informasi' || str_contains($val, 'application') || str_contains($val, 'software') => 'Informasi',
            default => 'Fisik',
        };
    }

    /**
     * Normalisasi input status (mendukung status siklus hidup internal maupun Status* dari template Excel CI).
     * Jika status destroyed / dimusnahkan, status_ci otomatis disinkronkan ke Destroyed dan sebaliknya.
     *
     * @return array{status: string, status_ci: ?string}
     */
    public static function resolveStatuses(?string $rawStatus, ?string $rawStatusCi = null): array
    {
        $statusTrim = trim((string) $rawStatus);
        $statusCiTrim = trim((string) $rawStatusCi);

        $lower = strtolower($statusTrim);
        $lowerCi = strtolower($statusCiTrim);

        if ($lower === self::DESTROYED || $lowerCi === strtolower(self::CI_STATUS_DESTROYED) || $lower === 'dimusnahkan' || $lowerCi === 'dimusnahkan') {
            return [
                'status' => self::DESTROYED,
                'status_ci' => self::CI_STATUS_DESTROYED,
            ];
        }

        $statusCi = $statusCiTrim !== '' ? $statusCiTrim : null;

        // Normalisasi casing status CI
        if ($statusCi !== null) {
            foreach (self::CI_STATUSES as $opt) {
                if (strcasecmp($statusCi, $opt) === 0) {
                    $statusCi = $opt;
                    break;
                }
            }
        }

        if (in_array($lower, self::STATUSES, true)) {
            return [
                'status' => $lower,
                'status_ci' => $lower === self::DESTROYED ? self::CI_STATUS_DESTROYED : $statusCi,
            ];
        }

        foreach (self::CI_STATUSES as $ciOption) {
            if (strcasecmp($statusTrim, $ciOption) === 0) {
                $statusCi = $statusCi ?? $ciOption;

                return [
                    'status' => $ciOption === self::CI_STATUS_DESTROYED ? self::DESTROYED : self::ACTIVE,
                    'status_ci' => $statusCi,
                ];
            }
        }

        if ($statusTrim !== '' && $statusCi === null) {
            $statusCi = $statusTrim;
        }

        return [
            'status' => self::ACTIVE,
            'status_ci' => $statusCi,
        ];
    }

    /**
     * Apakah aset telah berstatus dimusnahkan (Destroyed) sehingga tidak dapat lagi dipilih atau diajukan.
     */
    public function getIsDestroyedAttribute(): bool
    {
        return $this->status === self::DESTROYED || strcasecmp((string) $this->status_ci, self::CI_STATUS_DESTROYED) === 0;
    }

    // Alias kompatibilitas (kode_aset / asset_code / ci_id)
    public function getAssetCodeAttribute(): ?string
    {
        return $this->attributes['kode_aset'] ?? null;
    }

    public function setAssetCodeAttribute(?string $value): void
    {
        $this->attributes['kode_aset'] = $value;
    }

    public function getCiIdAttribute(): ?string
    {
        return $this->attributes['kode_aset'] ?? null;
    }

    public function setCiIdAttribute(?string $value): void
    {
        $this->attributes['kode_aset'] = $value;
    }

    // Alias nama / name / product_name
    public function getNameAttribute(): ?string
    {
        return $this->attributes['nama'] ?? null;
    }

    public function setNameAttribute(?string $value): void
    {
        $this->attributes['nama'] = $value;
    }

    public function getProductNameAttribute(): ?string
    {
        return $this->attributes['nama'] ?? null;
    }

    public function setProductNameAttribute(?string $value): void
    {
        $this->attributes['nama'] = $value;
    }

    // Alias tipe / type / jenis_aset
    public function getTypeAttribute(): ?string
    {
        return $this->attributes['tipe'] ?? $this->attributes['tier_1'] ?? null;
    }

    public function setTypeAttribute(?string $value): void
    {
        $this->attributes['tipe'] = $value;
    }

    public function getJenisAsetAttribute(): string
    {
        return self::mapToJenisAset($this->attributes['tipe'] ?? $this->attributes['tier_1'] ?? null);
    }

    // Alias merk_tipe / brand_series / manufacturer
    public function getBrandSeriesAttribute(): ?string
    {
        return $this->attributes['merk_tipe'] ?? null;
    }

    public function setBrandSeriesAttribute(?string $value): void
    {
        $this->attributes['merk_tipe'] = $value;
    }

    public function getManufacturerAttribute(): ?string
    {
        return $this->attributes['merk_tipe'] ?? null;
    }

    public function setManufacturerAttribute(?string $value): void
    {
        $this->attributes['merk_tipe'] = $value;
    }

    // Alias nomor_seri / serial_number
    public function getSerialNumberAttribute(): ?string
    {
        return $this->attributes['nomor_seri'] ?? null;
    }

    public function setSerialNumberAttribute(?string $value): void
    {
        $this->attributes['nomor_seri'] = $value;
    }

    // Alias lokasi / location / site
    public function getLocationAttribute(): ?string
    {
        return $this->attributes['lokasi'] ?? null;
    }

    public function setLocationAttribute(?string $value): void
    {
        $this->attributes['lokasi'] = $value;
    }

    public function getSiteAttribute(): ?string
    {
        return $this->attributes['lokasi'] ?? null;
    }

    public function setSiteAttribute(?string $value): void
    {
        $this->attributes['lokasi'] = $value;
    }

    // Alias nilai_buku / book_value
    public function getBookValueAttribute(): mixed
    {
        return $this->attributes['nilai_buku'] ?? null;
    }

    public function setBookValueAttribute(mixed $value): void
    {
        $this->attributes['nilai_buku'] = $value;
    }

    // Alias nama_pemegang / holder_name & nipp_pemegang / holder_nipp
    public function getHolderNameAttribute(): ?string
    {
        return $this->attributes['nama_pemegang'] ?? null;
    }

    public function setHolderNameAttribute(?string $value): void
    {
        $this->attributes['nama_pemegang'] = $value;
    }

    public function getHolderNippAttribute(): ?string
    {
        return $this->attributes['nipp_pemegang'] ?? null;
    }

    public function setHolderNippAttribute(?string $value): void
    {
        $this->attributes['nipp_pemegang'] = $value;
    }
}
