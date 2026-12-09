<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\ActivityLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /**
     * Masuk ke aplikasi
     *
     * Login menggunakan NIP (atau username) dan password. Jika `role` diisi, sistem akan memastikan
     * role tersebut sesuai dengan akun. Jika berhasil, response berisi token Bearer yang harus dikirim
     * di header `Authorization` pada request berikutnya, data user, serta daftar menu yang boleh diakses.
     *
     * @tags Autentikasi
     *
     * @unauthenticated
     */
    public function login(Request $request)
    {
        $data = $request->validate([
            'login' => ['required_without_all:nip,username', 'nullable', 'string'],
            'nip' => ['required_without_all:login,username', 'nullable', 'string'],
            'username' => ['nullable', 'string'],
            'password' => ['required', 'string'],
            'role' => ['nullable', 'in:'.implode(',', config('sipakai.roles'))],
        ]);

        $identifier = trim((string) ($data['login'] ?? $data['nip'] ?? $data['username']));

        $user = User::where('nip', $identifier)
            ->orWhere('email', $identifier)
            ->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            ActivityLogger::record('auth.login_failed', null, [], ['login' => $identifier], $user?->id);
            $field = isset($data['login']) ? 'login' : 'nip';
            throw ValidationException::withMessages([
                $field => 'Email/NIPP atau password salah.',
            ]);
        }

        if (! $user->is_active) {
            abort(403, 'Akun dinonaktifkan.');
        }

        if (! empty($data['role']) && $data['role'] !== $user->role) {
            abort(403, 'Role yang dipilih tidak sesuai dengan akun Anda.');
        }

        ActivityLogger::record('auth.login', $user, [], [], $user->id);

        return response()->json([
            'token' => $user->createToken('sipakai')->plainTextToken,
            'user' => $user,
            'menu' => $this->menuFor($user),
        ]);
    }

    /**
     * Daftar akun baru
     *
     * Pendaftaran akun secara mandiri. Akun yang dibuat selalu berperan sebagai `user` biasa.
     * Fitur ini hanya aktif jika pengaturan pendaftaran mandiri dinyalakan; jika tidak, endpoint
     * ini mengembalikan 404.
     *
     * @tags Autentikasi
     *
     * @unauthenticated
     */
    public function register(Request $request)
    {
        abort_unless(config('sipakai.allow_self_register'), 404);

        $data = $request->validate([
            'nip' => ['required', 'string', 'max:50', 'unique:users,nip'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'name' => ['required', 'string', 'max:150'],
            'jabatan' => ['required', 'string', 'max:150'],
            'unit_kerja' => ['required', 'string', 'max:150'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $user = User::create($data + ['role' => User::ROLE_USER]);

        return response()->json(['user' => $user], 201);
    }

    /**
     * Lihat profil saya
     *
     * Menampilkan data user yang sedang login beserta daftar menu yang boleh diakses.
     *
     * @tags Autentikasi
     */
    public function me(Request $request)
    {
        return response()->json(['user' => $request->user(), 'menu' => $this->menuFor($request->user())]);
    }

    /**
     * Keluar dari aplikasi
     *
     * Menghapus token yang sedang dipakai sehingga tidak bisa digunakan lagi.
     *
     * @tags Autentikasi
     */
    public function logout(Request $request)
    {
        ActivityLogger::record('auth.logout', $request->user());
        $request->user()->currentAccessToken()->delete();

        return response()->json(['message' => 'Berhasil keluar.']);
    }

    /** Menu dashboard sesuai wewenang. */
    private function menuFor(User $user): array
    {
        $menu = ['dashboard', 'pemusnahan', 'serah-terima', 'inbox-approval', 'profil'];

        if ($user->isAdminLevel()) {
            $menu[] = 'buku-tamu';
            $menu[] = 'semua-dokumen';
        }
        if ($user->isSuperAdmin()) {
            $menu[] = 'manajemen-user';
        }

        return $menu;
    }
}
