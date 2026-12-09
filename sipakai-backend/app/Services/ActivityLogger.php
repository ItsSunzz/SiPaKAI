<?php

namespace App\Services;

use App\Models\LogAktivitas;
use Illuminate\Database\Eloquent\Model;

/**
 * Audit log append-only. Nilai sensitif (password, PIN, token, secret) otomatis disamarkan.
 * Gagal mencatat tidak menggagalkan request, tetapi dilaporkan ke log aplikasi.
 */
class ActivityLogger
{
    private const REDACT = [
        'password', 'password_confirmation', 'current_password', 'pin', 'signature_pin',
        'app_secret', 'secret', 'token', 'checkout_token', 'checkout_token_hash',
        'password_aplikasi',
    ];

    public static function record(string $action, ?Model $subject = null, array $old = [], array $new = [], ?int $userId = null): void
    {
        try {
            $request = request();

            LogAktivitas::create([
                'user_id' => $userId ?? $request?->user()?->id,
                'aksi' => $action,
                'subjek_tipe' => $subject ? strtolower(class_basename($subject)) : null,
                'subjek_id' => $subject?->getKey(),
                'data_lama' => $old ? self::redact($old) : null,
                'data_baru' => $new ? self::redact($new) : null,
                'ip_address' => $request?->ip(),
                'user_agent' => $request ? substr((string) $request->userAgent(), 0, 255) : null,
            ]);
        } catch (\Throwable $e) {
            report($e);
        }
    }

    /** Hanya field yang berubah (untuk update). */
    public static function diff(array $old, array $new): array
    {
        $changedOld = [];
        $changedNew = [];

        foreach ($new as $key => $value) {
            if (! array_key_exists($key, $old) || $old[$key] !== $value) {
                $changedOld[$key] = $old[$key] ?? null;
                $changedNew[$key] = $value;
            }
        }

        return [$changedOld, $changedNew];
    }

    private static function redact(array $values): array
    {
        foreach ($values as $key => $value) {
            if (is_string($key) && in_array($key, self::REDACT, true)) {
                $values[$key] = '[disamarkan]';
            } elseif (is_array($value)) {
                $values[$key] = self::redact($value);
            }
        }

        return $values;
    }
}
