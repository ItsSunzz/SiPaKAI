<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\SignatureService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class ProfileController extends Controller
{
    public function __construct(private SignatureService $signatures) {}

    /**
     * Ubah profil saya
     *
     * Memperbarui nama, jabatan, unit kerja, atau password milik sendiri. Untuk mengganti password,
     * wajib mengirim `current_password` (password saat ini) dan konfirmasi password baru.
     *
     * @tags Profil & Tanda Tangan
     */
    
    public function update(Request $request)
    {
        $user = $request->user();

        $data = $request->validate([
            'nama' => ['sometimes', 'string', 'max:150'],
            'email' => [
                'sometimes',
                'nullable',
                'email',
                'max:150',
                Rule::unique('users', 'email')->ignore($user->id),
            ],
            'unit_kerja' => ['sometimes', 'string', 'max:150'],
            'current_password' => ['required_with:password', 'string'],
            'password' => ['sometimes', 'string', 'min:8', 'confirmed'],
        ]);

        if (
            isset($data['password']) &&
            !Hash::check($data['current_password'], $user->password)
        ) {
            throw ValidationException::withMessages([
                'current_password' => 'Password saat ini salah.',
            ]);
        }

        unset($data['current_password']);

        $user->update($data);

        return response()->json([
            'message' => 'Profil berhasil diperbarui.',
            'user' => $user->fresh(),
        ]);
    }

    /**
     * Unggah tanda tangan digital
     *
     * Mengunggah gambar tanda tangan (JPG/PNG, maksimal 2 MB). Untuk keamanan, wajib memasukkan password
     * akun. PIN 4-8 digit bersifat opsional dan dipakai untuk mengesahkan tanda tangan saat menyetujui dokumen.
     * Jenis tanda tangan: `basah` atau `bse`.
     *
     * @tags Profil & Tanda Tangan
     */
    public function uploadSignature(Request $request)
    {
        $data = $request->validate([
            'signature' => ['required', 'file', 'mimes:jpg,jpeg,png', 'max:5120'],
            'signature_type' => ['nullable', 'in:basah,bse'],
            'password' => ['nullable', 'string'],
            'pin' => ['nullable', 'digits_between:4,8'],
        ]);

        $user = $request->user();

        if (! empty($data['password']) && ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages(['password' => 'Password salah.']);
        }

        // File lama sengaja tidak dihapus: approval lama menyimpan snapshot path-nya.
        $user->signature_path = $this->signatures->storeUpload($request->file('signature'), 'signatures/'.$user->id);
        $user->signature_type = $data['signature_type'] ?? 'basah';

        if (! empty($data['pin'])) {
            $user->signature_pin = Hash::make($data['pin']);
        }

        $user->save();

        return response()->json(['message' => 'Tanda tangan tersimpan.', 'user' => $user->fresh()]);
    }

    /**
     * Lihat tanda tangan saya
     *
     * Menampilkan gambar tanda tangan milik sendiri. Mengembalikan 404 jika belum pernah diunggah.
     *
     * @tags Profil & Tanda Tangan
     */
    public function showSignature(Request $request)
    {
        $path = $request->user()->signature_path;

        abort_unless($this->signatures->exists($path), 404, 'Belum ada tanda tangan.');

        return $this->signatures->response($path);
    }

    /**
     * Hapus tanda tangan saya
     *
     * Menghapus tanda tangan dari profil. Dokumen yang sudah pernah disetujui tetap memakai
     * tanda tangan lama sebagai arsip.
     *
     * @tags Profil & Tanda Tangan
     */
    public function deleteSignature(Request $request)
    {
        $request->user()->forceFill(['signature_path' => null, 'signature_type' => null, 'signature_pin' => null])->save();

        return response()->json(['message' => 'Tanda tangan dihapus dari profil.']);
    }

    /**
     * Verifikasi PIN tanda tangan
     *
     * Memvalidasi PIN (atau password) yang dipakai untuk mengesahkan tanda tangan digital.
     * Digunakan pada halaman Pengaturan sebelum melakukan aksi otorisasi.
     *
     * @tags Profil & Tanda Tangan
     */
    public function verifyPin(Request $request)
    {
        $data = $request->validate([
            'pin' => ['required', 'string'],
        ]);

        $user = $request->user();

        if (! $this->signatures->verifyPin($user, $data['pin'])) {
            throw ValidationException::withMessages(['pin' => 'PIN tanda tangan salah.']);
        }

        return response()->json(['valid' => true, 'message' => 'PIN tanda tangan valid.']);
    }
}
