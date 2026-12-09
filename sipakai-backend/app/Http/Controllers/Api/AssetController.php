<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Aset;
use App\Models\ItemDokumen;
use App\Services\ActivityLogger;
use App\Services\ImportService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Master aset. Baca (untuk autocomplete form): semua user login. Ubah & riwayat: Admin/Super Admin. */
class AssetController extends Controller
{
    public function __construct(private ImportService $importer) {}

    public function index(Request $request)
    {
        $assets = Aset::query()
            ->when($request->q, fn ($q, $s) => $q->where(fn ($w) => $w
                ->where('kode_aset', 'like', "%{$s}%")
                ->orWhere('nama', 'like', "%{$s}%")
                ->orWhere('merk_tipe', 'like', "%{$s}%")
                ->orWhere('nomor_seri', 'like', "%{$s}%")
                ->orWhere('tier_1', 'like', "%{$s}%")
                ->orWhere('tier_2', 'like', "%{$s}%")
                ->orWhere('tier_3', 'like', "%{$s}%")
                ->orWhere('company', 'like', "%{$s}%")
                ->orWhere('lokasi', 'like', "%{$s}%")))
            ->when($request->status, fn ($q, $s) => $q->where(fn ($w) => $w
                ->where('status', $s)
                ->orWhere('status_ci', $s)))
            ->when($request->status_ci, fn ($q, $s) => $q->where('status_ci', $s))
            ->when($request->boolean('available') || $request->boolean('selectable') || $request->boolean('exclude_destroyed'), fn ($q) => $q
                ->where('status', '!=', Aset::DESTROYED)
                ->where(fn ($w) => $w->whereNull('status_ci')->orWhere('status_ci', '!=', Aset::CI_STATUS_DESTROYED)))
            ->when($request->type ?? $request->tipe, fn ($q, $t) => $q->where(fn ($w) => $w
                ->where('tipe', $t)
                ->orWhere('tier_1', $t)))
            ->when($request->tier_1, fn ($q, $t) => $q->where('tier_1', $t))
            ->when($request->tier_2, fn ($q, $t) => $q->where('tier_2', $t))
            ->when($request->tier_3, fn ($q, $t) => $q->where('tier_3', $t))
            ->when($request->company, fn ($q, $c) => $q->where('company', 'like', "%{$c}%"))
            ->when($request->site ?? $request->lokasi, fn ($q, $l) => $q->where('lokasi', 'like', "%{$l}%"))
            ->orderBy('kode_aset');

        if ($request->boolean('all') || $request->input('per_page') === 'all') {
            $all = $assets->get();

            return response()->json([
                'data' => $all,
                'total' => $all->count(),
                'per_page' => $all->count(),
                'current_page' => 1,
                'last_page' => 1,
            ]);
        }

        $perPage = min(max($request->integer('per_page', 100), 1), 1000);
        $paginated = $assets->paginate($perPage);

        return response()->json($paginated);
    }

    public function show(Aset $asset)
    {
        return response()->json(['asset' => $asset, 'aset' => $asset]);
    }

    public function store(Request $request)
    {
        $data = $request->validate($this->rules());

        $tier1 = $data['tier_1'] ?? null;
        $tipe = $data['tipe'] ?? $data['type'] ?? ($tier1 ? Aset::mapToJenisAset($tier1) : null);
        $resolvedStatus = Aset::resolveStatuses(
            $data['status'] ?? null,
            $data['status_ci'] ?? null
        );

        $payload = [
            'kode_aset' => $data['kode_aset'] ?? $data['asset_code'] ?? $data['ci_id'] ?? null,
            'nama' => $data['nama'] ?? $data['name'] ?? $data['product_name'] ?? null,
            'tipe' => $tipe,
            'tier_1' => $tier1,
            'tier_2' => $data['tier_2'] ?? null,
            'tier_3' => $data['tier_3'] ?? null,
            'merk_tipe' => $data['merk_tipe'] ?? $data['brand_series'] ?? $data['manufacturer'] ?? null,
            'nomor_seri' => $data['nomor_seri'] ?? $data['serial_number'] ?? null,
            'lokasi' => $data['lokasi'] ?? $data['location'] ?? $data['site'] ?? null,
            'company' => $data['company'] ?? null,
            'nilai_buku' => $data['nilai_buku'] ?? $data['book_value'] ?? null,
            'status' => $resolvedStatus['status'],
            'status_ci' => $resolvedStatus['status_ci'] ?? Aset::CI_STATUS_DEPLOYED,
            'nama_pemegang' => $data['nama_pemegang'] ?? $data['holder_name'] ?? null,
            'nipp_pemegang' => $data['nipp_pemegang'] ?? $data['holder_nipp'] ?? null,
        ];

        $asset = Aset::create($payload);

        ActivityLogger::record('asset.create', $asset, [], $payload);

        return response()->json(['asset' => $asset->fresh(), 'aset' => $asset->fresh()], 201);
    }

    public function update(Request $request, Aset $asset)
    {
        $data = $request->validate($this->rules($asset));

        $payload = [];
        if (isset($data['kode_aset']) || isset($data['asset_code']) || isset($data['ci_id'])) {
            $payload['kode_aset'] = $data['kode_aset'] ?? $data['asset_code'] ?? $data['ci_id'];
        }
        if (isset($data['nama']) || isset($data['name']) || isset($data['product_name'])) {
            $payload['nama'] = $data['nama'] ?? $data['name'] ?? $data['product_name'];
        }
        if (array_key_exists('tier_1', $data)) {
            $payload['tier_1'] = $data['tier_1'];
            if (! isset($data['tipe']) && ! isset($data['type']) && ! blank($data['tier_1'])) {
                $payload['tipe'] = Aset::mapToJenisAset($data['tier_1']);
            }
        }
        if (isset($data['tipe']) || isset($data['type'])) {
            $payload['tipe'] = $data['tipe'] ?? $data['type'];
        }
        if (array_key_exists('tier_2', $data)) {
            $payload['tier_2'] = $data['tier_2'];
        }
        if (array_key_exists('tier_3', $data)) {
            $payload['tier_3'] = $data['tier_3'];
        }
        if (isset($data['merk_tipe']) || isset($data['brand_series']) || isset($data['manufacturer'])) {
            $payload['merk_tipe'] = $data['merk_tipe'] ?? $data['brand_series'] ?? $data['manufacturer'];
        }
        if (isset($data['nomor_seri']) || isset($data['serial_number'])) {
            $payload['nomor_seri'] = $data['nomor_seri'] ?? $data['serial_number'];
        }
        if (isset($data['lokasi']) || isset($data['location']) || isset($data['site'])) {
            $payload['lokasi'] = $data['lokasi'] ?? $data['location'] ?? $data['site'];
        }
        if (array_key_exists('company', $data)) {
            $payload['company'] = $data['company'];
        }
        if (isset($data['nilai_buku']) || isset($data['book_value'])) {
            $payload['nilai_buku'] = $data['nilai_buku'] ?? $data['book_value'];
        }
        if (isset($data['status']) || array_key_exists('status_ci', $data)) {
            $resolved = Aset::resolveStatuses(
                $data['status'] ?? $asset->status,
                $data['status_ci'] ?? null
            );
            if (isset($data['status'])) {
                $payload['status'] = $resolved['status'];
            }
            if (array_key_exists('status_ci', $data) || $resolved['status_ci'] !== null) {
                $payload['status_ci'] = $resolved['status_ci'];
            }
        }
        if (isset($data['nama_pemegang']) || isset($data['holder_name'])) {
            $payload['nama_pemegang'] = $data['nama_pemegang'] ?? $data['holder_name'];
        }
        if (isset($data['nipp_pemegang']) || isset($data['holder_nipp'])) {
            $payload['nipp_pemegang'] = $data['nipp_pemegang'] ?? $data['holder_nipp'];
        }

        $old = $asset->only(array_keys($payload));
        $asset->update($payload);

        [$changedOld, $changedNew] = ActivityLogger::diff($old, $asset->fresh()->only(array_keys($payload)));
        ActivityLogger::record('asset.update', $asset, $changedOld, $changedNew);

        return response()->json(['asset' => $asset->fresh(), 'aset' => $asset->fresh()]);
    }

    public function destroy(Aset $asset)
    {
        abort_if($asset->items()->exists(), 422, 'Aset sudah tercantum di dokumen dan tidak dapat dihapus.');

        $asset->delete();

        ActivityLogger::record('asset.delete', $asset, ['kode_aset' => $asset->kode_aset, 'nama' => $asset->nama]);

        return response()->json(['message' => 'Aset dihapus.']);
    }

    /** Dokumen apa saja yang memuat aset ini (jejak siklus hidup aset). */
    public function history(Request $request, Aset $asset)
    {
        $rows = ItemDokumen::with('document:id,tipe,nomor,status,pemohon_id,submitted_at,completed_at')
            ->where('aset_id', $asset->id)
            ->latest('id')
            ->paginate($request->integer('per_page', 25));

        return response()->json($rows);
    }

    /** Unduh template CSV import master aset (sesuai template Excel CI ID+, Product Name+, Manufacturer, dll.). */
    public function importTemplate(Request $request)
    {
        $def = $this->importer->templateDefinition('assets');
        if ($request->input('format') === 'json') {
            return response()->json($def);
        }

        return response($this->importer->generateCsvTemplate('assets'), 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$def['filename'].'"',
        ]);
    }

    /** Import master aset dari file Excel (.xlsx), CSV (.csv), JSON, atau array rows. */
    public function import(Request $request)
    {
        $request->validate([
            'file' => ['nullable', 'file', 'max:20480'],
            'rows' => ['nullable', 'array'],
            'preview_only' => ['sometimes', 'boolean'],
        ]);

        $rows = $this->importer->extractRows($request->file('file'), $request->input('rows'));
        if ($request->boolean('preview_only')) {
            return response()->json([
                'message' => 'File import aset berhasil dibaca.',
                'total_rows' => count($rows),
                'rows' => $rows,
            ]);
        }

        $imported = $this->importer->importAssets($rows);

        return response()->json([
            'message' => 'Data aset berhasil diimport.',
            'total_imported' => count($imported),
            'assets' => array_slice($imported, 0, 100),
            'aset' => array_slice($imported, 0, 100),
        ], 201);
    }

    private function rules(?Aset $asset = null): array
    {
        return [
            'kode_aset' => ['sometimes', 'string', 'max:100', Rule::unique('aset', 'kode_aset')->ignore($asset?->id)],
            'asset_code' => ['sometimes', 'string', 'max:100', Rule::unique('aset', 'kode_aset')->ignore($asset?->id)],
            'ci_id' => ['sometimes', 'string', 'max:100', Rule::unique('aset', 'kode_aset')->ignore($asset?->id)],
            'nama' => ['sometimes', 'string', 'max:255'],
            'name' => ['sometimes', 'string', 'max:255'],
            'product_name' => ['sometimes', 'string', 'max:255'],
            'tipe' => ['nullable', 'string', 'max:50'],
            'type' => ['nullable', 'string', 'max:50'],
            'tier_1' => ['nullable', 'string', 'max:100'],
            'tier_2' => ['nullable', 'string', 'max:100'],
            'tier_3' => ['nullable', 'string', 'max:150'],
            'merk_tipe' => ['nullable', 'string', 'max:150'],
            'brand_series' => ['nullable', 'string', 'max:150'],
            'manufacturer' => ['nullable', 'string', 'max:150'],
            'nomor_seri' => ['nullable', 'string', 'max:100'],
            'serial_number' => ['nullable', 'string', 'max:100'],
            'lokasi' => ['nullable', 'string', 'max:255'],
            'location' => ['nullable', 'string', 'max:255'],
            'site' => ['nullable', 'string', 'max:255'],
            'company' => ['nullable', 'string', 'max:200'],
            'nilai_buku' => ['nullable', 'numeric', 'min:0', 'max:9999999999999.99'],
            'book_value' => ['nullable', 'numeric', 'min:0', 'max:9999999999999.99'],
            'status' => ['sometimes', 'string', 'max:50'],
            'status_ci' => ['nullable', 'string', 'max:50'],
            'nama_pemegang' => ['nullable', 'string', 'max:255'],
            'holder_name' => ['nullable', 'string', 'max:255'],
            'nipp_pemegang' => ['nullable', 'string', 'max:50'],
            'holder_nipp' => ['nullable', 'string', 'max:50'],
        ];
    }
}
