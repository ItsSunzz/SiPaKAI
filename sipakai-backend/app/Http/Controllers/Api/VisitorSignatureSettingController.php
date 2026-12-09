<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\SignatureService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class VisitorSignatureSettingController extends Controller
{
    public function __construct(
        private SignatureService $signatures
    ) {}

    /**
     * Informasi TTD default bersama.
     */
    public function show()
    {
        $setting = DB::table('visitor_settings')->where('id', 1)->first();

        $exists = $setting
            && $this->signatures->exists(
                $setting->default_officer_signature_path
            );

        return response()->json([
            'has_signature' => (bool) $exists,
            'updated_at' => $setting?->updated_at,
        ]);
    }

    /**
     * Simpan TTD default melalui upload atau signature pad.
     */
    public function update(Request $request)
    {
        $data = $request->validate([
            'signature' => [
                'nullable',
                'file',
                'mimes:png,jpg,jpeg',
                'max:2048',
            ],
            'signature_data' => [
                'nullable',
                'string',
            ],
        ]);

        if (
            ! $request->hasFile('signature')
            && empty($data['signature_data'])
        ) {
            return response()->json([
                'message' => 'Silakan upload atau gambar tanda tangan terlebih dahulu.',
            ], 422);
        }

        if (
            $request->hasFile('signature')
            && ! empty($data['signature_data'])
        ) {
            return response()->json([
                'message' => 'Pilih salah satu metode tanda tangan.',
            ], 422);
        }

        if ($request->hasFile('signature')) {
            $path = $this->signatures->storeUpload(
                $request->file('signature'),
                'visitor-settings'
            );
        } else {
            $path = $this->signatures->storeDataUrl(
                $data['signature_data'],
                'visitor-settings'
            );
        }

        DB::table('visitor_settings')->updateOrInsert(
            ['id' => 1],
            [
                'default_officer_signature_path' => $path,
                'updated_by' => $request->user()->id,
                'updated_at' => now(),
                'created_at' => now(),
            ]
        );

        return response()->json([
            'message' => 'Tanda tangan petugas default berhasil disimpan.',
            'has_signature' => true,
        ]);
    }

    /**
     * Tampilkan gambar TTD default.
     */
    public function image()
    {
        $setting = DB::table('visitor_settings')->where('id', 1)->first();

        abort_unless(
            $setting
            && $this->signatures->exists(
                $setting->default_officer_signature_path
            ),
            404,
            'Tanda tangan default belum tersedia.'
        );

        return $this->signatures->response(
            $setting->default_officer_signature_path
        );
    }

    /**
     * Hapus TTD default.
     */
    public function destroy()
    {
        DB::table('visitor_settings')
            ->where('id', 1)
            ->update([
                'default_officer_signature_path' => null,
                'updated_by' => null,
                'updated_at' => now(),
            ]);

        return response()->json([
            'message' => 'Tanda tangan default berhasil dihapus.',
            'has_signature' => false,
        ]);
    }
}
