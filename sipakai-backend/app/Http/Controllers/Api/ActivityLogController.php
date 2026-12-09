<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\LogAktivitas;
use Illuminate\Http\Request;

/** Audit trail global. Hanya Super Admin; tidak ada endpoint ubah/hapus (append-only). */
class ActivityLogController extends Controller
{
    /**
     * Daftar activity log
     *
     * Filter: `user_id`, `aksi` (prefix, mis. `user.`), `subjek_tipe`, `subjek_id`, `from`, `to`, dan
     * `q` (cari aksi, IP, atau nama/NIP pelaku). Hanya Super Admin.
     *
     * @tags Activity Log
     */
    public function index(Request $request)
    {
        $logs = LogAktivitas::with([
            'user:id,nama,nip,role,jabatan_id',
            'user.jabatanRelasi',
            'dokumen:id,nomor,tipe,status,data',
            'dokumen.items',
        ])
            ->when($request->user_id, fn ($q, $v) => $q->where('user_id', $v))
            ->when($request->aksi ?? $request->action, fn ($q, $v) => $q->where('aksi', 'like', $v.'%'))
            ->when($request->subjek_tipe ?? $request->subject_type, fn ($q, $v) => $q->where('subjek_tipe', $v))
            ->when($request->subjek_id ?? $request->subject_id, fn ($q, $v) => $q->where('subjek_id', $v))
            ->when($request->from, fn ($q, $v) => $q->whereDate('created_at', '>=', $v))
            ->when($request->to, fn ($q, $v) => $q->whereDate('created_at', '<=', $v))
            ->when($request->q, fn ($q, $s) => $q->where(function ($w) use ($s) {
                $w->where('aksi', 'like', "%$s%")
                    ->orWhere('ip_address', 'like', "%$s%")
                    ->orWhereHas('user', fn ($u) => $u->where('nama', 'like', "%$s%")->orWhere('nip', 'like', "%$s%"));
            }))
            ->latest('id')
            ->paginate(min($request->integer('per_page', 25), 100));

        return response()->json($logs);
    }

    /**
     * Daftar jenis aksi
     *
     * Aksi unik yang pernah tercatat, untuk dropdown filter.
     *
     * @tags Activity Log
     */
    public function actions()
    {
        return response()->json(['data' => LogAktivitas::query()->distinct()->orderBy('aksi')->pluck('aksi')]);
    }
}
