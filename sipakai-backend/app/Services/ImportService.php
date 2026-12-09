<?php

namespace App\Services;

use App\Models\Aset;
use App\Models\Jabatan;
use App\Models\User;
use App\Models\Visitor;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use SimpleXMLElement;
use ZipArchive;

/**
 * Layanan import data (CSV, XLSX, JSON) untuk seluruh modul SIPAKAI:
 * - Dokumen: dsp01, dsp02, dsp03, ho01, ho02
 * - Master Aset: assets (mendukung penuh format template Excel KAI Daop: CI ID+, Product Name+, Manufacturer, Serial Number, Status*, Tier 1..3, Company+, Site+)
 * - Buku Tamu: visitors
 * - Manajemen User: users
 * - Master Jabatan: positions
 */
class ImportService
{
    public const DOCUMENT_MODULES = ['dsp01', 'dsp02', 'dsp03', 'ho01', 'ho02'];

    public const ALL_MODULES = ['dsp01', 'dsp02', 'dsp03', 'ho01', 'ho02', 'assets', 'visitors', 'users', 'positions'];

    public function __construct(
        private DocumentService $documents,
        private DocumentItemService $items,
    ) {}

    /**
     * Ekstrak baris asosiatif dari file upload (CSV, TXT, XLSX, JSON) atau array rows.
     *
     * @param  array<int, array<string, mixed>>|null  $rawRows
     * @return array<int, array<string, mixed>>
     */
    public function extractRows(?UploadedFile $file = null, ?array $rawRows = null): array
    {
        if (is_array($rawRows) && ! empty($rawRows)) {
            return array_values(array_filter(
                array_map(fn ($row) => is_array($row) ? $this->normalizeRowKeys($row) : [], $rawRows),
                fn (array $row) => ! $this->isRowEmpty($row)
            ));
        }

        if (! $file) {
            throw ValidationException::withMessages([
                'file' => ['File import (CSV, XLSX, atau JSON) atau data baris (rows) wajib dikirim.'],
            ]);
        }

        $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'csv');
        $path = $file->getRealPath() ?: $file->getPathname();

        $rows = match ($ext) {
            'xlsx' => $this->parseXlsx($path),
            'json' => $this->parseJson($path),
            'csv', 'txt' => $this->parseCsv($path),
            default => $this->detectAndParse($path),
        };

        if (empty($rows)) {
            throw ValidationException::withMessages([
                'file' => ['File import kosong atau tidak memiliki baris data yang valid.'],
            ]);
        }

        return $rows;
    }

    /**
     * Definisi kolom template & contoh baris untuk setiap modul.
     *
     * @return array{headers: array<int, string>, sample: array<int, array<int, string|int|float>>, filename: string}
     */
    public function templateDefinition(string $module): array
    {
        $module = strtolower(trim($module));

        return match ($module) {
            'dsp01' => [
                'filename' => 'template-import-dsp01.csv',
                'headers' => ['nama_aset', 'jenis_aset', 'id_aset', 'alasan_pemusnahan', 'tanggal_permohonan', 'unit_kerja'],
                'sample' => [
                    ['Server Dell PowerEdge', 'Fisik', 'IT.045.0120.1.B060.00001', 'Rusak berat dan sudah melewati masa pakai', now()->toDateString(), 'Daop 6 Yogyakarta'],
                    ['Switch Cisco Catalyst', 'Jaringan', 'IT.045.0120.1.B060.00002', 'Port mati total', now()->toDateString(), 'Daop 6 Yogyakarta'],
                ],
            ],
            'dsp02' => [
                'filename' => 'template-import-dsp02.csv',
                'headers' => ['nama_aset', 'jenis_aset', 'id_aset', 'metode_pemusnahan', 'business_area', 'tanggal_pelaksanaan', 'waktu_pelaksanaan', 'lokasi', 'nomor_referensi'],
                'sample' => [
                    ['Server Dell PowerEdge', 'Fisik', 'IT.045.0120.1.B060.00001', 'Penghancuran fisik', 'B060', now()->toDateString(), '14:00', '9160 - Information Sys', '0001/10/2026'],
                ],
            ],
            'dsp03' => [
                'filename' => 'template-import-dsp03.csv',
                'headers' => ['nama_barang', 'jumlah', 'serial_nomor', 'no_inventaris', 'lokasi_aset', 'keterangan', 'tanggal', 'nama_pelaksana', 'nipp_pelaksana', 'jabatan_pelaksana', 'lokasi', 'status_kondisi', 'saksi_1', 'saksi_2'],
                'sample' => [
                    ['8U IndoRack', 1, 'WM_PAM DAOP', 'IT.045.0120.1.B060.00001', '9160 - Information Sys', 'Rusak total', now()->toDateString(), 'Budi Santoso', '12345678', 'Staff TI', 'Daop 6 Yogyakarta', 'Dimusnahkan', 'Andi Wijaya', 'Siti Aminah'],
                ],
            ],
            'ho01' => [
                'filename' => 'template-import-ho01.csv',
                'headers' => ['nama_barang', 'brand_series', 'no_inventaris', 'serial_number', 'keterangan', 'tanggal_serah_terima', 'tempat_serah_terima', 'nama_unit', 'wilayah', 'penyerah_nama', 'penyerah_nipp', 'penyerah_jabatan', 'penerima_nama', 'penerima_nipp', 'penerima_jabatan'],
                'sample' => [
                    ['8U', 'IndoRack', 'IT.045.0120.1.B060.00001', 'WM_PAM DAOP', 'Kondisi baik dan lengkap', now()->toDateString(), 'Yogyakarta', 'Unit Sistem Informasi', 'Daop 6 Yogyakarta', 'Penyerah TI', 'P001', 'Staff Hardware', 'Penerima User', 'P002', 'Staff Operasional'],
                ],
            ],
            'ho02' => [
                'filename' => 'template-import-ho02.csv',
                'headers' => ['nama_aplikasi', 'username', 'password', 'keperluan', 'masa_aktif_mulai', 'masa_aktif_sampai', 'penerima_nama', 'penerima_nipp_identitas', 'penerima_jabatan_instansi'],
                'sample' => [
                    ['SIPAKAI', 'user.ti', 'Rahasia-123', 'Akses aplikasi operasional TI', now()->toDateString(), now()->addMonths(6)->toDateString(), 'Pengguna Aplikasi', 'P002', 'Unit TI'],
                ],
            ],
            'assets', 'aset' => [
                'filename' => 'template-import-assets.csv',
                'headers' => ['CI ID+', 'Product Name+', 'Manufacturer', 'Serial Number', 'Status*', 'Tier 1', 'Tier 2', 'Tier 3', 'Company+', 'Site+'],
                'sample' => [
                    ['IT.045.0120.1.B060.00001', '8U', 'IndoRack', 'WM_PAM DAOP', 'Deployed', 'Hardware', 'Data Center', 'Rack Server / wallmount', 'PT Kereta Api Indonesia (Persero)', '9160 - Information Sys'],
                    ['IT.045.0120.1.B060.00002', '8U', 'IndoRack', 'WM-PAM-LPN', 'Deployed', 'Hardware', 'Data Center', 'Rack Server / wallmount', 'PT Kereta Api Indonesia (Persero)', '9160 - Sta. LPN'],
                ],
            ],
            'visitors', 'visitor', 'buku_tamu' => [
                'filename' => 'template-import-visitors.csv',
                'headers' => ['visit_date', 'visitor_card_no', 'name', 'institution', 'purpose', 'host_name', 'phone', 'time_in', 'time_out'],
                'sample' => [
                    [now()->toDateString(), 'BT-001', 'Ahmad Fauzi', 'PT Telkom Indonesia', 'Maintenance jaringan server', 'Budi Santoso', '081234567890', '09:00', '11:30'],
                ],
            ],
            'users', 'user' => [
                'filename' => 'template-import-users.csv',
                'headers' => ['nip', 'name', 'jabatan', 'unit_kerja', 'role', 'password', 'is_active'],
                'sample' => [
                    ['19950101', 'Pegawai Baru', 'Staff TI', 'Unit Sistem Informasi', 'user', 'Password123!', 1],
                ],
            ],
            'positions', 'position', 'jabatan' => [
                'filename' => 'template-import-positions.csv',
                'headers' => ['kode', 'nama', 'is_approver', 'urutan', 'is_active'],
                'sample' => [
                    ['STAFF_TI', 'Staff Teknologi Informasi', 0, 10, 1],
                    ['MGR_TI', 'Manager Teknologi Informasi', 1, 2, 1],
                ],
            ],
            default => abort(422, 'Modul import tidak dikenal.'),
        };
    }

    /**
     * Hasilkan string CSV dari definisi template modul.
     */
    public function generateCsvTemplate(string $module): string
    {
        $def = $this->templateDefinition($module);
        $stream = fopen('php://temp', 'r+');
        fputcsv($stream, $def['headers']);
        foreach ($def['sample'] as $row) {
            fputcsv($stream, $row);
        }
        rewind($stream);
        $csv = (string) stream_get_contents($stream);
        fclose($stream);

        return $csv;
    }

    /**
     * Pemetaan baris import ke struktur {data, items} untuk seluruh modul dokumen (dsp01, dsp02, dsp03, ho01, ho02).
     * Juga mendukung baris yang di-export dari template Excel Aset (CI ID+, Product Name+, Manufacturer, Tier 1, Site+).
     *
     * @param  array<int, array<string, mixed>>  $rows
     * @param  array<string, mixed>  $overrideData
     * @return array{data: array<string, mixed>, items: array<int, array<string, mixed>>}
     */
    public function mapDocumentPayload(string $type, User $user, array $rows, array $overrideData = []): array
    {
        $type = strtolower(trim($type));
        if (! in_array($type, self::DOCUMENT_MODULES, true)) {
            throw ValidationException::withMessages([
                'type' => ['Tipe dokumen import tidak valid. Gunakan: dsp01, dsp02, dsp03, ho01, atau ho02.'],
            ]);
        }

        $firstRow = $rows[0] ?? [];
        $mappedItems = [];

        foreach ($rows as $row) {
            if ($this->isReportFooterOrBannerRow($row)) {
                continue;
            }

            $item = match ($type) {
                'dsp01' => [
                    'nama_aset' => (string) ($row['nama_aset'] ?? $row['product_name'] ?? $row['nama_barang'] ?? $row['nama'] ?? $row['asset_name'] ?? ''),
                    'jenis_aset' => $this->normalizeJenisAset((string) ($row['jenis_aset'] ?? $row['tier_1'] ?? $row['tipe_aset'] ?? $row['tipe'] ?? 'Fisik')),
                    'id_aset' => (string) ($row['id_aset'] ?? $row['ci_id'] ?? $row['kode_aset'] ?? $row['no_inventaris'] ?? $row['asset_code'] ?? ''),
                    'alasan_pemusnahan' => (string) ($row['alasan_pemusnahan'] ?? $row['alasan'] ?? $row['keterangan'] ?? 'Rusak / tidak dapat digunakan'),
                ],
                'dsp02' => [
                    'nama_aset' => (string) ($row['nama_aset'] ?? $row['product_name'] ?? $row['nama_barang'] ?? $row['nama'] ?? $row['asset_name'] ?? ''),
                    'jenis_aset' => $this->normalizeJenisAset((string) ($row['jenis_aset'] ?? $row['tier_1'] ?? $row['tipe_aset'] ?? $row['tipe'] ?? 'Fisik')),
                    'id_aset' => (string) ($row['id_aset'] ?? $row['ci_id'] ?? $row['kode_aset'] ?? $row['no_inventaris'] ?? $row['asset_code'] ?? ''),
                    'metode_pemusnahan' => (string) ($row['metode_pemusnahan'] ?? $row['metode'] ?? $row['alasan_pemusnahan'] ?? 'Pemusnahan Fisik / Penghancuran'),
                ],
                'dsp03' => [
                    'nama_barang' => (string) ($row['nama_barang'] ?? $row['product_name'] ?? $row['nama_aset'] ?? $row['nama'] ?? $row['asset_name'] ?? ''),
                    'jumlah' => max(1, (int) ($row['jumlah'] ?? $row['qty'] ?? $row['quantity'] ?? 1)),
                    'serial_nomor' => $this->nullableString($row['serial_nomor'] ?? $row['serial_number'] ?? $row['nomor_seri'] ?? null),
                    'no_inventaris' => $this->nullableString($row['no_inventaris'] ?? $row['ci_id'] ?? $row['id_aset'] ?? $row['kode_aset'] ?? $row['asset_code'] ?? null),
                    'lokasi_aset' => $this->nullableString($row['lokasi_aset'] ?? $row['site'] ?? $row['lokasi'] ?? $row['unit_kerja'] ?? $user->unit_kerja ?? null),
                    'keterangan' => $this->nullableString($row['keterangan'] ?? $row['alasan_pemusnahan'] ?? $row['alasan'] ?? $row['tier_3'] ?? null),
                ],
                'ho01' => [
                    'nama_barang' => (string) ($row['nama_barang'] ?? $row['product_name'] ?? $row['nama_aset'] ?? $row['nama'] ?? ''),
                    'brand_series' => $this->nullableString($row['brand_series'] ?? $row['manufacturer'] ?? $row['merk_tipe'] ?? $row['merk'] ?? $row['brand'] ?? null),
                    'no_inventaris' => (string) ($row['no_inventaris'] ?? $row['ci_id'] ?? $row['id_aset'] ?? $row['kode_aset'] ?? ''),
                    'serial_number' => $this->nullableString($row['serial_number'] ?? $row['serial_nomor'] ?? $row['nomor_seri'] ?? null),
                    'keterangan' => $this->nullableString($row['keterangan'] ?? $row['catatan'] ?? $row['tier_3'] ?? null),
                ],
                'ho02' => [
                    'nama_aplikasi' => (string) ($row['nama_aplikasi'] ?? $row['aplikasi'] ?? $row['application'] ?? ''),
                    'username' => (string) ($row['username'] ?? $row['user'] ?? $row['akun'] ?? ''),
                    'password' => (string) ($row['password'] ?? $row['pass'] ?? $row['kata_sandi'] ?? ''),
                ],
            };

            if (! empty($row['asset_id'])) {
                $item['asset_id'] = (int) $row['asset_id'];
            }

            $mappedItems[] = $item;
        }

        $headerFromRows = $this->extractHeaderFromFirstRow($type, $user, $firstRow);
        $mergedData = array_replace_recursive($headerFromRows, $overrideData);

        [$preparedData, $preparedItems] = $this->documents->prepare($type, $user, $mergedData, $mappedItems);

        return [
            'data' => $preparedData,
            'items' => $preparedItems,
        ];
    }

    /**
     * Import data Master Aset dari baris Excel (.xlsx) / CSV / JSON.
     * Mendukung template Excel Daop:
     * CI ID+, Product Name+, Manufacturer, Serial Number, Status*, Tier 1, Tier 2, Tier 3, Company+, Site+
     *
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<int, Aset>
     */
    public function importAssets(array $rows): array
    {
        return DB::transaction(function () use ($rows) {
            $validPayloads = [];

            foreach ($rows as $idx => $row) {
                if ($this->isReportFooterOrBannerRow($row)) {
                    continue;
                }

                $kode = trim((string) ($row['ci_id'] ?? $row['kode_aset'] ?? $row['asset_code'] ?? $row['id_aset'] ?? $row['no_inventaris'] ?? ''));
                $nama = trim((string) ($row['product_name'] ?? $row['nama'] ?? $row['name'] ?? $row['nama_aset'] ?? $row['nama_barang'] ?? ''));

                if ($kode === '' || $nama === '') {
                    throw ValidationException::withMessages([
                        "rows.{$idx}" => ['Kolom CI ID+ (kode_aset) dan Product Name+ (nama) wajib diisi pada setiap baris import aset.'],
                    ]);
                }

                $tier1 = $this->nullableString($row['tier_1'] ?? $row['tier1'] ?? null);
                $tier2 = $this->nullableString($row['tier_2'] ?? $row['tier2'] ?? null);
                $tier3 = $this->nullableString($row['tier_3'] ?? $row['tier3'] ?? null);
                $explicitTipe = $this->nullableString($row['tipe'] ?? $row['type'] ?? $row['jenis_aset'] ?? null);
                $tipe = $explicitTipe ?? ($tier1 !== null ? Aset::mapToJenisAset($tier1) : null);

                $resolvedStatuses = Aset::resolveStatuses(
                    $this->nullableString($row['status'] ?? null),
                    $this->nullableString($row['status_ci'] ?? $row['ci_status'] ?? null)
                );

                $validPayloads[$kode] = [
                    'kode_aset' => $kode,
                    'nama' => $nama,
                    'tipe' => $tipe,
                    'tier_1' => $tier1,
                    'tier_2' => $tier2,
                    'tier_3' => $tier3,
                    'merk_tipe' => $this->nullableString($row['manufacturer'] ?? $row['merk_tipe'] ?? $row['brand_series'] ?? $row['merk'] ?? null),
                    'nomor_seri' => $this->nullableString($row['serial_number'] ?? $row['nomor_seri'] ?? $row['serial_nomor'] ?? null),
                    'lokasi' => $this->nullableString($row['site'] ?? $row['lokasi'] ?? $row['location'] ?? $row['lokasi_aset'] ?? null),
                    'company' => $this->nullableString($row['company'] ?? $row['perusahaan'] ?? null),
                    'nilai_buku' => isset($row['nilai_buku']) && $row['nilai_buku'] !== '' ? (float) $row['nilai_buku'] : (isset($row['book_value']) && $row['book_value'] !== '' ? (float) $row['book_value'] : null),
                    'status' => $resolvedStatuses['status'],
                    'status_ci' => $resolvedStatuses['status_ci'] ?? Aset::CI_STATUS_DEPLOYED,
                    'nama_pemegang' => $this->nullableString($row['nama_pemegang'] ?? $row['holder_name'] ?? null),
                    'nipp_pemegang' => $this->nullableString($row['nipp_pemegang'] ?? $row['holder_nipp'] ?? null),
                ];
            }

            if (empty($validPayloads)) {
                throw ValidationException::withMessages([
                    'file' => ['Tidak ditemukan baris data aset yang valid untuk diimport.'],
                ]);
            }

            // Gunakan chunked upsert agar ribuan baris (mis. 2.700+ aset Daop) selesai dalam < 1 detik
            $now = now();
            $upsertRows = array_map(fn (array $p) => $p + ['created_at' => $now, 'updated_at' => $now], array_values($validPayloads));

            foreach (array_chunk($upsertRows, 500) as $chunk) {
                Aset::upsert(
                    $chunk,
                    ['kode_aset'],
                    ['nama', 'tipe', 'tier_1', 'tier_2', 'tier_3', 'merk_tipe', 'nomor_seri', 'lokasi', 'company', 'nilai_buku', 'status', 'status_ci', 'nama_pemegang', 'nipp_pemegang', 'updated_at']
                );
            }

            $codes = array_keys($validPayloads);
            $imported = Aset::whereIn('kode_aset', array_slice($codes, 0, 200))->orderBy('id')->get()->all();
            $firstAsset = $imported[0] ?? null;

            if ($firstAsset) {
                ActivityLogger::record('asset.import', $firstAsset, [], [
                    'total_imported' => count($validPayloads),
                    'sample_codes' => array_slice($codes, 0, 10),
                ]);
            }

            // Jika jumlah baris <= 200 kembalikan semua model, jika > 200 kembalikan array sejumlah total_imported
            if (count($validPayloads) <= 200) {
                return $imported;
            }

            return array_values(array_map(fn (array $p) => new Aset($p), $validPayloads));
        });
    }

    /**
     * Import data Buku Tamu dari baris CSV/XLSX/JSON.
     *
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<int, Visitor>
     */
    public function importVisitors(array $rows): array
    {
        return DB::transaction(function () use ($rows) {
            $imported = [];

            foreach ($rows as $idx => $row) {
                $name = trim((string) ($row['name'] ?? $row['nama'] ?? $row['nama_tamu'] ?? ''));
                $purpose = trim((string) ($row['purpose'] ?? $row['keperluan'] ?? $row['tujuan'] ?? ''));
                $hostName = trim((string) ($row['host_name'] ?? $row['orang_yang_dituju'] ?? $row['bertemu_dengan'] ?? $row['host'] ?? ''));

                if ($name === '' || $purpose === '' || $hostName === '') {
                    throw ValidationException::withMessages([
                        "rows.{$idx}" => ['Kolom name (nama), purpose (keperluan), dan host_name (orang yang dituju) wajib diisi.'],
                    ]);
                }

                $cardNo = trim((string) ($row['visitor_card_no'] ?? $row['nomor_kartu_tamu'] ?? $row['no_kartu'] ?? ''));
                if ($cardNo === '') {
                    $cardNo = 'BT-'.now()->format('Ymd').'-'.strtoupper(Str::random(8));
                }

                $visitor = Visitor::create([
                    'visit_date' => $this->normalizeDate($row['visit_date'] ?? $row['tanggal_kunjungan'] ?? $row['tanggal'] ?? null) ?? today()->toDateString(),
                    'visitor_card_no' => $cardNo,
                    'name' => $name,
                    'institution' => $this->nullableString($row['institution'] ?? $row['instansi'] ?? $row['perusahaan'] ?? null),
                    'purpose' => $purpose,
                    'host_name' => $hostName,
                    'phone' => $this->nullableString($row['phone'] ?? $row['no_telepon'] ?? $row['telepon'] ?? $row['hp'] ?? null),
                    'time_in' => $this->normalizeTime($row['time_in'] ?? $row['jam_masuk'] ?? null) ?? now()->format('H:i'),
                    'time_out' => $this->normalizeTime($row['time_out'] ?? $row['jam_keluar'] ?? null),
                    'visitor_signature_path' => 'visitors/signatures/imported.png',
                    'checkout_token' => Str::random(40),
                ]);

                $imported[] = $visitor->fresh();
            }

            return $imported;
        });
    }

    /**
     * Import data User dari baris CSV/XLSX/JSON.
     *
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<int, User>
     */
    public function importUsers(array $rows): array
    {
        return DB::transaction(function () use ($rows) {
            $imported = [];
            $validRoles = config('sipakai.roles', [User::ROLE_USER, User::ROLE_ADMIN, User::ROLE_SUPER_ADMIN]);

            foreach ($rows as $idx => $row) {
                $nip = trim((string) ($row['nip'] ?? $row['nipp'] ?? ''));
                $name = trim((string) ($row['name'] ?? $row['nama'] ?? ''));

                if ($nip === '' || $name === '') {
                    throw ValidationException::withMessages([
                        "rows.{$idx}" => ['Kolom nip dan name (nama) wajib diisi pada setiap baris import user.'],
                    ]);
                }

                $roleRaw = strtolower(trim((string) ($row['role'] ?? User::ROLE_USER)));
                $role = in_array($roleRaw, $validRoles, true) ? $roleRaw : User::ROLE_USER;
                $password = (string) ($row['password'] ?? 'Password123!');

                $user = User::updateOrCreate(
                    ['nip' => $nip],
                    [
                        'name' => $name,
                        'jabatan' => $this->nullableString($row['jabatan'] ?? $row['position'] ?? null),
                        'unit_kerja' => $this->nullableString($row['unit_kerja'] ?? $row['unit'] ?? $row['lokasi'] ?? null),
                        'role' => $role,
                        'password' => $password,
                        'is_active' => isset($row['is_active']) ? $this->toBoolean($row['is_active']) : true,
                    ]
                );

                ActivityLogger::record('user.import', $user, [], ['nip' => $nip, 'name' => $name, 'role' => $role]);
                $imported[] = $user->fresh();
            }

            return $imported;
        });
    }

    /**
     * Import data Master Jabatan dari baris CSV/XLSX/JSON.
     *
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<int, Jabatan>
     */
    public function importPositions(array $rows): array
    {
        return DB::transaction(function () use ($rows) {
            $imported = [];

            foreach ($rows as $idx => $row) {
                $kode = strtoupper(trim((string) ($row['kode'] ?? $row['code'] ?? '')));
                $nama = trim((string) ($row['nama'] ?? $row['name'] ?? ''));

                if ($kode === '' || $nama === '') {
                    throw ValidationException::withMessages([
                        "rows.{$idx}" => ['Kolom kode dan nama jabatan wajib diisi.'],
                    ]);
                }

                $jabatan = Jabatan::updateOrCreate(
                    ['kode' => $kode],
                    [
                        'nama' => $nama,
                        'is_approver' => isset($row['is_approver']) ? $this->toBoolean($row['is_approver']) : false,
                        'urutan' => (int) ($row['urutan'] ?? $row['sort_order'] ?? 0),
                        'is_active' => isset($row['is_active']) ? $this->toBoolean($row['is_active']) : true,
                    ]
                );

                ActivityLogger::record('position.import', $jabatan, [], $jabatan->toArray());
                $imported[] = $jabatan->fresh();
            }

            return $imported;
        });
    }

    /**
     * Deteksi apakah baris adalah baris footer laporan (misal timestamp "Oct 1, 2026 10:21 AM" di baris terakhir Excel)
     * di mana hanya 1 kolom yang terisi dan kolom utama nama/produk kosong.
     *
     * @param  array<string, mixed>  $row
     */
    private function isReportFooterOrBannerRow(array $row): bool
    {
        $nonEmpty = array_filter($row, fn ($v) => $v !== null && trim((string) $v) !== '');
        if (count($nonEmpty) <= 1) {
            $hasProductName = ! empty($row['product_name']) || ! empty($row['nama']) || ! empty($row['name']) || ! empty($row['nama_aset']) || ! empty($row['nama_barang']);

            return ! $hasProductName;
        }

        return false;
    }

    /**
     * Susun header default dari baris pertama file import untuk masing-masing tipe dokumen.
     *
     * @param  array<string, mixed>  $row
     * @return array<string, mixed>
     */
    private function extractHeaderFromFirstRow(string $type, User $user, array $row): array
    {
        return match ($type) {
            'dsp01' => array_filter([
                'tanggal_permohonan' => $this->normalizeDate($row['tanggal_permohonan'] ?? $row['tanggal'] ?? null) ?? today()->toDateString(),
                'nama_pemohon' => $this->nullableString($row['nama_pemohon'] ?? $user->name),
                'nip_pemohon' => $this->nullableString($row['nip_pemohon'] ?? $user->nip),
                'unit_kerja' => $this->nullableString($row['unit_kerja'] ?? $row['site'] ?? $user->unit_kerja ?? 'Unit Sistem Informasi'),
            ], fn ($v) => $v !== null),

            'dsp02' => array_filter([
                'nomor_referensi' => $this->nullableString($row['nomor_referensi'] ?? $row['no_referensi'] ?? null),
                'business_area' => $this->nullableString($row['business_area'] ?? $row['site'] ?? $row['unit_kerja'] ?? null) ?? 'B060',
                'tanggal_pelaksanaan' => $this->normalizeDate($row['tanggal_pelaksanaan'] ?? $row['tanggal'] ?? null) ?? today()->toDateString(),
                'waktu_pelaksanaan' => $this->normalizeTime($row['waktu_pelaksanaan'] ?? $row['waktu'] ?? $row['jam'] ?? null) ?? now()->format('H:i'),
                'lokasi' => $this->nullableString($row['lokasi'] ?? $row['site'] ?? $row['unit_kerja'] ?? $user->unit_kerja ?? 'Unit Sistem Informasi'),
                'konfirmasi_backup' => isset($row['konfirmasi_backup']) ? $this->toBoolean($row['konfirmasi_backup']) : true,
            ], fn ($v) => $v !== null),

            'dsp03' => array_filter([
                'nomor_referensi' => $this->nullableString($row['nomor_referensi'] ?? $row['no_referensi'] ?? null),
                'tanggal' => $this->normalizeDate($row['tanggal'] ?? $row['tanggal_pelaksanaan'] ?? null) ?? today()->toDateString(),
                'nama_pelaksana' => $this->nullableString($row['nama_pelaksana'] ?? $user->name ?? 'Pelaksana TI'),
                'nipp_pelaksana' => $this->nullableString($row['nipp_pelaksana'] ?? $user->nip ?? '-'),
                'jabatan_pelaksana' => $this->nullableString($row['jabatan_pelaksana'] ?? $user->jabatan ?? 'Staff TI'),
                'lokasi' => $this->nullableString($row['lokasi'] ?? $row['site'] ?? $row['lokasi_aset'] ?? $user->unit_kerja ?? 'Unit Sistem Informasi'),
                'status_kondisi' => $this->normalizeStatusKondisi((string) ($row['status_kondisi'] ?? 'Dimusnahkan')),
                'saksi_1' => $this->nullableString($row['saksi_1'] ?? $row['saksi1'] ?? null),
                'saksi_2' => $this->nullableString($row['saksi_2'] ?? $row['saksi2'] ?? null),
                'saksi' => $row['saksi'] ?? null,
            ], fn ($v) => $v !== null),

            'ho01' => [
                'tanggal_serah_terima' => $this->normalizeDate($row['tanggal_serah_terima'] ?? $row['tanggal'] ?? null) ?? today()->toDateString(),
                'tempat_serah_terima' => (string) ($row['tempat_serah_terima'] ?? $row['site'] ?? $row['lokasi'] ?? $user->unit_kerja ?? 'Kantor Pusat'),
                'nama_unit' => (string) ($row['nama_unit'] ?? $row['site'] ?? $row['unit_kerja'] ?? $user->unit_kerja ?? 'Unit Sistem Informasi'),
                'wilayah' => (string) ($row['wilayah'] ?? $row['unit_kerja'] ?? $user->unit_kerja ?? 'Kantor Pusat'),
                'penyerah' => [
                    'nama' => (string) ($row['penyerah_nama'] ?? $user->name ?? 'Penyerah'),
                    'nipp' => (string) ($row['penyerah_nipp'] ?? $user->nip ?? '-'),
                    'jabatan' => (string) ($row['penyerah_jabatan'] ?? $user->jabatan ?? 'Staff TI'),
                    'tempat_kedudukan' => (string) ($row['penyerah_tempat_kedudukan'] ?? $user->unit_kerja ?? 'Kantor Pusat'),
                    'personal_area' => (string) ($row['penyerah_personal_area'] ?? $user->unit_kerja ?? 'PA01'),
                ],
                'penerima' => array_filter([
                    'nama' => (string) ($row['penerima_nama'] ?? 'Penerima Barang'),
                    'nipp' => (string) ($row['penerima_nipp'] ?? '-'),
                    'jabatan' => (string) ($row['penerima_jabatan'] ?? 'Staff'),
                    'tempat_kedudukan' => (string) ($row['penerima_tempat_kedudukan'] ?? $row['tempat_serah_terima'] ?? $user->unit_kerja ?? 'Kantor Pusat'),
                    'personal_area' => (string) ($row['penerima_personal_area'] ?? $row['wilayah'] ?? $user->unit_kerja ?? 'PA02'),
                    'owner_responsible' => $this->nullableString($row['penerima_owner_responsible'] ?? $row['owner_responsible'] ?? null),
                    'custodian' => $this->nullableString($row['penerima_custodian'] ?? $row['custodian'] ?? null),
                ], fn ($v) => $v !== null),
            ],

            'ho02' => [
                'penyerah' => [
                    'nama' => (string) ($row['penyerah_nama'] ?? $user->name ?? 'Penyerah'),
                    'nipp' => (string) ($row['penyerah_nipp'] ?? $user->nip ?? '-'),
                    'jabatan' => (string) ($row['penyerah_jabatan'] ?? $user->jabatan ?? 'Staff TI'),
                    'tempat_kedudukan' => (string) ($row['penyerah_tempat_kedudukan'] ?? $user->unit_kerja ?? 'Kantor Pusat'),
                    'personal_area' => (string) ($row['penyerah_personal_area'] ?? $user->unit_kerja ?? 'PA01'),
                ],
                'penerima' => [
                    'nama' => (string) ($row['penerima_nama'] ?? 'Pengguna Aplikasi'),
                    'nipp_identitas' => (string) ($row['penerima_nipp_identitas'] ?? $row['penerima_nipp'] ?? '-'),
                    'jabatan_instansi' => (string) ($row['penerima_jabatan_instansi'] ?? $row['penerima_jabatan'] ?? 'Unit TI'),
                    'tempat_kedudukan' => (string) ($row['penerima_tempat_kedudukan'] ?? $user->unit_kerja ?? 'Kantor Pusat'),
                    'personal_area' => (string) ($row['penerima_personal_area'] ?? $user->unit_kerja ?? 'PA02'),
                ],
                'keperluan' => (string) ($row['keperluan'] ?? 'Akses aplikasi operasional'),
                'masa_aktif_mulai' => $this->normalizeDate($row['masa_aktif_mulai'] ?? null) ?? today()->toDateString(),
                'masa_aktif_sampai' => $this->normalizeDate($row['masa_aktif_sampai'] ?? $row['masa_aktif_selesai'] ?? null) ?? today()->addMonths(6)->toDateString(),
            ],

            default => [],
        };
    }

    /**
     * Parse file CSV dengan deteksi otomatis delimiter (koma, titik koma, atau tab)
     * serta melewati baris judul/banner laporan di bagian atas jika hanya berisi 1 kolom.
     *
     * @return array<int, array<string, mixed>>
     */
    private function parseCsv(string $path): array
    {
        $content = (string) file_get_contents($path);
        $content = preg_replace('/^\xEF\xBB\xBF/', '', $content) ?? $content;

        if (trim($content) === '') {
            return [];
        }

        $lines = preg_split('/\r\n|\r|\n/', $content) ?: [];
        $sampleLine = '';
        foreach ($lines as $l) {
            if (substr_count($l, ',') + substr_count($l, ';') + substr_count($l, "\t") >= 2) {
                $sampleLine = $l;
                break;
            }
        }
        $delimiter = $this->detectDelimiter($sampleLine !== '' ? $sampleLine : ($lines[0] ?? ''));

        $stream = fopen('php://temp', 'r+');
        fwrite($stream, $content);
        rewind($stream);

        $headers = null;
        $rows = [];

        while (($line = fgetcsv($stream, 0, $delimiter)) !== false) {
            if ($line === [null] || $this->isRowEmpty($line)) {
                continue;
            }

            $nonEmptyCells = array_filter($line, fn ($v) => $v !== null && trim((string) $v) !== '');
            if ($headers === null) {
                // Lewati baris judul laporan di atas header (misal baris 1 hanya berisi "Asset Daop 6")
                if (count($nonEmptyCells) <= 1 && count($line) > 1) {
                    continue;
                }
                $headers = array_map(fn ($h) => $this->normalizeKey((string) $h), $line);

                continue;
            }

            $assoc = [];
            foreach ($headers as $idx => $headerKey) {
                if ($headerKey === '') {
                    continue;
                }
                $assoc[$headerKey] = isset($line[$idx]) ? trim((string) $line[$idx]) : null;
            }

            if (! $this->isRowEmpty($assoc) && ! $this->isReportFooterOrBannerRow($assoc)) {
                $rows[] = $assoc;
            }
        }

        fclose($stream);

        return $rows;
    }

    /**
     * Parse file XLSX secara native (mendukung ZipArchive maupun pure-PHP ZIP reader jika ext-zip tidak aktif).
     * Otomatis melewati baris judul laporan di atas baris header (seperti "Asset Daop 6" pada baris 1)
     * dan baris footer timestamp di akhir laporan.
     *
     * @return array<int, array<string, mixed>>
     */
    private function parseXlsx(string $path): array
    {
        $entries = $this->extractZipFiles($path);
        if (empty($entries)) {
            throw ValidationException::withMessages([
                'file' => ['File XLSX tidak dapat dibuka atau rusak.'],
            ]);
        }

        $sharedStrings = [];
        $sharedXml = $entries['xl/sharedStrings.xml'] ?? false;
        if ($sharedXml !== false) {
            $sst = @simplexml_load_string($sharedXml);
            if ($sst instanceof SimpleXMLElement) {
                foreach ($sst->si as $si) {
                    if (isset($si->t)) {
                        $sharedStrings[] = (string) $si->t;
                    } else {
                        $text = '';
                        foreach ($si->r as $run) {
                            $text .= (string) $run->t;
                        }
                        $sharedStrings[] = $text;
                    }
                }
            }
        }

        $sheetXml = $entries['xl/worksheets/sheet1.xml'] ?? false;
        if ($sheetXml === false) {
            return [];
        }

        $sheet = @simplexml_load_string($sheetXml);
        if (! $sheet instanceof SimpleXMLElement || ! isset($sheet->sheetData->row)) {
            return [];
        }

        $headers = null;
        $rows = [];

        foreach ($sheet->sheetData->row as $xmlRow) {
            $rowCells = [];
            $colIndex = 0;

            foreach ($xmlRow->c as $cell) {
                $ref = (string) ($cell['r'] ?? '');
                if ($ref !== '' && preg_match('/^([A-Z]+)/i', $ref, $m)) {
                    $colIndex = $this->columnLettersToIndex($m[1]);
                }

                $type = (string) ($cell['t'] ?? '');
                if ($type === 's') {
                    $ssIdx = (int) ($cell->v ?? 0);
                    $val = $sharedStrings[$ssIdx] ?? '';
                } elseif ($type === 'inlineStr') {
                    $val = (string) ($cell->is->t ?? '');
                } else {
                    $val = (string) ($cell->v ?? '');
                }

                $rowCells[$colIndex] = trim($val);
                $colIndex++;
            }

            if ($this->isRowEmpty($rowCells)) {
                continue;
            }

            $nonEmptyCount = count(array_filter($rowCells, fn ($v) => $v !== ''));

            if ($headers === null) {
                // Lewati baris judul laporan di atas header (misal Row 1: "Asset Daop 6" dengan hanya 1 sel terisi)
                if ($nonEmptyCount <= 1) {
                    continue;
                }

                $maxCol = max(array_keys($rowCells));
                $headers = [];
                for ($i = 0; $i <= $maxCol; $i++) {
                    $headers[$i] = $this->normalizeKey($rowCells[$i] ?? '');
                }

                continue;
            }

            $assoc = [];
            foreach ($headers as $idx => $headerKey) {
                if ($headerKey === '') {
                    continue;
                }
                $assoc[$headerKey] = $rowCells[$idx] ?? null;
            }

            if (! $this->isRowEmpty($assoc) && ! $this->isReportFooterOrBannerRow($assoc)) {
                $rows[] = $assoc;
            }
        }

        return $rows;
    }

    /**
     * Ekstrak file XML dari dalam arsip XLSX (.zip).
     * Menggunakan ZipArchive jika tersedia, atau pure-PHP binary ZIP reader jika ext-zip tidak diaktifkan di php.ini.
     *
     * @return array<string, string>
     */
    private function extractZipFiles(string $filePath): array
    {
        if (class_exists(ZipArchive::class)) {
            $zip = new ZipArchive;
            if ($zip->open($filePath) === true) {
                $entries = [];
                foreach (['xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml', 'xl/workbook.xml'] as $target) {
                    $content = $zip->getFromName($target);
                    if ($content !== false) {
                        $entries[$target] = $content;
                    }
                }
                $zip->close();

                return $entries;
            }
        }

        $data = @file_get_contents($filePath);
        if ($data === false || ! str_starts_with($data, "PK\x03\x04")) {
            return [];
        }

        $entries = [];
        $eocdPos = strrpos($data, "PK\x05\x06");
        if ($eocdPos === false) {
            return [];
        }

        $eocd = unpack('vdisk/vcdDisk/vdiskEntries/vtotalEntries/VcdSize/VcdOffset', substr($data, $eocdPos + 4, 16));
        if (! is_array($eocd)) {
            return [];
        }

        $pos = (int) $eocd['cdOffset'];
        $total = (int) $eocd['totalEntries'];

        for ($i = 0; $i < $total; $i++) {
            if (substr($data, $pos, 4) !== "PK\x01\x02") {
                break;
            }
            $hdr = unpack('vverMade/vverNeed/vflag/vmethod/vtime/vdate/Vcrc/VcompSize/VuncompSize/vnameLen/vextraLen/vcommentLen/vdiskStart/vintAttr/VextAttr/VlocalOffset', substr($data, $pos + 4, 42));
            if (! is_array($hdr)) {
                break;
            }

            $name = substr($data, $pos + 46, $hdr['nameLen']);
            $pos += 46 + $hdr['nameLen'] + $hdr['extraLen'] + $hdr['commentLen'];

            if (! in_array($name, ['xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml', 'xl/workbook.xml'], true)) {
                continue;
            }

            $localPos = (int) $hdr['localOffset'];
            if (substr($data, $localPos, 4) !== "PK\x03\x04") {
                continue;
            }
            $localHdr = unpack('vverNeed/vflag/vmethod/vtime/vdate/Vcrc/VcompSize/VuncompSize/vnameLen/vextraLen', substr($data, $localPos + 4, 26));
            if (! is_array($localHdr)) {
                continue;
            }

            $dataOffset = $localPos + 30 + $localHdr['nameLen'] + $localHdr['extraLen'];
            $compData = substr($data, $dataOffset, $hdr['compSize']);

            if ((int) $hdr['method'] === 0) {
                $entries[$name] = $compData;
            } elseif ((int) $hdr['method'] === 8) {
                $inflated = @gzinflate($compData);
                if ($inflated !== false) {
                    $entries[$name] = $inflated;
                }
            }
        }

        return $entries;
    }

    /**
     * Parse file JSON (mendukung array langsung, key 'rows', atau key 'items').
     *
     * @return array<int, array<string, mixed>>
     */
    private function parseJson(string $path): array
    {
        $decoded = json_decode((string) file_get_contents($path), true);
        if (! is_array($decoded)) {
            return [];
        }

        $list = $decoded['rows'] ?? $decoded['items'] ?? $decoded['data'] ?? $decoded;
        if (! is_array($list)) {
            return [];
        }

        $rows = [];
        foreach ($list as $row) {
            if (is_array($row) && ! $this->isRowEmpty($row)) {
                $rows[] = $this->normalizeRowKeys($row);
            }
        }

        return $rows;
    }

    /**
     * Deteksi format file berdasarkan isi (ZIP/XLSX, JSON, atau CSV).
     *
     * @return array<int, array<string, mixed>>
     */
    private function detectAndParse(string $path): array
    {
        $head = (string) file_get_contents($path, false, null, 0, 4);
        if (str_starts_with($head, "PK\x03\x04")) {
            return $this->parseXlsx($path);
        }

        $trimmed = ltrim((string) file_get_contents($path));
        if (str_starts_with($trimmed, '[') || str_starts_with($trimmed, '{')) {
            return $this->parseJson($path);
        }

        return $this->parseCsv($path);
    }

    private function detectDelimiter(string $firstLine): string
    {
        $counts = [
            ',' => substr_count($firstLine, ','),
            ';' => substr_count($firstLine, ';'),
            "\t" => substr_count($firstLine, "\t"),
        ];
        arsort($counts);
        $best = (string) array_key_first($counts);

        return $counts[$best] > 0 ? $best : ',';
    }

    private function columnLettersToIndex(string $letters): int
    {
        $letters = strtoupper($letters);
        $index = 0;
        $len = strlen($letters);
        for ($i = 0; $i < $len; $i++) {
            $index = $index * 26 + (ord($letters[$i]) - ord('A') + 1);
        }

        return $index - 1;
    }

    /**
     * Normalisasi nama kolom (header) menjadi snake_case standar.
     * Mendukung penuh kolom template Excel Daop:
     * "CI ID+", "Product Name+", "Manufacturer", "Serial Number", "Status*", "Tier 1", "Tier 2", "Tier 3", "Company+", "Site+"
     */
    private function normalizeKey(string $key): string
    {
        $clean = preg_replace('/^\xEF\xBB\xBF/', '', trim($key)) ?? trim($key);
        $snake = strtolower((string) preg_replace('/[^a-zA-Z0-9]+/', '_', $clean));
        $snake = trim($snake, '_');

        return match ($snake) {
            'ci_id', 'ci_id_plus' => 'ci_id',
            'product_name', 'product_name_plus', 'nama_produk' => 'product_name',
            'manufacturer', 'pabrikan', 'produsen' => 'manufacturer',
            'serial_number', 'serial_no', 'no_seri', 'sn' => 'serial_number',
            'status', 'status_star' => 'status',
            'tier_1', 'tier1', 'kategori_tier_1' => 'tier_1',
            'tier_2', 'tier2', 'kategori_tier_2' => 'tier_2',
            'tier_3', 'tier3', 'kategori_tier_3' => 'tier_3',
            'company', 'company_plus', 'perusahaan' => 'company',
            'site', 'site_plus', 'stasiun', 'unit_site' => 'site',
            'no_inventaris_aset', 'nomor_inventaris', 'no_inv' => 'no_inventaris',
            'id_aset_ti', 'kode_aset_ti' => 'id_aset',
            'jenis', 'kategori_aset' => 'jenis_aset',
            'alasan' => 'alasan_pemusnahan',
            'metode' => 'metode_pemusnahan',
            'qty', 'kuantitas' => 'jumlah',
            default => $snake,
        };
    }

    /**
     * @param  array<string, mixed>  $row
     * @return array<string, mixed>
     */
    private function normalizeRowKeys(array $row): array
    {
        $normalized = [];
        foreach ($row as $k => $v) {
            $normalized[$this->normalizeKey((string) $k)] = is_string($v) ? trim($v) : $v;
        }

        return $normalized;
    }

    /**
     * @param  array<mixed>  $row
     */
    private function isRowEmpty(array $row): bool
    {
        foreach ($row as $val) {
            if ($val !== null && trim((string) $val) !== '') {
                return false;
            }
        }

        return true;
    }

    private function normalizeJenisAset(string $raw): string
    {
        $valid = explode(',', DocumentSchema::JENIS_ASET);
        foreach ($valid as $option) {
            if (strcasecmp(trim($raw), trim($option)) === 0) {
                return trim($option);
            }
        }

        return Aset::mapToJenisAset($raw);
    }

    private function normalizeStatusKondisi(string $raw): string
    {
        $trimmed = trim($raw);
        foreach (['Dimusnahkan', 'Tidak Layak-Rusak', 'Tidak Layak/Rusak'] as $valid) {
            if (strcasecmp($trimmed, $valid) === 0) {
                return $valid;
            }
        }

        return 'Dimusnahkan';
    }

    private function normalizeDate(mixed $val): ?string
    {
        if ($val === null || trim((string) $val) === '') {
            return null;
        }

        $str = trim((string) $val);
        $ts = strtotime($str);

        return $ts !== false ? date('Y-m-d', $ts) : $str;
    }

    private function normalizeTime(mixed $val): ?string
    {
        if ($val === null || trim((string) $val) === '') {
            return null;
        }

        $str = trim((string) $val);
        if (preg_match('/^(\d{1,2})[:.](\d{2})/', $str, $m)) {
            return sprintf('%02d:%02d', (int) $m[1], (int) $m[2]);
        }

        return null;
    }

    private function nullableString(mixed $val): ?string
    {
        if ($val === null) {
            return null;
        }
        $trimmed = trim((string) $val);

        return $trimmed === '' ? null : $trimmed;
    }

    private function toBoolean(mixed $val): bool
    {
        if (is_bool($val)) {
            return $val;
        }
        $str = strtolower(trim((string) $val));

        return in_array($str, ['1', 'true', 'yes', 'ya', 'aktif', 'active'], true);
    }
}
