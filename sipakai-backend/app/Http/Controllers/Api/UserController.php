<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\ImportService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Super Admin: kelola user, hak akses, master data pegawai. */
class UserController extends Controller
{
    public function __construct(private ImportService $importer) {}

    /**
     * Daftar user
     *
     * Menampilkan seluruh user dengan pagination. Bisa dicari lewat nama atau NIP (`q`) dan difilter
     * berdasarkan `role`. Hanya untuk Super Admin.
     *
     * @tags Manajemen User
     */
    public function index(Request $request)
    {
        $users = User::query()
            ->with('jabatanRelasi')
            ->when($request->filled('is_active'), fn ($q) => $q->where('is_active', $request->boolean('is_active')))
            ->when($request->q, fn ($q, $s) => $q->where(fn ($w) => $w->where('name', 'like', "%$s%")->orWhere('nip', 'like', "%$s%")))
            ->when($request->role, fn ($q, $r) => $q->where('role', $r))
            ->orderBy('name')
            ->paginate($request->integer('per_page', 25));

        return response()->json($users);
    }

    /**
     * Ringkasan user
     *
     * Jumlah user total, aktif, nonaktif, dan per role untuk kartu statistik dashboard Super Admin.
     *
     * @tags Manajemen User
     */
    public function stats()
    {
        $byRole = User::query()->selectRaw('role, count(*) as total')->groupBy('role')->pluck('total', 'role');

        return response()->json([
            'total' => User::count(),
            'active' => User::where('is_active', true)->count(),
            'inactive' => User::where('is_active', false)->count(),
            'by_role' => collect(config('sipakai.roles'))->mapWithKeys(fn ($r) => [$r => (int) ($byRole[$r] ?? 0)]),
        ]);
    }

    /**
     * Tambah user baru
     *
     * Membuat akun pegawai baru lengkap dengan role dan password awal. Hanya untuk Super Admin.
     *
     * @tags Manajemen User
     */
    public function store(Request $request)
    {
        $data = $request->validate([
            'nip' => ['required', 'string', 'max:50', 'unique:users,nip'],
            'name' => ['required', 'string', 'max:150'],
            'jabatan' => ['nullable', 'string', 'max:150'],
            'unit_kerja' => ['nullable', 'string', 'max:150'],
            'role' => ['required', Rule::in(config('sipakai.roles'))],
            'password' => ['required', 'string', 'min:8'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $user = User::create($data);
        ActivityLogger::record('user.create', $user, [], collect($data)->except('password')->all());

        return response()->json(['user' => $user], 201);
    }

    /**
     * Detail user
     *
     * Menampilkan data lengkap satu user. Hanya untuk Super Admin.
     *
     * @tags Manajemen User
     */
    public function show(User $user)
    {
        return response()->json(['user' => $user]);
    }

    /**
     * Ubah data user
     *
     * Memperbarui data, role, password, atau status aktif user. Super Admin tidak dapat mengubah role
     * atau menonaktifkan akunnya sendiri. Jika user dinonaktifkan, semua sesi login-nya otomatis berakhir.
     *
     * @tags Manajemen User
     */
    public function update(Request $request, User $user)
    {
        $data = $request->validate([
            'nip' => ['sometimes', 'string', 'max:50', Rule::unique('users', 'nip')->ignore($user->id)],
            'name' => ['sometimes', 'string', 'max:150'],
            'jabatan' => ['nullable', 'string', 'max:150'],
            'unit_kerja' => ['nullable', 'string', 'max:150'],
            'role' => ['sometimes', Rule::in(config('sipakai.roles'))],
            'password' => ['sometimes', 'string', 'min:8'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if ($user->id === $request->user()->id && (($data['role'] ?? $user->role) !== $user->role || ($data['is_active'] ?? true) === false)) {
            abort(422, 'Anda tidak dapat mengubah role atau menonaktifkan akun sendiri.');
        }

        $changes = collect($data)->except('password')->all();
        $before = collect($changes)->mapWithKeys(fn ($v, $k) => [$k => $user->{$k}])->all();
        $user->update($data);
        [$old, $new] = ActivityLogger::diff($before, $changes);
        if (isset($data['password'])) {
            $new['password'] = 'diubah';
        }
        if ($old || $new) {
            ActivityLogger::record('user.update', $user, $old, $new);
        }

        if (($data['is_active'] ?? true) === false) {
            $user->tokens()->delete();
        }

        return response()->json(['user' => $user->fresh()]);
    }

    /**
     * Nonaktifkan user
     *
     * User tidak dihapus, hanya dinonaktifkan agar riwayat dokumennya tetap utuh. Semua sesi login
     * user tersebut ikut berakhir. Akun sendiri tidak dapat dinonaktifkan.
     *
     * @tags Manajemen User
     */
    public function destroy(Request $request, User $user)
    {
        abort_if($user->id === $request->user()->id, 422, 'Tidak dapat menonaktifkan akun sendiri.');

        $user->update(['is_active' => false]);
        $user->tokens()->delete();
        ActivityLogger::record('user.deactivate', $user, ['is_active' => true], ['is_active' => false]);

        return response()->json(['message' => 'User dinonaktifkan.']);
    }

    /**
     * Daftar tujuan approval
     *
     * Daftar pegawai yang bisa dipilih sebagai penyetuju dokumen (pejabat berwenang seperti Asmen,
     * Manager, KDaop, dan VP). Kirim `all=1` untuk menampilkan semua user aktif, misalnya untuk memilih
     * penerima Berita Acara Serah Terima. Bisa dicari lewat nama atau NIP (`q`).
     *
     * @tags Dokumen
     */
    public function approvers(Request $request)
    {
        $users = User::where('is_active', true)
            ->when($request->boolean('exclude_self'), fn ($q) => $q->where('id', '!=', $request->user()->id))
            ->when(! $request->boolean('all'), function ($q) {
                $q->where(function ($w) {
                    $w->whereIn('role', [User::ROLE_ADMIN, User::ROLE_SUPER_ADMIN])
                        ->orWhereHas('jabatanRelasi', function ($j) {
                            $j->where('is_approver', true)
                                ->orWhere(function ($jw) {
                                    foreach (config('sipakai.approver_jabatan', []) as $kw) {
                                        $jw->orWhere('nama', 'like', "%{$kw}%")
                                            ->orWhere('kode', 'like', "%{$kw}%");
                                    }
                                });
                        });
                });
            })
            ->when($request->q, fn ($q, $s) => $q->where(fn ($w) => $w->where('nama', 'like', "%{$s}%")->orWhere('nip', 'like', "%{$s}%")))
            ->with('jabatanRelasi:id,kode,nama,is_approver')
            ->orderBy('nama')
            ->get(['id', 'nip', 'nama', 'jabatan_id', 'unit_kerja', 'role', 'signature_path']);

        return response()->json(['data' => $users]);
    }

    /** Unduh template CSV import user. */
    public function importTemplate(Request $request)
    {
        $def = $this->importer->templateDefinition('users');
        if ($request->input('format') === 'json') {
            return response()->json($def);
        }

        return response($this->importer->generateCsvTemplate('users'), 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$def['filename'].'"',
        ]);
    }

    /** Import user dari file CSV, XLSX, JSON, atau array rows. */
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
                'message' => 'File import user berhasil dibaca.',
                'total_rows' => count($rows),
                'rows' => $rows,
            ]);
        }

        $imported = $this->importer->importUsers($rows);

        return response()->json([
            'message' => 'Data user berhasil diimport.',
            'total_imported' => count($imported),
            'users' => $imported,
        ], 201);
    }
}
