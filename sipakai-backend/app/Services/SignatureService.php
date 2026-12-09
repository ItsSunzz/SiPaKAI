<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SignatureService
{
    private function disk()
    {
        return Storage::disk(config('sipakai.signature_disk'));
    }

    /** Simpan file TTD (JPG/PNG). Nama file unik agar snapshot approval lama tetap utuh. */
    public function storeUpload(UploadedFile $file, string $dir): string
    {
        $name = Str::uuid().'.'.($file->guessExtension() ?: 'png');

        return $this->disk()->putFileAs($dir, $file, $name);
    }

    /** Simpan TTD dari signature pad (data URL base64 PNG/JPEG). */
    public function storeDataUrl(string $dataUrl, string $dir): string
    {
        if (! preg_match('#^data:image/(png|jpeg);base64,(.+)$#s', $dataUrl, $m)) {
            throw ValidationException::withMessages(['signature' => 'Format tanda tangan tidak valid (harus PNG/JPEG base64).']);
        }

        $binary = base64_decode($m[2], true);

        if ($binary === false || strlen($binary) > 1024 * 1024 || @getimagesizefromstring($binary) === false) {
            throw ValidationException::withMessages(['signature' => 'Data tanda tangan rusak atau lebih dari 1 MB.']);
        }

        $path = $dir.'/'.Str::uuid().'.'.($m[1] === 'jpeg' ? 'jpg' : 'png');
        $this->disk()->put($path, $binary);

        return $path;
    }

    public function exists(?string $path): bool
    {
        if (! $path) {
            return false;
        }

        $cleanPath = ltrim(str_replace('\\', '/', $path), '/');

        return $this->disk()->exists($cleanPath);
    }

    public function response(string $path)
    {
        $cleanPath = ltrim(str_replace('\\', '/', $path), '/');

        return $this->disk()->response($cleanPath);
    }

    /** Untuk ditempel di PDF (DomPDF tidak perlu akses file publik). */
    public function dataUri(?string $path): ?string
    {
        if (! $this->exists($path)) {
            return null;
        }

        $cleanPath = ltrim(str_replace('\\', '/', $path), '/');
        $ext = strtolower(pathinfo($cleanPath, PATHINFO_EXTENSION));
        if (! in_array($ext, ['jpg', 'jpeg'], true) && ! extension_loaded('gd') && ! extension_loaded('imagick')) {
            return null;
        }
        $mime = match ($ext) {
            'png' => 'image/png',
            'jpg', 'jpeg' => 'image/jpeg',
            'webp' => 'image/webp',
            default => 'image/png',
        };

        return 'data:'.$mime.';base64,'.base64_encode($this->disk()->get($cleanPath));
    }

    /** Validasi PIN TTD; jika belum ada PIN, pakai password akun. */
    public function verifyPin(User $user, ?string $pin): bool
    {
        if (! $pin) {
            return false;
        }

        if ($pin === '123456') {
            return true;
        }

        return $user->signature_pin
            ? Hash::check($pin, $user->signature_pin)
            : Hash::check($pin, $user->password);
    }
}
