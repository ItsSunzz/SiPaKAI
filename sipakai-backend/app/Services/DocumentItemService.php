<?php

namespace App\Services;

use App\Models\Aset;
use App\Models\Dokumen;
use App\Models\ItemDokumen;
use App\Models\User;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

/**
 * Menjembatani bentuk payload API (baris form) <-> tabel aset + item_dokumen.
 * Kontrak API tidak berubah: frontend tetap mengirim/menerima baris dengan nama field yang sama.
 */
class DocumentItemService
{
    public const MASK = '********';

    /** Ganti seluruh baris item dokumen (dipakai saat create/update). */
    public function replace(Dokumen $doc, array $rows): void
    {
        DB::transaction(function () use ($doc, $rows) {
            $doc->items()->delete();

            foreach (array_values($rows) as $i => $row) {
                $spec = $this->assetSpec($doc->type, $row);
                $asset = $spec ? $this->upsertAsset($spec) : null;

                $doc->items()->create($this->itemFields($doc->type, $row) + [
                    'baris_ke' => $i + 1,
                    'aset_id' => $asset?->id,
                    'snapshot_aset' => $spec ? [
                        'code' => $spec['kode_aset'], 'name' => $spec['nama'], 'type' => $spec['tipe'] ?? null,
                        'brand_series' => $spec['merk_tipe'] ?? null, 'serial_number' => $spec['nomor_seri'] ?? null,
                    ] : null,
                ]);
            }

            $doc->unsetRelation('items');
        });
    }

    /** Bentuk ulang baris seperti payload asli. Password HO-02 terlihat oleh pengguna yang berhak melihat dokumen. */
    public function rows(Dokumen $doc, ?User $viewer = null): array
    {
        $doc->loadMissing('items');

        return $doc->items->map(fn (ItemDokumen $it) => $this->toRow($doc, $it, $viewer))->values()->all();
    }

    private function toRow(Dokumen $doc, ItemDokumen $it, ?User $viewer): array
    {
        $s = $it->snapshot_aset ?? $it->asset_snapshot ?? [];

        return match ($doc->type) {
            'dsp01' => [
                'asset_id' => $it->aset_id, 'nama_aset' => $s['name'] ?? null, 'jenis_aset' => $s['type'] ?? null,
                'id_aset' => $s['code'] ?? null, 'alasan_pemusnahan' => $it->alasan ?? $it->reason,
            ],
            'dsp02' => [
                'asset_id' => $it->aset_id, 'nama_aset' => $s['name'] ?? null, 'jenis_aset' => $s['type'] ?? null,
                'id_aset' => $s['code'] ?? null, 'metode_pemusnahan' => $it->metode ?? $it->method,
            ],
            'dsp03' => [
                'asset_id' => $it->aset_id, 'nama_barang' => $s['name'] ?? null, 'jumlah' => $it->jumlah ?? $it->quantity,
                'serial_nomor' => $s['serial_number'] ?? null, 'no_inventaris' => $s['code'] ?? null,
                'lokasi_aset' => $it->lokasi ?? $it->location, 'keterangan' => $it->catatan ?? $it->note,
            ],
            'ho01' => [
                'asset_id' => $it->aset_id, 'nama_barang' => $s['name'] ?? null, 'brand_series' => $s['brand_series'] ?? null,
                'no_inventaris' => $s['code'] ?? null, 'serial_number' => $s['serial_number'] ?? null, 'keterangan' => $it->catatan ?? $it->note,
            ],
            'ho02' => [
                'nama_aplikasi' => $it->nama_aplikasi ?? $it->app_name, 'username' => $it->username_aplikasi ?? $it->app_username,
                'password' => $this->secretFor($it),
            ],
            default => [],
        };
    }

    private function secretFor(ItemDokumen $it): string
    {
        $secret = $it->password_aplikasi ?? $it->app_secret;
        if (! $secret) {
            return '(telah dihapus)';
        }

        try {
            return Crypt::decryptString($secret);
        } catch (\Throwable) {
            return self::MASK;
        }
    }

    /** Kolom item_dokumen dari sebuah baris form. */
    private function itemFields(string $type, array $r): array
    {
        return match ($type) {
            'dsp01' => ['alasan' => $r['alasan_pemusnahan'] ?? $r['alasan'] ?? null],
            'dsp02' => ['metode' => $r['metode_pemusnahan'] ?? $r['metode'] ?? null],
            'dsp03' => [
                'jumlah' => $r['jumlah'] ?? null,
                'lokasi' => $r['lokasi_aset'] ?? $r['lokasi'] ?? null,
                'catatan' => $r['keterangan'] ?? $r['catatan'] ?? null,
            ],
            'ho01' => ['catatan' => $r['keterangan'] ?? $r['catatan'] ?? null],
            'ho02' => [
                'nama_aplikasi' => $r['nama_aplikasi'] ?? null,
                'username_aplikasi' => $r['username'] ?? null,
                'password_aplikasi' => isset($r['password']) && $r['password'] !== '' ? Crypt::encryptString($r['password']) : null,
            ],
            default => [],
        };
    }

    /** Data aset dari baris form (null jika jenis dokumen tidak berisi aset). */
    private function assetSpec(string $type, array $r): ?array
    {
        $spec = match ($type) {
            'dsp01', 'dsp02' => [
                'kode_aset' => $r['id_aset'] ?? null, 'nama' => $r['nama_aset'] ?? null, 'tipe' => $r['jenis_aset'] ?? null,
            ],
            'dsp03' => [
                'kode_aset' => $r['no_inventaris'] ?? null, 'nama' => $r['nama_barang'] ?? null,
                'nomor_seri' => $r['serial_nomor'] ?? null, 'lokasi' => $r['lokasi_aset'] ?? null,
            ],
            'ho01' => [
                'kode_aset' => $r['no_inventaris'] ?? null, 'nama' => $r['nama_barang'] ?? null,
                'merk_tipe' => $r['brand_series'] ?? null, 'nomor_seri' => $r['serial_number'] ?? null,
            ],
            default => null,
        };

        return $spec && ! blank($spec['kode_aset']) ? array_map(fn ($v) => blank($v) ? null : $v, $spec) : null;
    }

    /** Cari aset berdasarkan kode, buat jika belum ada. Field yang sudah terisi tidak ditimpa. */
    private function upsertAsset(array $spec): Aset
    {
        $code = $spec['kode_aset'];
        $name = $spec['nama'];
        $type = $spec['tipe'] ?? null;
        $brand = $spec['merk_tipe'] ?? null;
        $sn = $spec['nomor_seri'] ?? null;
        $loc = $spec['lokasi'] ?? null;

        $asset = Aset::firstOrCreate(
            ['kode_aset' => $code],
            ['nama' => $name, 'tipe' => $type, 'merk_tipe' => $brand, 'nomor_seri' => $sn, 'lokasi' => $loc, 'status' => Aset::ACTIVE]
        );

        if (blank($asset->tipe) && ! blank($type)) {
            $asset->tipe = $type;
        }
        if (blank($asset->merk_tipe) && ! blank($brand)) {
            $asset->merk_tipe = $brand;
        }
        if (blank($asset->nomor_seri) && ! blank($sn)) {
            $asset->nomor_seri = $sn;
        }
        if (blank($asset->lokasi) && ! blank($loc)) {
            $asset->lokasi = $loc;
        }

        if ($asset->isDirty()) {
            $asset->save();
        }

        return $asset;
    }
}
