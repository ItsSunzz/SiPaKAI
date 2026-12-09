<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Visitor;
use App\Services\ImportService;
use App\Services\SignatureService;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class VisitorController extends Controller
{
    public function __construct(
        private SignatureService $signatures,
        private ImportService $importer,
    ) {}

    // ---------- PUBLIK: CHECK-IN ----------

    public function store(Request $request)
    {
        $data = $request->validate([
            'visit_date' => ['nullable', 'date'],
            'visitor_card_no' => ['nullable', 'string', 'max:50'],
            'name' => ['required', 'string', 'max:150'],
            'institution' => ['nullable', 'string', 'max:200'],
            'purpose' => ['required', 'string', 'max:500'],
            'host_name' => ['required', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s()]+$/'],
            'time_in' => ['nullable', 'date_format:H:i'],
            'estimated_end_time' => ['required', 'date_format:H:i'],
            'visitor_signature' => ['required', 'string'],
            'officer_signature' => ['nullable', 'file', 'mimes:jpg,jpeg,png', 'max:2048'],
        ]);

        $cardNo = $data['visitor_card_no'] ?? null;

        if (! $cardNo) {
            do {
                $cardNo = 'BT-' . now()->format('Ymd') . '-' . strtoupper(Str::random(8));
            } while (Visitor::where('visitor_card_no', $cardNo)->exists());
        }

        $visitor = Visitor::create([
            'visit_date' => $data['visit_date'] ?? today()->toDateString(),
            'visitor_card_no' => $cardNo,
            'name' => $data['name'],
            'institution' => $data['institution'] ?? null,
            'purpose' => $data['purpose'],
            'host_name' => $data['host_name'],
            'phone' => $data['phone'] ?? null,
            'time_in' => $data['time_in'] ?? now()->format('H:i'),
            'estimated_end_time' => $data['estimated_end_time'],
            'visitor_signature_path' => $this->signatures->storeDataUrl(
                $data['visitor_signature'],
                'visitors/signatures'
            ),
            'officer_signature_path' => $request->hasFile('officer_signature')
                ? $this->signatures->storeUpload($request->file('officer_signature'), 'visitors/officers')
                : null,
            'checkout_token' => Str::random(40),
            'checkout_status' => 'not_requested',
            'checkout_type' => null,
        ]);

        $this->notifySatpam(
            'Tamu Baru Check-in',
            $visitor->name . ' telah melakukan check-in.',
            ['visitor_id' => $visitor->id]
        );

        return response()->json([
            'message' => 'Kunjungan berhasil disimpan.',
            'visitor' => $visitor,
            'visitor_card_no' => $cardNo,
            'checkout_token' => $visitor->checkout_token,
        ], 201);
    }

    // ---------- PUBLIK: PERMINTAAN CHECK-OUT ----------

    /**
     * Tamu mengajukan checkout. Jam keluar belum dicatat sampai Satpam mengonfirmasi.
     */
    public function checkout(Request $request, Visitor $visitor)
    {
        $data = $request->validate([
            'checkout_token' => ['required', 'string'],
        ]);

        abort_unless(
            $visitor->verifyCheckoutToken($data['checkout_token']),
            403,
            'Token checkout tidak valid.'
        );

        $result = DB::transaction(function () use ($visitor) {
            $lockedVisitor = Visitor::whereKey($visitor->id)->lockForUpdate()->firstOrFail();

            if ($lockedVisitor->time_out) {
                return 'already_completed';
            }

            if ($lockedVisitor->checkout_status === 'pending') {
                return 'already_pending';
            }

            if (in_array($lockedVisitor->checkout_status, ['confirmed', 'auto'], true)) {
                return 'already_completed';
            }

            $lockedVisitor->update([
                'checkout_requested_at' => now(),
                'checkout_status' => 'pending',
                'checkout_type' => null,
            ]);

            return 'requested';
        });

        if ($result === 'already_completed') {
            return response()->json([
                'message' => 'Tamu sudah menyelesaikan checkout.',
                'visitor' => $visitor->fresh(),
            ], 422);
        }

        if ($result === 'already_pending') {
            return response()->json([
                'message' => 'Permintaan checkout sudah dikirim dan menunggu konfirmasi Satpam.',
                'visitor' => $visitor->fresh(),
            ]);
        }

        $this->notifySatpam(
            'Permintaan Checkout',
            $visitor->name . ' sedang menunggu konfirmasi checkout Satpam.',
            ['visitor_id' => $visitor->id]
        );

        return response()->json([
            'message' => 'Permintaan checkout berhasil dikirim. Silakan menunggu konfirmasi Satpam.',
            'visitor' => $visitor->fresh(),
        ], 202);
    }

    // ---------- PUBLIK: PENCARIAN ----------

    public function search(Request $request)
    {
        $data = $request->validate([
            'q' => ['required', 'string', 'min:3', 'max:100'],
        ]);

        $keyword = trim($data['q']);

        $visitors = Visitor::query()
            ->where(function ($query) use ($keyword) {
                $query->where('name', 'like', '%' . $keyword . '%')
                    ->orWhere('visitor_card_no', 'like', '%' . $keyword . '%');
            })
            ->latest('visit_date')
            ->latest('time_in')
            ->limit(10)
            ->get([
                'id',
                'nomor_kartu_tamu',
                'nama',
                'instansi',
                'telepon',
                'tujuan_nama',
                'tanggal_kunjungan',
                'jam_masuk',
                'jam_keluar',
            ])
            ->map(fn ($visitor) => [
                'id' => $visitor->id,
                'visitor_card_no' => $visitor->visitor_card_no,
                'name' => $visitor->name,
                'institution' => $visitor->institution,
                'phone' => $visitor->phone,
                'visit_date' => $visitor->visit_date,
                'time_in' => $visitor->time_in,
                'time_out' => $visitor->time_out,
            ]);

        return response()->json([
            'message' => 'Pencarian berhasil.',
            'visitors' => $visitors,
        ]);
    }

    // ---------- SATPAM / ADMIN: KONFIRMASI CHECK-OUT ----------

    /**
     * Endpoint ini wajib dilindungi middleware auth:sanctum dan role satpam/admin/super_admin.
     */
    public function confirmCheckout(Request $request, Visitor $visitor)
    {
        $data = $request->validate([
            'time_out' => ['nullable', 'date_format:H:i'],
        ]);

        $result = DB::transaction(function () use ($request, $visitor, $data) {
            $lockedVisitor = Visitor::whereKey($visitor->id)->lockForUpdate()->firstOrFail();

            if ($lockedVisitor->time_out) {
                return false;
            }

            if ($lockedVisitor->checkout_status !== 'pending') {
                abort(422, 'Tamu belum mengajukan permintaan checkout.');
            }

            $confirmedAt = now();
            $officer = $request->user();
            $sourceSignature = $officer->signature_path;

            // Tanda tangan petugas wajib tersedia agar checkout memiliki bukti petugas.
            abort_unless(
                $sourceSignature && $this->signatures->exists($sourceSignature),
                422,
                'Tanda tangan akun Satpam belum tersedia. Atur tanda tangan terlebih dahulu di Pengaturan.'
            );

            // Salin tanda tangan ke file khusus kunjungan agar riwayat tidak berubah
            // ketika Satpam mengganti tanda tangan default di kemudian hari.
            $disk = Storage::disk(config('sipakai.signature_disk'));
            $extension = pathinfo($sourceSignature, PATHINFO_EXTENSION) ?: 'png';
            $snapshotPath = 'visitors/officers/checkout-' . $lockedVisitor->id . '-' . Str::uuid() . '.' . $extension;

            if (! $disk->copy($sourceSignature, $snapshotPath)) {
                abort(500, 'Tanda tangan Satpam gagal disimpan untuk kunjungan ini.');
            }

            $lockedVisitor->update([
                'time_out' => $data['time_out'] ?? $confirmedAt->format('H:i'),
                'officer_signature_path' => $snapshotPath,
                'checkout_status' => 'confirmed',
                'checkout_confirmed_by' => $officer->id,
                'checkout_confirmed_at' => $confirmedAt,
                'checkout_type' => 'manual',
            ]);

            return true;
        });

        if (! $result) {
            return response()->json([
                'message' => 'Tamu sudah checkout sebelumnya.',
                'visitor' => $visitor->fresh(),
            ], 422);
        }

        $this->notifySatpam(
            'Checkout Terkonfirmasi',
            $visitor->fresh()->name . ' telah menyelesaikan checkout.',
            ['visitor_id' => $visitor->id]
        );

        return response()->json([
            'message' => 'Checkout tamu berhasil dikonfirmasi.',
            'visitor' => $visitor->fresh()->load('checkoutConfirmer:id,nama'),
        ]);
    }

    // ---------- ADMIN / SUPER ADMIN / SATPAM ----------

    public function index(Request $request)
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:inside,checked_out,pending,not_requested,confirmed,auto'],
            'checkout_status' => ['nullable', 'in:not_requested,pending,confirmed,auto'],
            'inside' => ['sometimes', 'boolean'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $rows = $this->visitorHistoryQuery($request, $data)
            ->with('checkoutConfirmer:id,nama')
            ->latest('visit_date')
            ->latest('time_in')
            ->paginate($data['per_page'] ?? 25)
            ->withQueryString();

        // Kirim URL tanda tangan, bukan path internal penyimpanan.
        $rows->getCollection()->transform(function ($visitor) {
            $visitor->setAttribute(
                'visitor_signature_url',
                $this->signatures->exists($visitor->visitor_signature_path)
                    ? url('/api/visitors/' . $visitor->id . '/visitor-signature')
                    : null
            );

            $visitor->setAttribute(
                'officer_signature_url',
                $this->signatures->exists($visitor->officer_signature_path)
                    ? url('/api/visitors/' . $visitor->id . '/officer-signature')
                    : null
            );

            return $visitor;
        });

        return response()->json($rows);
    }

    public function show(Visitor $visitor)
    {
        return response()->json([
            'visitor' => $visitor->load(['validator:id,nama', 'checkoutConfirmer:id,nama']),
        ]);
    }

    /**
     * Update administratif. Checkout manual Satpam sebaiknya melalui confirmCheckout().
     */
    public function update(Request $request, Visitor $visitor)
    {
        $data = $request->validate([
            'time_out' => ['nullable', 'date_format:H:i'],
            'officer_signature' => ['nullable', 'file', 'mimes:jpg,jpeg,png', 'max:2048'],
            'validate' => ['sometimes', 'boolean'],
        ]);

        if (array_key_exists('time_out', $data)) {
            $visitor->time_out = $data['time_out'];

            if ($data['time_out'] !== null) {
                $visitor->checkout_status = 'confirmed';
                $visitor->checkout_type = 'manual';
                $visitor->checkout_confirmed_by = $request->user()->id;
                $visitor->checkout_confirmed_at = now();
            }
        }

        if ($request->hasFile('officer_signature')) {
            $visitor->officer_signature_path = $this->signatures->storeUpload(
                $request->file('officer_signature'),
                'visitors/officers'
            );
        }

        if ($request->boolean('validate')) {
            $visitor->validated_by = $request->user()->id;
            $visitor->validated_at = now();
        }

        $visitor->save();

        return response()->json(['visitor' => $visitor->fresh()]);
    }

    public function signature(Visitor $visitor, string $which)
    {
        $path = match ($which) {
            'visitor' => $visitor->visitor_signature_path,
            'officer' => $visitor->officer_signature_path,
            default => abort(404),
        };

        abort_unless($this->signatures->exists($path), 404);

        return $this->signatures->response($path);
    }

    // ---------- LAPORAN ----------

    public function stats(Request $request)
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:inside,checked_out,pending,not_requested,confirmed,auto'],
            'checkout_status' => ['nullable', 'in:not_requested,pending,confirmed,auto'],
            'inside' => ['sometimes', 'boolean'],
        ]);

        $query = $this->visitorHistoryQuery($request, $data);

        return response()->json([
            'total' => (clone $query)->count(),
            'inside' => (clone $query)->whereNull('time_out')->count(),
            'checked_out' => (clone $query)->whereNotNull('time_out')->count(),
            'pending_checkout' => (clone $query)->where('checkout_status', 'pending')->count(),
            'auto_checkout' => (clone $query)->where('checkout_status', 'auto')->count(),
        ]);
    }

    /**
     * Membuat atau mengambil No. Ref permanen untuk snapshot laporan yang sama.
     * Nomor direservasi server-side agar aman saat beberapa Admin mencetak bersamaan.
     */
    public function createReportReference(Request $request)
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:inside,checked_out,pending,not_requested,confirmed,auto'],
            'checkout_status' => ['nullable', 'in:not_requested,pending,confirmed,auto'],
            'inside' => ['sometimes', 'boolean'],
        ]);

        $snapshot = $this->visitorHistoryQuery($request, $data)
            ->orderBy('id')
            ->get(['id', 'updated_at']);

        $snapshotKey = hash('sha256', json_encode([
            'filters' => [
                'from' => $data['from'] ?? null,
                'to' => $data['to'] ?? null,
                'q' => trim((string) ($data['q'] ?? '')),
                'status' => $data['status'] ?? null,
                'checkout_status' => $data['checkout_status'] ?? null,
                'inside' => (bool) ($data['inside'] ?? false),
            ],
            'visitors' => $snapshot->map(fn ($row) => [
                'id' => $row->id,
                'updated_at' => optional($row->updated_at)->toISOString(),
            ])->all(),
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));

        $now = now();
        $monthKey = $now->format('Ym');

        $reference = DB::transaction(function () use ($monthKey, $snapshotKey, $now, $request) {
            // Pastikan baris counter bulan ini tersedia, lalu kunci untuk serialisasi nomor.
            DB::table('visitor_report_counters')->insertOrIgnore([
                'month_key' => $monthKey,
                'last_number' => 0,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $counter = DB::table('visitor_report_counters')
                ->where('month_key', $monthKey)
                ->lockForUpdate()
                ->first();

            $existing = DB::table('visitor_report_references')
                ->where('month_key', $monthKey)
                ->where('snapshot_hash', $snapshotKey)
                ->first();

            if ($existing) {
                return $existing;
            }

            $next = ((int) $counter->last_number) + 1;

            DB::table('visitor_report_counters')
                ->where('month_key', $monthKey)
                ->update(['last_number' => $next, 'updated_at' => $now]);

            $id = DB::table('visitor_report_references')->insertGetId([
                'month_key' => $monthKey,
                'sequence_number' => $next,
                'snapshot_hash' => $snapshotKey,
                'created_by' => $request->user()->id,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            return DB::table('visitor_report_references')->where('id', $id)->first();
        });

        $createdAt = \Illuminate\Support\Carbon::parse($reference->created_at);

        return response()->json([
            'no_ref' => sprintf('%03d/%s/%s', $reference->sequence_number, $createdAt->format('m'), $createdAt->format('Y')),
            'report_date' => $createdAt->toDateString(),
            'sequence' => (int) $reference->sequence_number,
            'reused' => $createdAt->lt($now->copy()->startOfSecond()),
        ]);
    }

    /**
     * Export sementara CSV menggunakan filter database yang sama dengan halaman riwayat.
     * Endpoint PDF akan menggunakan query ini saat template DOCX KAI diintegrasikan.
     */
    public function export(Request $request)
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:inside,checked_out,pending,not_requested,confirmed,auto'],
            'checkout_status' => ['nullable', 'in:not_requested,pending,confirmed,auto'],
            'inside' => ['sometimes', 'boolean'],
        ]);

        $rows = $this->visitorHistoryQuery($request, $data)
            ->latest('visit_date')
            ->latest('time_in')
            ->get();

        $file = 'laporan-buku-tamu-' . now()->format('Ymd-His') . '.csv';

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'No', 'Tanggal', 'No. Kartu', 'Nama', 'Instansi', 'Keperluan',
                'Personil yang Dituju', 'No. HP', 'Jam Masuk', 'Rencana Selesai',
                'Jam Keluar', 'Status Checkout', 'Jenis Checkout',
            ]);

            foreach ($rows as $i => $visitor) {
                fputcsv($out, [
                    $i + 1,
                    $visitor->visit_date,
                    $visitor->visitor_card_no,
                    $visitor->name,
                    $visitor->institution,
                    $visitor->purpose,
                    $visitor->host_name,
                    $visitor->phone,
                    $visitor->time_in,
                    $visitor->estimated_end_time,
                    $visitor->time_out,
                    $visitor->checkout_status,
                    $visitor->checkout_type,
                ]);
            }

            fclose($out);
        }, $file, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    // ---------- IMPORT ----------

    public function importTemplate(Request $request)
    {
        $definition = $this->importer->templateDefinition('visitors');

        if ($request->input('format') === 'json') {
            return response()->json($definition);
        }

        return response($this->importer->generateCsvTemplate('visitors'), 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="' . $definition['filename'] . '"',
        ]);
    }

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
                'message' => 'File import buku tamu berhasil dibaca.',
                'total_rows' => count($rows),
                'rows' => $rows,
            ]);
        }

        $imported = $this->importer->importVisitors($rows);

        return response()->json([
            'message' => 'Data kunjungan buku tamu berhasil diimport.',
            'total_imported' => count($imported),
            'visitors' => $imported,
        ], 201);
    }

    // ---------- DAFTAR HARIAN PUBLIK ----------

    public function daily()
    {
        $visitors = Visitor::query()
            ->whereDate('visit_date', now()->toDateString())
            ->orderBy('id')
            ->get();

        $data = $visitors->values()->map(function ($visitor, $index) {
            $phone = (string) ($visitor->phone ?? '');
            $maskedPhone = $phone
                ? substr($phone, 0, 3) . 'XXXXX' . substr($phone, -2)
                : null;

            $signatureExists = $this->signatures->exists($visitor->visitor_signature_path);
            $officerSignatureExists = $this->signatures->exists($visitor->officer_signature_path);

            return [
                'id' => $visitor->id,
                'number' => $index + 1,
                'name' => $visitor->name,
                'institution' => $visitor->institution,
                'purpose' => $visitor->purpose,
                'host_name' => $visitor->host_name,
                'phone' => $maskedPhone,
                'visitor_card_no' => $visitor->visitor_card_no,
                'time_in' => $visitor->time_in,
                'estimated_end_time' => $visitor->estimated_end_time,
                'time_out' => $visitor->time_out,
                'checkout_status' => $visitor->checkout_status,
                'checkout_requested_at' => $visitor->checkout_requested_at,
                'visitor_signature_url' => $signatureExists
                    ? url('/api/visitors/' . $visitor->id . '/visitor-signature')
                    : null,
                'officer_signature_url' => $officerSignatureExists
                    ? url('/api/visitors/' . $visitor->id . '/officer-signature')
                    : null,
            ];
        });

        return response()->json(['data' => $data]);
    }

    public function publicVisitorSignature(Visitor $visitor)
    {
        $path = $visitor->visitor_signature_path;

        abort_unless(
            $this->signatures->exists($path),
            404,
            'Tanda tangan pengunjung tidak ditemukan.'
        );

        return $this->signatures->response($path);
    }

    /**
     * Menampilkan salinan tanda tangan Satpam pada catatan kunjungan.
     * URL ini digunakan oleh tabel buku tamu harian.
     */
    public function publicOfficerSignature(Visitor $visitor)
    {
        $path = $visitor->officer_signature_path;

        abort_unless(
            $this->signatures->exists($path),
            404,
            'Tanda tangan Satpam tidak ditemukan.'
        );

        return $this->signatures->response($path);
    }
    /** Query utama untuk riwayat, statistik, dan export agar hasil filternya konsisten. */
    private function visitorHistoryQuery(Request $request, array $data)
    {
        $query = Visitor::query()
            ->when($data['from'] ?? null, fn ($q, $date) => $q->whereDate('visit_date', '>=', $date))
            ->when($data['to'] ?? null, fn ($q, $date) => $q->whereDate('visit_date', '<=', $date));

        $keyword = trim((string) ($data['q'] ?? ''));
        if ($keyword !== '') {
            $query->where(function ($where) use ($keyword) {
                $like = '%' . $keyword . '%';
                $where->where('name', 'like', $like)
                    ->orWhere('institution', 'like', $like)
                    ->orWhere('visitor_card_no', 'like', $like)
                    ->orWhere('host_name', 'like', $like)
                    ->orWhere('purpose', 'like', $like);
            });
        }

        $status = $data['status'] ?? null;
        $checkoutStatus = $data['checkout_status'] ?? null;

        if ($checkoutStatus) {
            $query->where('checkout_status', $checkoutStatus);
        } elseif ($status === 'inside' || $request->boolean('inside')) {
            $query->whereNull('time_out');
        } elseif ($status === 'checked_out') {
            $query->whereNotNull('time_out');
        } elseif (in_array($status, ['pending', 'not_requested', 'confirmed', 'auto'], true)) {
            $query->where('checkout_status', $status);
        }

        return $query;
    }

    private function notifySatpam(string $title, string $message, array $extra = []): void
    {
        $satpamIds = DB::table('users')
            ->where('role', 'satpam')
            ->pluck('id');

        foreach ($satpamIds as $satpamId) {
            DB::table('notifications')->insert([
                'id' => (string) Str::uuid(),
                'type' => 'App\\Notifications\\VisitorActivityNotification',
                'notifiable_type' => \App\Models\User::class,
                'notifiable_id' => $satpamId,
                'data' => json_encode(array_merge([
                    'title' => $title,
                    'message' => $message,
                ], $extra)),
                'read_at' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }
}
