<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Jabatan;
use App\Services\ActivityLogger;
use App\Services\ImportService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Master jabatan. Baca: semua user login. Ubah: Super Admin. */
class PositionController extends Controller
{
    public function __construct(private ImportService $importer) {}

    public function index()
    {
        return response()->json(['data' => Jabatan::orderBy('urutan')->orderBy('nama')->get()]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'kode' => ['sometimes', 'string', 'max:30', 'alpha_dash', 'unique:jabatan,kode'],
            'code' => ['sometimes', 'string', 'max:30', 'alpha_dash', 'unique:jabatan,kode'],
            'nama' => ['sometimes', 'string', 'max:100'],
            'name' => ['sometimes', 'string', 'max:100'],
            'is_approver' => ['required', 'boolean'],
            'urutan' => ['sometimes', 'integer', 'min:0', 'max:65535'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:65535'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $kode = strtoupper($data['kode'] ?? $data['code'] ?? '');
        $nama = $data['nama'] ?? $data['name'] ?? '';
        $urutan = $data['urutan'] ?? $data['sort_order'] ?? 0;

        $jabatan = Jabatan::create([
            'kode' => $kode,
            'nama' => $nama,
            'is_approver' => (bool) $data['is_approver'],
            'urutan' => $urutan,
            'is_active' => $data['is_active'] ?? true,
        ]);

        ActivityLogger::record('position.create', $jabatan, [], $jabatan->toArray());

        return response()->json(['position' => $jabatan, 'jabatan' => $jabatan], 201);
    }

    public function show(Jabatan $position)
    {
        return response()->json(['position' => $position, 'jabatan' => $position]);
    }

    public function update(Request $request, Jabatan $position)
    {
        $data = $request->validate([
            'kode' => ['sometimes', 'string', 'max:30', 'alpha_dash', Rule::unique('jabatan', 'kode')->ignore($position->id)],
            'code' => ['sometimes', 'string', 'max:30', 'alpha_dash', Rule::unique('jabatan', 'kode')->ignore($position->id)],
            'nama' => ['sometimes', 'string', 'max:100'],
            'name' => ['sometimes', 'string', 'max:100'],
            'is_approver' => ['sometimes', 'boolean'],
            'urutan' => ['sometimes', 'integer', 'min:0', 'max:65535'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:65535'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $update = [];
        if (isset($data['kode']) || isset($data['code'])) {
            $update['kode'] = strtoupper($data['kode'] ?? $data['code']);
        }
        if (isset($data['nama']) || isset($data['name'])) {
            $update['nama'] = $data['nama'] ?? $data['name'];
        }
        if (isset($data['is_approver'])) {
            $update['is_approver'] = (bool) $data['is_approver'];
        }
        if (isset($data['urutan']) || isset($data['sort_order'])) {
            $update['urutan'] = $data['urutan'] ?? $data['sort_order'];
        }
        if (isset($data['is_active'])) {
            $update['is_active'] = (bool) $data['is_active'];
        }

        $old = $position->only(array_keys($update));
        $position->update($update);

        [$changedOld, $changedNew] = ActivityLogger::diff($old, $position->only(array_keys($update)));
        ActivityLogger::record('position.update', $position, $changedOld, $changedNew);

        return response()->json(['position' => $position->fresh(), 'jabatan' => $position->fresh()]);
    }

    public function destroy(Jabatan $position)
    {
        abort_if($position->users()->exists(), 422, 'Jabatan masih dipakai user. Nonaktifkan saja, atau pindahkan user terlebih dahulu.');

        $position->delete();

        ActivityLogger::record('position.delete', $position, ['kode' => $position->kode, 'nama' => $position->nama]);

        return response()->json(['message' => 'Jabatan dihapus.']);
    }

    /** Unduh template CSV import master jabatan. */
    public function importTemplate(Request $request)
    {
        $def = $this->importer->templateDefinition('positions');
        if ($request->input('format') === 'json') {
            return response()->json($def);
        }

        return response($this->importer->generateCsvTemplate('positions'), 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$def['filename'].'"',
        ]);
    }

    /** Import master jabatan dari file CSV, XLSX, JSON, atau array rows. */
    public function import(Request $request)
    {
        $request->validate([
            'file' => ['nullable', 'file', 'max:10240'],
            'rows' => ['nullable', 'array'],
            'preview_only' => ['sometimes', 'boolean'],
        ]);

        $rows = $this->importer->extractRows($request->file('file'), $request->input('rows'));
        if ($request->boolean('preview_only')) {
            return response()->json([
                'message' => 'File import jabatan berhasil dibaca.',
                'total_rows' => count($rows),
                'rows' => $rows,
            ]);
        }

        $imported = $this->importer->importPositions($rows);

        return response()->json([
            'message' => 'Data jabatan berhasil diimport.',
            'total_imported' => count($imported),
            'positions' => $imported,
            'jabatan' => $imported,
        ], 201);
    }
}
