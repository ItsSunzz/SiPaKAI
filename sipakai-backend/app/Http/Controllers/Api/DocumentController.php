<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Approval;
use App\Models\Document;
use App\Models\User;
use App\Services\DocumentItemService;
use App\Services\DocumentSchema;
use App\Services\DocumentService;
use App\Services\ImportService;
use App\Services\SignatureService;
use App\Services\WorkflowService;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DocumentController extends Controller
{
    public function __construct(
        private DocumentService $documents,
        private WorkflowService $workflow,
        private SignatureService $signatures,
        private ImportService $importer,
    ) {}

    /**
     * Daftar dokumen
     *
     * Admin melihat semua dokumen, sedangkan user biasa hanya melihat dokumen miliknya atau dokumen
     * yang melibatkannya sebagai approver. Bisa difilter berdasarkan jenis (`type`), status (`status`),
     * dan nomor dokumen (`q`).
     *
     * @tags Dokumen
     */
    public function index(Request $request)
    {
        $user = $request->user();

        $docs = Document::with(['requester:id,nama,nip,jabatan_id', 'currentApprover:id,nama,jabatan_id', 'approvals.approver:id,nama,nip,jabatan_id'])
            ->when(! $user->isVerifier(), fn ($q) => $q->where(fn ($w) => $w
                ->where('requester_id', $user->id)
                ->orWhere('penandatangan_id', $user->id)
                ->orWhere('current_approver_id', $user->id)
                ->orWhere('data->verifikator_1_id', $user->id)
                ->orWhere('data->verifikator_2_id', $user->id)
                ->orWhere('data->verifikator_3_id', $user->id)
                ->orWhere('data->verifikator_4_id', $user->id)
                ->orWhereHas('approvals', fn ($a) => $a->where('approver_id', $user->id))
                ->when(! empty($user->nip), fn ($sub) => $sub
                    ->orWhere('data->penerima->nipp', $user->nip)
                    ->orWhere('data->penerima->nipp_identitas', $user->nip)
                    ->orWhere('data->penerima_nip', $user->nip))))
            ->when($request->type, fn ($q, $t) => $q->where('type', $t))
            ->when($request->status, fn ($q, $s) => $q->where('status', $s))
            ->when($request->q, fn ($q, $s) => $q->where('number', 'like', "%$s%"))
            ->latest()
            ->paginate($request->integer('per_page', 20))
            ->through(fn (Document $doc) => $this->documents->enrichDocument($doc, $user));

        return response()->json($docs);
    }

    /**
     * Kotak masuk persetujuan
     *
     * Daftar dokumen yang sedang menunggu tindakan (setuju, tolak, atau teruskan) dari user yang login.
     *
     * @tags Persetujuan Dokumen
     */
    public function inbox(Request $request)
    {
        $user = $request->user();

        $docs = Document::with(['requester:id,nama,nip,jabatan_id', 'currentApprover:id,nama,jabatan_id', 'approvals.approver:id,nama,nip,jabatan_id'])
            ->where('status', Document::IN_REVIEW)
            ->where(fn ($q) => $q
                ->where('current_approver_id', $user->id)
                ->orWhere('penandatangan_id', $user->id))
            ->latest('submitted_at')
            ->paginate($request->integer('per_page', 20))
            ->through(fn (Document $doc) => $this->documents->enrichDocument($doc, $user));

        return response()->json($docs);
    }

    /**
     * Struktur formulir dokumen
     *
     * Daftar jenis dokumen (`dsp01`, `dsp02`, `dsp03`, `ho01`, `ho02`) beserta judul, isian header, dan
     * kolom tabelnya, sehingga tampilan dapat membangun formulir secara otomatis.
     *
     * @tags Dokumen
     */
    public function schema()
    {
        return response()->json(collect(DocumentSchema::all())->map(fn ($d) => [
            'title' => $d['title'],
            'header' => collect($d['header'])->map(fn ($f) => $f[0]),
            'items' => collect($d['items'])->map(fn ($f) => $f[0]),
        ]));
    }

    /**
     * Buat dokumen baru
     *
     * Membuat dokumen dengan status draft. Isi `type` dengan jenis dokumen, `data` dengan isian header, dan
     * `items` dengan baris tabel. Kirim `submit=true` bersama `approver_id` jika dokumen ingin langsung diajukan.
     *
     * @tags Dokumen
     */
    public function store(Request $request)
    {
        $type = $request->validate(['type' => ['required', Rule::in(DocumentSchema::types())]])['type'];

        $sourceDocId = $request->input('parent_id')
            ?? $request->input('dsp01_id')
            ?? $request->input('source_document_id');

        if (in_array($type, ['dsp02', 'dsp03'], true) && ! empty($sourceDocId)) {
            $sourceValidation = validator(
                ['parent_id' => $sourceDocId],
                ['parent_id' => ['required', 'integer', 'exists:dokumen,id']]
            )->validate();

            $sourceDoc = Document::findOrFail((int) $sourceValidation['parent_id']);
            $pulled = $this->documents->pullFromDsp01(
                $sourceDoc,
                $type,
                $request->user(),
                is_array($request->input('data')) ? $request->input('data') : [],
                is_array($request->input('items')) ? $request->input('items') : []
            );

            $request->merge([
                'parent_id' => $pulled['parent_id'],
                'data' => $pulled['data'],
                'items' => $pulled['items'],
            ]);
        }

        if ($type === 'ho02') {
            $data = $request->input('data', []);
            if (! $request->has('items') && isset($data['accounts']) && is_array($data['accounts'])) {
                $request->merge(['items' => $data['accounts']]);
            }
            if (isset($data['penerima']) && is_array($data['penerima'])) {
                $data['penerima']['nipp_identitas'] = $data['penerima']['nipp_identitas'] ?? $data['penerima']['nipp'] ?? null;
                $data['penerima']['jabatan_instansi'] = $data['penerima']['jabatan_instansi'] ?? $data['penerima']['jabatan'] ?? null;
            }
            if (isset($data['masa_aktif']) && is_array($data['masa_aktif'])) {
                $data['masa_aktif_mulai'] = $data['masa_aktif_mulai'] ?? $data['masa_aktif']['mulai'] ?? null;
                $data['masa_aktif_sampai'] = $data['masa_aktif_sampai'] ?? $data['masa_aktif']['sampai'] ?? $data['masa_aktif']['selesai'] ?? null;
            }
            $data['masa_aktif_sampai'] = $data['masa_aktif_sampai'] ?? $data['masa_aktif_selesai'] ?? null;
            $request->merge(['data' => $data]);

            if ($request->boolean('submit') && ! $request->filled('approver_id') && ! $request->filled('approver_nip')) {
                $request->merge(['approver_nip' => $data['penerima']['nipp_identitas'] ?? $data['penerima']['nipp'] ?? null]);
            }
        }

        $chainFirstApprover = $request->input('data.verifikator_1_id')
            ?? ($request->input('data.approval_chain.0') ?? null);

        $payload = $request->validate(DocumentSchema::rules($type) + [
            'submit' => ['sometimes', 'boolean'],
            'approver_id' => [Rule::requiredIf(fn () => $request->boolean('submit') && ! $request->filled('approver_nip') && empty($chainFirstApprover)), 'nullable', 'integer', 'exists:users,id'],
            'approver_nip' => [Rule::requiredIf(fn () => $request->boolean('submit') && ! $request->filled('approver_id') && empty($chainFirstApprover) && in_array($type, ['ho01', 'ho02'], true)), 'nullable', 'string', 'max:50'],
            'penyerah_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'penyerah_nip' => ['nullable', 'string', 'max:50'],
            'signature_pin' => [Rule::requiredIf(fn () => $request->boolean('submit') && in_array($type, ['ho01', 'ho02'], true)), 'nullable', 'string'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $rawHeaderData = array_merge($request->input('data', []), $payload['data']);
        [$data, $items] = $this->documents->prepare($type, $request->user(), $rawHeaderData, $payload['items']);

        $docNumber = $payload['number'] ?? $payload['nomor'] ?? null;
        if (empty($docNumber)) {
            if (in_array($type, ['dsp02', 'dsp03'], true) && ! empty($payload['parent_id'])) {
                $docNumber = $this->documents->generateNumber($type, $this->documents->resolveDocumentDate($type, $data));
            } else {
                $docNumber = $data['nomor_referensi'] ?? $this->documents->generateNumber($type, $this->documents->resolveDocumentDate($type, $data));
            }
        }

        $doc = Document::create([
            'type' => $type,
            'number' => $docNumber,
            'requester_id' => $request->user()->id,
            'parent_id' => $payload['parent_id'] ?? null,
            'status' => Document::DRAFT,
            'data' => $data,
            'items' => $items,
        ]);

        if ($request->boolean('submit')) {
            $signerId = $payload['approver_id']
                ?? (! empty($payload['approver_nip'])
                    ? $this->workflow->resolveApproverNip($payload['approver_nip'], $request->user(), 'approver_nip', $type === 'ho02' ? 'penerima' : 'penyetuju')->id
                    : $this->workflow->resolveDefaultApproverId($doc));
            $doc = match ($type) {
                'ho01' => $this->workflow->signHandover(
                    $doc,
                    $request->user(),
                    (int) ($payload['penyerah_user_id'] ?? $this->workflow->resolveHandoverParty($doc, $request->user(), null, $payload['penyerah_nip'] ?? null)->id),
                    (int) $signerId,
                    $payload['signature_pin'] ?? null
                ),
                'ho02' => $this->workflow->signUserHandover($doc, $request->user(), (int) $signerId, $payload['signature_pin'] ?? null),
                default => $this->workflow->submit($doc, $request->user(), (int) $signerId, $payload['note'] ?? null),
            };
        }

        return response()->json(['document' => $this->documents->present($doc->load('approvals.approver:id,nama,jabatan_id'), $request->user())], 201);
    }

    /**
     * Detail dokumen
     *
     * Menampilkan isi dokumen lengkap beserta riwayat persetujuannya. Hanya dapat dilihat oleh
     * pihak yang terkait dengan dokumen atau admin.
     *
     * @tags Dokumen
     */
    public function show(Request $request, Document $document)
    {
        abort_unless($document->canBeViewedBy($request->user()), 403, 'Anda tidak berhak melihat dokumen ini.');

        $document->load(['requester:id,nama,nip,jabatan_id,unit_kerja', 'currentApprover:id,nama,jabatan_id', 'approvals.approver:id,nama,jabatan_id', 'parent:id,tipe,nomor']);

        return response()->json(['document' => $this->documents->present($document, $request->user())]);
    }

    /**
     * Ubah isi dokumen
     *
     * Hanya pembuat dokumen yang dapat mengubah, dan hanya saat dokumen masih berstatus draft atau
     * sudah ditolak. Kirim `submit=true` jika ingin langsung mengajukan/mengajukan ulang dokumen.
     *
     * @tags Dokumen
     */
    public function update(Request $request, Document $document)
    {
        abort_unless($document->requester_id === $request->user()->id, 403, 'Hanya pembuat dokumen yang dapat mengubah.');
        abort_unless(in_array($document->status, [Document::DRAFT, Document::REJECTED], true), 422, 'Dokumen yang sedang diproses/selesai tidak dapat diubah.');

        $data = array_replace_recursive($document->data ?? [], $request->input('data', []));
        if ($request->has('data.approval_chain')) {
            $data['approval_chain'] = $request->input('data.approval_chain');
            if (! $request->hasAny(['data.verifikator_1_id', 'data.verifikator_2_id', 'data.verifikator_3_id', 'data.verifikator_4_id'])) {
                unset($data['verifikator_1_id'], $data['verifikator_2_id'], $data['verifikator_3_id'], $data['verifikator_4_id']);
            }
        }
        if ($request->filled('catatan_revisi') || $request->filled('note')) {
            $data['catatan_revisi'] = $request->input('catatan_revisi', $request->input('note'));
        }

        $items = $request->has('items')
            ? $request->input('items')
            : app(DocumentItemService::class)->rows($document, $request->user());

        $sourceDocId = $request->input('parent_id')
            ?? $request->input('dsp01_id')
            ?? $request->input('source_document_id');

        if (in_array($document->type, ['dsp02', 'dsp03'], true) && ! empty($sourceDocId)) {
            $sourceValidation = validator(
                ['parent_id' => $sourceDocId],
                ['parent_id' => ['required', 'integer', 'exists:dokumen,id']]
            )->validate();

            $sourceDoc = Document::findOrFail((int) $sourceValidation['parent_id']);
            $pulled = $this->documents->pullFromDsp01(
                $sourceDoc,
                $document->type,
                $request->user(),
                $data,
                $request->has('items') && is_array($request->input('items')) ? $request->input('items') : []
            );

            $data = $pulled['data'];
            $items = $pulled['items'];
            $request->merge(['parent_id' => $pulled['parent_id']]);
        }

        if ($document->type === 'ho02') {
            if (! $request->has('items') && isset($data['accounts']) && is_array($data['accounts'])) {
                $items = $data['accounts'];
            }
            if (isset($data['penerima']) && is_array($data['penerima'])) {
                $data['penerima']['nipp_identitas'] = $data['penerima']['nipp_identitas'] ?? $data['penerima']['nipp'] ?? null;
                $data['penerima']['jabatan_instansi'] = $data['penerima']['jabatan_instansi'] ?? $data['penerima']['jabatan'] ?? null;
            }
            if (isset($data['masa_aktif']) && is_array($data['masa_aktif'])) {
                $data['masa_aktif_mulai'] = $data['masa_aktif_mulai'] ?? $data['masa_aktif']['mulai'] ?? null;
                $data['masa_aktif_sampai'] = $data['masa_aktif_sampai'] ?? $data['masa_aktif']['sampai'] ?? $data['masa_aktif']['selesai'] ?? null;
            }
            $data['masa_aktif_sampai'] = $data['masa_aktif_sampai'] ?? $data['masa_aktif_selesai'] ?? null;
        }

        $payload = validator(array_merge($request->all(), [
            'data' => $data,
            'items' => $items,
        ]), DocumentSchema::rules($document->type) + [
            'submit' => ['sometimes', 'boolean'],
            'approver_id' => ['nullable', 'integer', 'exists:users,id'],
            'note' => ['nullable', 'string', 'max:1000'],
            'catatan_revisi' => ['nullable', 'string', 'max:1000'],
        ])->validate();
        [$data, $items] = $this->documents->prepare($document->type, $request->user(), $payload['data'], $payload['items']);

        $document->update(['data' => $data, 'items' => $items, 'parent_id' => $payload['parent_id'] ?? $document->parent_id]);
        $document = $document->fresh();

        if ($request->boolean('submit')) {
            $defaultApproverId = $this->workflow->resolveDefaultApproverId($document);
            $signerId = $payload['approver_id']
                ?? (! empty($payload['approver_nip'])
                    ? $this->workflow->resolveApproverNip($payload['approver_nip'], $request->user(), 'approver_nip', $document->type === 'ho02' ? 'penerima' : 'penyetuju')->id
                    : $defaultApproverId);

            abort_unless((bool) $signerId, 422, 'Approver tujuan wajib dipilih.');

            $revisionNote = $payload['catatan_revisi'] ?? $payload['note'] ?? ($data['catatan_revisi'] ?? null);
            $document = match ($document->type) {
                'ho01' => $this->workflow->signHandover(
                    $document,
                    $request->user(),
                    (int) ($payload['penyerah_user_id'] ?? $this->workflow->resolveHandoverParty($document, $request->user(), null, $payload['penyerah_nip'] ?? null)->id),
                    (int) $signerId,
                    $payload['signature_pin'] ?? null
                ),
                'ho02' => $this->workflow->signUserHandover($document, $request->user(), (int) $signerId, $payload['signature_pin'] ?? null),
                default => $this->workflow->submit($document, $request->user(), (int) $signerId, $revisionNote),
            };
        }

        return response()->json(['document' => $this->documents->present($document->load('approvals.approver:id,nama,jabatan_id'), $request->user())]);
    }

    /**
     * Data formulir revisi untuk permohonan yang ditolak
     *
     * Mengembalikan detail dokumen yang ditolak beserta skema field formulir, alasan penolakan terakhir,
     * riwayat revisi, dan verifikator tahap pertama default untuk memudahkan pengisian formulir revisi.
     *
     * @tags Dokumen
     */
    public function revisionForm(Request $request, Document $document)
    {
        abort_unless($document->canBeViewedBy($request->user()), 403, 'Anda tidak berhak melihat dokumen ini.');
        abort_unless($document->status === Document::REJECTED, 422, 'Formulir revisi hanya tersedia untuk permohonan yang ditolak.');

        $document->load(['requester:id,nama,nip,jabatan_id,unit_kerja', 'currentApprover:id,nama,jabatan_id', 'approvals.approver:id,nama,nip,jabatan_id', 'parent:id,tipe,nomor']);
        $def = DocumentSchema::get($document->type);

        return response()->json([
            'document' => $this->documents->present($document, $request->user()),
            'schema' => [
                'type' => $document->type,
                'title' => $def['title'],
                'header' => collect($def['header'])->map(fn ($f) => $f[0]),
                'items' => collect($def['items'])->map(fn ($f) => $f[0]),
            ],
            'rejection' => $this->documents->latestRejectionInfo($document),
            'default_approver_id' => $this->workflow->resolveDefaultApproverId($document),
            'revision_history' => $document->data['riwayat_revisi'] ?? [],
        ]);
    }

    /**
     * Simpan dan ajukan ulang formulir revisi permohonan yang ditolak
     *
     * Memperbarui data dan item permohonan yang berstatus `rejected`, mencatat catatan revisi serta
     * nomor urut revisi (`revisi_ke`), lalu otomatis mengajukannya kembali ke Verifikator 1
     * (kecuali jika dikirim `submit=false`).
     *
     * @tags Dokumen
     */
    public function revise(Request $request, Document $document)
    {
        abort_unless($document->requester_id === $request->user()->id, 403, 'Hanya pembuat permohonan yang dapat melakukan revisi.');
        abort_unless($document->status === Document::REJECTED, 422, 'Hanya permohonan yang berstatus ditolak yang dapat direvisi.');

        $data = array_replace_recursive($document->data ?? [], $request->input('data', []));
        if ($request->has('data.approval_chain')) {
            $data['approval_chain'] = $request->input('data.approval_chain');
            if (! $request->hasAny(['data.verifikator_1_id', 'data.verifikator_2_id', 'data.verifikator_3_id', 'data.verifikator_4_id'])) {
                unset($data['verifikator_1_id'], $data['verifikator_2_id'], $data['verifikator_3_id'], $data['verifikator_4_id']);
            }
        }
        $revisionNote = $request->input('catatan_revisi', $request->input('note', $data['catatan_revisi'] ?? null));
        if ($revisionNote !== null) {
            $data['catatan_revisi'] = $revisionNote;
        }

        $items = $request->has('items')
            ? $request->input('items')
            : app(DocumentItemService::class)->rows($document, $request->user());

        $shouldSubmit = $request->boolean('submit', true);
        $defaultApproverId = $data['verifikator_1_id']
            ?? ($data['approval_chain'][0] ?? null)
            ?? $this->workflow->resolveDefaultApproverId($document);

        $payload = validator(array_merge($request->all(), [
            'data' => $data,
            'items' => $items,
        ]), DocumentSchema::rules($document->type) + [
            'submit' => ['sometimes', 'boolean'],
            'approver_id' => [
                Rule::requiredIf(fn () => $shouldSubmit && ! $request->filled('approver_nip') && empty($defaultApproverId)),
                'nullable',
                'integer',
                'exists:users,id',
            ],
            'note' => ['nullable', 'string', 'max:1000'],
            'catatan_revisi' => ['nullable', 'string', 'max:1000'],
        ])->validate();

        [$data, $items] = $this->documents->prepare($document->type, $request->user(), $payload['data'], $payload['items']);
        $document->update([
            'data' => $data,
            'items' => $items,
            'parent_id' => $payload['parent_id'] ?? $document->parent_id,
        ]);
        $document = $document->fresh();

        if ($shouldSubmit) {
            $signerId = $payload['approver_id']
                ?? (! empty($payload['approver_nip'])
                    ? $this->workflow->resolveApproverNip($payload['approver_nip'], $request->user(), 'approver_nip', $document->type === 'ho02' ? 'penerima' : 'penyetuju')->id
                    : $this->workflow->resolveDefaultApproverId($document));

            $document = match ($document->type) {
                'ho01' => $this->workflow->signHandover(
                    $document,
                    $request->user(),
                    (int) ($payload['penyerah_user_id'] ?? $this->workflow->resolveHandoverParty($document, $request->user(), null, $payload['penyerah_nip'] ?? null)->id),
                    (int) $signerId,
                    $payload['signature_pin'] ?? null
                ),
                'ho02' => $this->workflow->signUserHandover($document, $request->user(), (int) $signerId, $payload['signature_pin'] ?? null),
                default => $this->workflow->submit($document, $request->user(), (int) $signerId, $revisionNote),
            };
        }

        return response()->json(['document' => $this->documents->present($document->load('approvals.approver:id,nama,jabatan_id'), $request->user())]);
    }

    /**
     * Hapus dokumen
     *
     * Dokumen hanya dapat dihapus oleh pembuatnya saat masih draft, atau oleh Super Admin.
     *
     * @tags Dokumen
     */
    public function destroy(Request $request, Document $document)
    {
        $user = $request->user();
        $allowed = $user->isSuperAdmin() || ($document->requester_id === $user->id && $document->status === Document::DRAFT);

        abort_unless($allowed, 403, 'Dokumen hanya dapat dihapus oleh pembuat (saat draft) atau Super Admin.');

        $document->delete();

        return response()->json(['message' => 'Dokumen dihapus.']);
    }

    /**
     * Ajukan dokumen untuk disetujui
     *
     * Mengirim dokumen (draft atau yang sudah ditolak) ke approver pilihan pembuat. Nomor dokumen dibuat
     * saat pertama kali diajukan, dan status berubah menjadi `in_review`.
     *
     * @tags Persetujuan Dokumen
     */
    public function submit(Request $request, Document $document)
    {
        $defaultApproverId = $this->workflow->resolveDefaultApproverId($document);

        $data = $request->validate([
            'approver_id' => [Rule::requiredIf(fn () => ! $request->filled('approver_nip') && empty($defaultApproverId)), 'nullable', 'integer', 'exists:users,id'],
            'approver_nip' => [Rule::requiredIf(fn () => ! $request->filled('approver_id') && empty($defaultApproverId) && in_array($document->type, ['ho01', 'ho02'], true)), 'nullable', 'string', 'max:50'],
            'penyerah_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'penyerah_nip' => ['nullable', 'string', 'max:50'],
            'signature_pin' => [Rule::requiredIf(fn () => in_array($document->type, ['ho01', 'ho02'], true)), 'nullable', 'string'],
            'note' => ['nullable', 'string', 'max:1000'],
            'catatan_revisi' => ['nullable', 'string', 'max:1000'],
        ]);

        $signerId = $data['approver_id']
            ?? (! empty($data['approver_nip'])
                ? $this->workflow->resolveApproverNip($data['approver_nip'], $request->user(), 'approver_nip', $document->type === 'ho02' ? 'penerima' : 'penyetuju')->id
                : $defaultApproverId);
        $note = $data['catatan_revisi'] ?? $data['note'] ?? null;
        $doc = match ($document->type) {
            'ho01' => $this->workflow->signHandover(
                $document,
                $request->user(),
                (int) ($data['penyerah_user_id'] ?? $this->workflow->resolveHandoverParty($document, $request->user(), null, $data['penyerah_nip'] ?? null)->id),
                (int) $signerId,
                $data['signature_pin'] ?? null
            ),
            'ho02' => $this->workflow->signUserHandover($document, $request->user(), (int) $signerId, $data['signature_pin'] ?? null),
            default => $this->workflow->submit($document, $request->user(), (int) $signerId, $note),
        };

        return response()->json(['document' => $this->documents->present($doc->load('approvals.approver:id,nama,jabatan_id'), $request->user())]);
    }

    /**
     * Setujui, tolak, atau teruskan dokumen
     *
     * Tindakan approver terhadap dokumen yang menunggu persetujuannya:
     * - `approve` (setuju): wajib mengirim `pin`, dan tanda tangan approver otomatis ditempelkan ke dokumen.
     *   Jika `next_approver_id` diisi, dokumen lanjut ke approver berikutnya; jika kosong, dokumen dinyatakan selesai.
     * - `reject` (tolak): wajib mengisi `note` sebagai alasan penolakan.
     * - `forward` (teruskan): wajib mengisi `next_approver_id`, tanpa tanda tangan.
     *
     * @tags Persetujuan Dokumen
     */
    public function action(Request $request, Document $document)
    {
        $data = $request->validate([
            'action' => ['required', 'in:approve,reject,forward'],
            'note' => ['nullable', 'string', 'max:1000'],
            'next_approver_id' => ['nullable', 'integer', 'exists:users,id'],
            'pin' => ['required_if:action,approve', 'nullable', 'string'],
        ]);

        $doc = $this->workflow->act(
            $document, $request->user(), $data['action'],
            $data['note'] ?? null, $data['next_approver_id'] ?? null, $data['pin'] ?? null
        );

        return response()->json(['document' => $this->documents->present($doc->load('approvals.approver:id,nama,jabatan_id'), $request->user())]);
    }

    public function sign(Request $request, Document $document)
    {
        $data = $request->validate(['signature_pin' => ['required', 'string']]);
        $doc = $this->workflow->signHandoverAsParty($document, $request->user(), $data['signature_pin']);

        return response()->json(['document' => $this->documents->present($doc, $request->user())]);
    }

    /**
     * Unduh dokumen PDF
     *
     * Menghasilkan PDF resmi dokumen, hanya tersedia setelah dokumen disetujui sepenuhnya. Kirim `inline=1`
     * untuk menampilkan di browser (pratinjau/cetak); tanpa itu file akan diunduh.
     *
     * @tags Dokumen
     */
    public function pdf(Request $request, Document $document)
    {
        abort_unless($document->canBeViewedBy($request->user()), 403);

        $document->load(['requester', 'approvals.approver', 'parent', 'items']);

        $currentCycle = $document->currentCycleApprovals();
        $approved = $currentCycle->where('action', Approval::APPROVED)->values();

        // Resolusi logo resmi KAI (base64 Data URI)
        $logoPath = public_path('images/kai_logo.png');
        $kaiLogo = (extension_loaded('gd') && file_exists($logoPath))
            ? 'data:image/png;base64,'.base64_encode(file_get_contents($logoPath))
            : null;

        // Ambil rows item dokumen yang telah dinormalisasi
        $items = app(DocumentItemService::class)->rows($document, $request->user());

        // Resolusi data pejabat tiap tahapan verifikasi pada siklus pengajuan aktif
        $v1Approval = $currentCycle->get(0);
        $v2Approval = $currentCycle->get(1);
        $v3Approval = $currentCycle->get(2);
        $v4Approval = $currentCycle->get(3);

        $v1User = $v1Approval?->approver ?? (! empty($document->data['verifikator_1_id']) ? User::find($document->data['verifikator_1_id']) : null);
        $v2User = $v2Approval?->approver ?? (! empty($document->data['verifikator_2_id']) ? User::find($document->data['verifikator_2_id']) : null);
        $v3User = $v3Approval?->approver ?? (! empty($document->data['verifikator_3_id']) ? User::find($document->data['verifikator_3_id']) : null);
        $v4User = $v4Approval?->approver ?? (! empty($document->data['verifikator_4_id']) ? User::find($document->data['verifikator_4_id']) : null);

        $sigV1 = ($v1Approval && ($v1Approval->action === Approval::APPROVED || $v1Approval->signature_path))
            ? $this->signatures->dataUri($v1Approval->signature_path ?: $v1User?->signature_path)
            : null;

        $sigV2 = ($v2Approval && ($v2Approval->action === Approval::APPROVED || $v2Approval->signature_path))
            ? $this->signatures->dataUri($v2Approval->signature_path ?: $v2User?->signature_path)
            : null;

        $sigV3 = ($v3Approval && ($v3Approval->action === Approval::APPROVED || $v3Approval->signature_path))
            ? $this->signatures->dataUri($v3Approval->signature_path ?: $v3User?->signature_path)
            : null;

        $sigV4 = ($v4Approval && ($v4Approval->action === Approval::APPROVED || $v4Approval->signature_path))
            ? $this->signatures->dataUri($v4Approval->signature_path ?: $v4User?->signature_path)
            : null;

        $tanggalSurat = Carbon::parse($document->data['tanggal_permohonan'] ?? $document->data['tanggal_serah_terima'] ?? $document->submitted_at ?? $document->created_at ?? now())
            ->locale('id')
            ->translatedFormat('d F Y');

        $requestedTemplate = $request->query('template', $document->data['template'] ?? null);
        $isManualMode = $requestedTemplate === 'manual'
            || ($document->data['metode_ttd'] ?? null) === 'manual'
            || $requestedTemplate === 'ho02_manual';

        if ($document->type === 'ho02' && $isManualMode) {
            $viewName = view()->exists('pdf.ho02_manual') ? 'pdf.ho02_manual' : 'pdf.ho02';
            $handoverSig = null;
        } elseif ($requestedTemplate && view()->exists("pdf.{$requestedTemplate}")) {
            $viewName = "pdf.{$requestedTemplate}";
            $handoverSig = $this->signatures->dataUri($document->handover_signature_path);
        } else {
            $viewName = view()->exists("pdf.{$document->type}") ? "pdf.{$document->type}" : 'pdf.document';
            $handoverSig = $this->signatures->dataUri($document->handover_signature_path);
        }

        $pdf = Pdf::loadView($viewName, [
            'doc' => $document,
            'def' => DocumentSchema::get($document->type),
            'items' => $items,
            'kaiLogo' => $kaiLogo,
            'approved' => $approved,
            'tanggalSurat' => $tanggalSurat,
            'v1User' => $v1User,
            'v2User' => $v2User,
            'v3User' => $v3User,
            'v4User' => $v4User,
            'v1Approval' => $v1Approval,
            'v2Approval' => $v2Approval,
            'v3Approval' => $v3Approval,
            'v4Approval' => $v4Approval,
            'sigV1' => $sigV1,
            'sigV2' => $sigV2,
            'sigV3' => $sigV3,
            'sigV4' => $sigV4,
            'requesterSig' => $this->signatures->dataUri($document->requester_signature_path ?: $document->requester?->signature_path),
            'handoverSig' => $handoverSig,
            'sigs' => $approved->mapWithKeys(fn ($a) => [
                $a->id => $this->signatures->dataUri($a->signature_path ?: $a->approver?->signature_path),
            ]),
        ])->setPaper('a4', 'portrait');

        $file = str_replace('/', '-', $document->number ?: ($document->type.'-'.$document->id)).'.pdf';

        return $request->boolean('inline') ? $pdf->stream($file) : $pdf->download($file);
    }

    /**
     * Pratinjau PDF dari template backend tanpa menyimpan ke database
     *
     * @tags Dokumen
     */
    public function previewPdf(Request $request)
    {
        $type = $request->validate([
            'type' => ['required', Rule::in(DocumentSchema::types())],
        ])['type'];

        $rawHeaderData = $request->input('data', []);
        $itemsInput = $request->input('items', []);

        [$data, $items] = $this->documents->prepare($type, $request->user(), $rawHeaderData, $itemsInput);

        $previewNomor = $data['nomor_referensi'] ?? $this->documents->generateNumber($type, $this->documents->resolveDocumentDate($type, $data));

        $doc = new Document([
            'tipe' => $type,
            'nomor' => $previewNomor,
            'pemohon_id' => $request->user()->id,
            'status' => Document::DRAFT,
            'data' => $data,
            'submitted_at' => now(),
            'created_at' => now(),
        ]);
        $doc->setRelation('requester', $request->user());
        $doc->setRelation('approvals', collect());

        $logoPath = public_path('images/kai_logo.png');
        $kaiLogo = (extension_loaded('gd') && file_exists($logoPath))
            ? 'data:image/png;base64,'.base64_encode(file_get_contents($logoPath))
            : null;

        $tanggalSurat = Carbon::parse($doc->data['tanggal_permohonan'] ?? $doc->data['tanggal_serah_terima'] ?? now())
            ->locale('id')
            ->translatedFormat('d F Y');

        $v1User = ! empty($doc->data['verifikator_1_id']) ? User::find($doc->data['verifikator_1_id']) : null;
        $v2User = ! empty($doc->data['verifikator_2_id']) ? User::find($doc->data['verifikator_2_id']) : null;
        $v3User = ! empty($doc->data['verifikator_3_id']) ? User::find($doc->data['verifikator_3_id']) : null;
        $v4User = ! empty($doc->data['verifikator_4_id']) ? User::find($doc->data['verifikator_4_id']) : null;

        $v1Approval = null;
        $v2Approval = null;
        $v3Approval = null;
        $v4Approval = null;

        $requestedTemplate = $request->input('template', $data['template'] ?? null);
        $isManualMode = $requestedTemplate === 'manual'
            || ($data['metode_ttd'] ?? null) === 'manual'
            || $requestedTemplate === 'ho02_manual';

        if ($type === 'ho02' && $isManualMode) {
            $viewName = view()->exists('pdf.ho02_manual') ? 'pdf.ho02_manual' : 'pdf.ho02';
        } elseif ($requestedTemplate && view()->exists("pdf.{$requestedTemplate}")) {
            $viewName = "pdf.{$requestedTemplate}";
        } else {
            $viewName = view()->exists("pdf.{$type}") ? "pdf.{$type}" : 'pdf.document';
        }

        $pdf = Pdf::loadView($viewName, [
            'doc' => $doc,
            'def' => DocumentSchema::get($type),
            'items' => $items,
            'kaiLogo' => $kaiLogo,
            'approved' => collect(),
            'tanggalSurat' => $tanggalSurat,
            'v1User' => $v1User,
            'v2User' => $v2User,
            'v3User' => $v3User,
            'v4User' => $v4User,
            'v1Approval' => $v1Approval,
            'v2Approval' => $v2Approval,
            'v3Approval' => $v3Approval,
            'v4Approval' => $v4Approval,
            'sigV1' => null,
            'sigV2' => null,
            'sigV3' => null,
            'sigV4' => null,
            'requesterSig' => $this->signatures->dataUri($request->user()->signature_path),
            'handoverSig' => null,
            'sigs' => collect(),
        ])->setPaper('a4', 'portrait');

        return $pdf->stream("pratinjau-{$type}.pdf");
    }

    /**
     * Daftar dokumen DSP-01 berstatus approved yang siap ditarik ke DSP-02 / DSP-03
     *
     * Mengembalikan daftar dokumen Permohonan Pemusnahan Aset (`dsp01`) yang sudah disetujui (`approved`)
     * beserta data prefill otomatis untuk formulir Berita Acara Pemusnahan (`dsp02`) dan
     * Form Penghapusan Aset TI (`dsp03`).
     *
     * @tags Dokumen
     */
    public function approvedDsp01(Request $request)
    {
        $user = $request->user();
        $targetType = $request->input('target_type');

        $docs = Document::with(['requester:id,nama,nip,jabatan_id,unit_kerja', 'items.asset'])
            ->where('type', 'dsp01')
            ->where('status', Document::APPROVED)
            ->when($request->q, function ($q, $s) {
                $q->where(function ($w) use ($s) {
                    $w->where('number', 'like', "%{$s}%")
                        ->orWhere('data->nama_pemohon', 'like', "%{$s}%")
                        ->orWhere('data->unit_kerja', 'like', "%{$s}%");
                });
            })
            ->latest('completed_at')
            ->latest('id')
            ->get();

        $results = $docs->map(function (Document $doc) use ($user, $targetType) {
            $dsp02 = $this->documents->pullFromDsp01($doc, 'dsp02', $user);
            $dsp03 = $this->documents->pullFromDsp01($doc, 'dsp03', $user);

            $row = [
                'id' => $doc->id,
                'parent_id' => $doc->id,
                'number' => $doc->number,
                'type' => $doc->type,
                'status' => $doc->status,
                'tanggal_permohonan' => $doc->data['tanggal_permohonan'] ?? null,
                'nama_pemohon' => $doc->data['nama_pemohon'] ?? $doc->requester?->name,
                'nip_pemohon' => $doc->data['nip_pemohon'] ?? $doc->requester?->nip,
                'unit_kerja' => $doc->data['unit_kerja'] ?? $doc->requester?->unit_kerja,
                'completed_at' => $doc->completed_at?->toISOString(),
                'items_count' => count($dsp02['items']),
                'dsp02_prefill' => [
                    'parent_id' => $doc->id,
                    'data' => $dsp02['data'],
                    'items' => $dsp02['items'],
                ],
                'dsp03_prefill' => [
                    'parent_id' => $doc->id,
                    'data' => $dsp03['data'],
                    'items' => $dsp03['items'],
                ],
            ];

            if (in_array($targetType, ['dsp02', 'dsp03'], true)) {
                $selected = $targetType === 'dsp02' ? $dsp02 : $dsp03;
                $row['target_type'] = $targetType;
                $row['data'] = $selected['data'];
                $row['items'] = $selected['items'];
            }

            return $row;
        })->values();

        return response()->json([
            'data' => $results,
        ]);
    }

    /**
     * Dapatkan nomor referensi otomatis berikutnya berdasarkan jenis dokumen, bulan, dan tahun.
     * Nomor urut otomatis kembali ke 1 setiap berganti bulan.
     *
     * @tags Dokumen
     */
    public function referenceNumber(Request $request)
    {
        $type = $request->validate([
            'type' => ['required', Rule::in(DocumentSchema::types())],
            'date' => ['nullable', 'date'],
        ])['type'];

        $date = $request->filled('date') ? Carbon::parse($request->input('date')) : now();
        $refNumber = $this->documents->generateNumber($type, $date);

        return response()->json([
            'type' => $type,
            'nomor_referensi' => $refNumber,
            'reference_number' => $refNumber,
            'number' => $refNumber,
            'month' => $date->month,
            'year' => $date->year,
        ]);
    }

    /**
     * Tarik data dari satu dokumen DSP-01 (approved) ke modul DSP-02 atau DSP-03
     *
     * Mengambil `data` header dan `items` yang sudah dipetakan dari dokumen DSP-01 berstatus `approved`
     * untuk langsung mengisi formulir DSP-02 atau DSP-03. Jika dikirim `create_draft=true` (atau `save=true`),
     * sistem sekaligus membuat dokumen draft baru (`dsp02` atau `dsp03`) yang terhubung lewat `parent_id`.
     *
     * @tags Dokumen
     */
    public function pullFromDsp01(Request $request, Document $document)
    {
        $targetType = strtolower((string) $request->input('target_type', $request->input('type', 'dsp02')));
        $overrideData = is_array($request->input('data')) ? $request->input('data') : [];
        $overrideItems = is_array($request->input('items')) ? $request->input('items') : [];

        if (! $request->filled('target_type') && ! $request->filled('type') && ! $request->boolean('create_draft') && ! $request->boolean('save')) {
            $dsp02 = $this->documents->pullFromDsp01($document, 'dsp02', $request->user(), $overrideData, $overrideItems);
            $dsp03 = $this->documents->pullFromDsp01($document, 'dsp03', $request->user(), $overrideData, $overrideItems);

            return response()->json([
                'parent_id' => $document->id,
                'source_document' => $dsp02['source_document'],
                'dsp02' => [
                    'parent_id' => $document->id,
                    'data' => $dsp02['data'],
                    'items' => $dsp02['items'],
                ],
                'dsp03' => [
                    'parent_id' => $document->id,
                    'data' => $dsp03['data'],
                    'items' => $dsp03['items'],
                ],
            ]);
        }

        $pulled = $this->documents->pullFromDsp01($document, $targetType, $request->user(), $overrideData, $overrideItems);

        if ($request->boolean('create_draft') || $request->boolean('save')) {
            $docNumber = $this->documents->generateNumber($targetType, $this->documents->resolveDocumentDate($targetType, $pulled['data']));
            $newDoc = Document::create([
                'type' => $targetType,
                'number' => $docNumber,
                'requester_id' => $request->user()->id,
                'parent_id' => $pulled['parent_id'],
                'status' => Document::DRAFT,
                'data' => $pulled['data'],
                'items' => $pulled['items'],
            ]);

            return response()->json([
                'message' => 'Draft dokumen berhasil dibuat dari DSP-01.',
                'parent_id' => $pulled['parent_id'],
                'source_document' => $pulled['source_document'],
                'document' => $this->documents->present($newDoc, $request->user()),
            ], 201);
        }

        return response()->json([
            'target_type' => $targetType,
            'parent_id' => $pulled['parent_id'],
            'source_document' => $pulled['source_document'],
            'data' => $pulled['data'],
            'items' => $pulled['items'],
        ]);
    }

    /**
     * Unduh template import dokumen (CSV) untuk dsp01, dsp02, dsp03, ho01, atau ho02
     *
     * @tags Dokumen
     */
    public function importTemplate(Request $request)
    {
        $type = $request->validate([
            'type' => ['required', Rule::in(DocumentSchema::types())],
        ])['type'];

        $def = $this->importer->templateDefinition($type);
        if ($request->input('format') === 'json') {
            return response()->json($def);
        }

        $csv = $this->importer->generateCsvTemplate($type);

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$def['filename'].'"',
        ]);
    }

    /**
     * Import dokumen / baris item untuk seluruh modul dokumen (dsp01, dsp02, dsp03, ho01, ho02)
     *
     * Menerima file `.csv`, `.xlsx`, `.json`, atau array `rows`.
     * - Jika `preview_only=true` (atau `save=false`), mengembalikan hasil bacaan `{type, data, items}` untuk mengisi form.
     * - Secara default (`save=true`), langsung menyimpan dokumen sebagai `draft` (atau langsung diajukan bila `submit=true`).
     *
     * @tags Dokumen
     */
    public function import(Request $request)
    {
        $validated = $request->validate([
            'type' => ['required', Rule::in(DocumentSchema::types())],
            'file' => ['nullable', 'file', 'max:10240'],
            'rows' => ['nullable', 'array'],
            'data' => ['nullable', 'array'],
            'parent_id' => ['nullable', 'integer', 'exists:dokumen,id'],
            'dsp01_id' => ['nullable', 'integer', 'exists:dokumen,id'],
            'preview_only' => ['sometimes', 'boolean'],
            'save' => ['sometimes', 'boolean'],
            'submit' => ['sometimes', 'boolean'],
            'approver_id' => ['nullable', 'integer', 'exists:users,id'],
            'approver_nip' => ['nullable', 'string', 'max:50'],
            'penyerah_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'penyerah_nip' => ['nullable', 'string', 'max:50'],
            'signature_pin' => ['nullable', 'string'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $type = $validated['type'];
        $rows = $this->importer->extractRows($request->file('file'), $request->input('rows'));
        $overrideData = is_array($request->input('data')) ? $request->input('data') : [];

        $parentId = $validated['parent_id'] ?? $validated['dsp01_id'] ?? null;
        if (in_array($type, ['dsp02', 'dsp03'], true) && $parentId) {
            $sourceDoc = Document::findOrFail((int) $parentId);
            $pulled = $this->documents->pullFromDsp01($sourceDoc, $type, $request->user(), $overrideData);
            $overrideData = $pulled['data'];
        }

        $mapped = $this->importer->mapDocumentPayload($type, $request->user(), $rows, $overrideData);

        $shouldSave = ! $request->boolean('preview_only') && $request->boolean('save', true);
        if (! $shouldSave) {
            return response()->json([
                'message' => 'File import berhasil dibaca.',
                'type' => $type,
                'parent_id' => $parentId,
                'total_rows' => count($mapped['items']),
                'data' => $mapped['data'],
                'items' => $mapped['items'],
            ]);
        }

        $validatedPayload = validator([
            'data' => $mapped['data'],
            'items' => $mapped['items'],
            'parent_id' => $parentId,
        ], DocumentSchema::rules($type))->validate();

        $docNumber = null;
        if (in_array($type, ['dsp02', 'dsp03'], true) && ! empty($parentId)) {
            $docNumber = $this->documents->generateNumber($type, $this->documents->resolveDocumentDate($type, $validatedPayload['data']));
        } else {
            $docNumber = $validatedPayload['data']['nomor_referensi'] ?? $this->documents->generateNumber($type, $this->documents->resolveDocumentDate($type, $validatedPayload['data']));
        }

        $doc = Document::create([
            'type' => $type,
            'number' => $docNumber,
            'requester_id' => $request->user()->id,
            'parent_id' => $parentId,
            'status' => Document::DRAFT,
            'data' => $validatedPayload['data'],
            'items' => $validatedPayload['items'],
        ]);

        if ($request->boolean('submit')) {
            $signerId = $validated['approver_id']
                ?? (! empty($validated['approver_nip'])
                    ? $this->workflow->resolveApproverNip($validated['approver_nip'], $request->user(), 'approver_nip', $type === 'ho02' ? 'penerima' : 'penyetuju')->id
                    : $this->workflow->resolveDefaultApproverId($doc));

            abort_unless((bool) $signerId, 422, 'Approver tujuan wajib dipilih.');

            $doc = match ($type) {
                'ho01' => $this->workflow->signHandover(
                    $doc,
                    $request->user(),
                    (int) ($validated['penyerah_user_id'] ?? $this->workflow->resolveHandoverParty($doc, $request->user(), null, $validated['penyerah_nip'] ?? null)->id),
                    (int) $signerId,
                    $validated['signature_pin'] ?? null
                ),
                'ho02' => $this->workflow->signUserHandover($doc, $request->user(), (int) $signerId, $validated['signature_pin'] ?? null),
                default => $this->workflow->submit($doc, $request->user(), (int) $signerId, $validated['note'] ?? null),
            };
        }

        return response()->json([
            'message' => 'Dokumen berhasil diimport.',
            'total_rows' => count($validatedPayload['items']),
            'document' => $this->documents->present($doc->load('approvals.approver:id,nama,jabatan_id'), $request->user()),
        ], 201);
    }
}
