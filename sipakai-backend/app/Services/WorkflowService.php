<?php

namespace App\Services;

use App\Models\Approval;
use App\Models\Document;
use App\Models\User;
use App\Notifications\DocumentNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * WF-01 Flexible Routing Approval (berantai) + WF-02 AutoAttach Digital Signature.
 */
class WorkflowService
{
    public function __construct(
        private DocumentService $documents,
        private SignatureService $signatures,
        private AssetLifecycleService $assets,
    ) {}

    /**
     * Urutan verifikator yang dipilih pemohon (Verifikator 1..4 / approval_chain).
     * Seluruh role verifikator mengikuti urutan tahapan ini secara seragam.
     *
     * @return array<int, int>
     */
    public function approvalChain(Document $doc): array
    {
        $data = $doc->data ?? [];
        $chain = array_values(array_filter([
            $data['verifikator_1_id'] ?? null,
            $data['verifikator_2_id'] ?? null,
            $data['verifikator_3_id'] ?? null,
            $data['verifikator_4_id'] ?? null,
        ]));

        if (empty($chain) && is_array($data['approval_chain'] ?? null)) {
            $chain = array_values(array_filter($data['approval_chain']));
        }

        return array_values(array_map('intval', $chain));
    }

    /** Cari approver tahap pertama default (Verifikator 1) dari konfigurasi dokumen atau riwayat persetujuan. */
    public function resolveDefaultApproverId(Document $doc): ?int
    {
        $chain = $this->approvalChain($doc);
        if (! empty($chain)) {
            return $chain[0];
        }

        $firstStepApprover = $doc->approvals()->orderBy('step')->value('penyetuju_id');
        if ($firstStepApprover) {
            return (int) $firstStepApprover;
        }

        $lastHistory = collect($doc->data['riwayat_revisi'] ?? [])->last();
        $firstOldApprover = $lastHistory['persetujuan_sebelumnya'][0]['approver_id'] ?? null;

        return $firstOldApprover ? (int) $firstOldApprover : null;
    }

    /** Ajukan dokumen (draft / ditolak -> in_review) ke approver pilihan pembuat. */
    public function submit(Document $doc, User $requester, int $approverId, ?string $note = null, ?string $signaturePin = null): Document
    {
        if ($doc->requester_id !== $requester->id) {
            abort(403, 'Hanya pembuat dokumen yang dapat mengajukan.');
        }

        if (! in_array($doc->status, [Document::DRAFT, Document::REJECTED], true)) {
            abort(422, 'Dokumen sudah diajukan dan tidak dapat diajukan ulang.');
        }

        $isRevision = $doc->status === Document::REJECTED;

        // Pastikan pengajuan baru maupun pengajuan ulang selalu dimulai dari tahap paling awal (Verifikator 1) bila alur ditentukan.
        if (! in_array($doc->type, ['ho01', 'ho02'], true)) {
            $chainFirstApprover = $this->resolveDefaultApproverId($doc);
            if ($chainFirstApprover) {
                $approverId = $chainFirstApprover;
            }
        }

        $this->assets->assertAvailable($doc);
        if ($doc->type === 'ho02') {
            if (! $this->signatures->exists($requester->signature_path)) {
                throw ValidationException::withMessages(['signature_pin' => 'Penyerah harus mengunggah tanda tangan digital terlebih dahulu.']);
            }
            if (! $this->signatures->verifyPin($requester, $signaturePin)) {
                throw ValidationException::withMessages(['signature_pin' => 'PIN tanda tangan penyerah salah.']);
            }
        }
        $approver = $this->resolveApprover($approverId, $requester);

        return DB::transaction(function () use ($doc, $requester, $approver, $note, $isRevision) {
            $data = $doc->data ?? [];
            $effectiveNote = $note ?? ($data['catatan_revisi'] ?? null);

            if (empty($this->approvalChain($doc)) && ! in_array($doc->type, ['ho01', 'ho02'], true)) {
                $data['verifikator_1_id'] = $approver->id;
                $data['approval_chain'] = [$approver->id];
            }

            if ($isRevision) {
                $rejection = $this->documents->latestRejectionInfo($doc);
                $revisiKe = ((int) ($data['revisi_ke'] ?? 0)) + 1;
                $nowIso = now()->toISOString();

                $previousApprovals = $doc->approvals()
                    ->with('approver:id,nama,nip,jabatan_id')
                    ->orderBy('step')
                    ->get()
                    ->map(fn ($a) => [
                        'step' => $a->step,
                        'approver_id' => $a->approver_id,
                        'approver_name' => $a->approver?->nama ?? $a->approver?->name,
                        'action' => $a->action,
                        'note' => $a->note,
                        'acted_at' => $a->acted_at?->toISOString(),
                    ])
                    ->values()
                    ->all();

                $riwayat = is_array($data['riwayat_revisi'] ?? null) ? $data['riwayat_revisi'] : [];
                $riwayat[] = [
                    'revisi_ke' => $revisiKe,
                    'ditolak_oleh_id' => $rejection['approver_id'] ?? null,
                    'ditolak_oleh_nama' => $rejection['approver_name'] ?? null,
                    'catatan_penolakan' => $rejection['note'] ?? null,
                    'ditolak_pada' => $rejection['rejected_at'] ?? null,
                    'catatan_revisi' => $effectiveNote,
                    'direvisi_pada' => $nowIso,
                    'persetujuan_sebelumnya' => $previousApprovals,
                ];

                $data['revisi_ke'] = $revisiKe;
                $data['catatan_revisi'] = $effectiveNote;
                $data['revised_at'] = $nowIso;
                $data['last_rejection'] = $rejection;
                $data['riwayat_revisi'] = $riwayat;

                // Reset alur verifikasi dari tahap awal (step 1) setelah revisi diajukan ulang.
                $doc->approvals()->delete();
                $doc->unsetRelation('approvals');
            }

            $doc->number ??= $this->documents->generateNumber($doc);
            $doc->fill([
                'status' => Document::IN_REVIEW,
                'current_approver_id' => $approver->id,
                'data' => $data,
                'submitted_at' => $doc->submitted_at ?? now(),
                'completed_at' => null,
                // TTD pemohon ikut ditempel bila sudah diunggah.
                'requester_signature_path' => $requester->signature_path,
            ])->save();

            $this->addPending($doc, $approver->id, $effectiveNote);

            $refreshedDoc = $doc->refresh();

            $docType = $refreshedDoc->type ?? $refreshedDoc->tipe;
            $docTypeTitle = DocumentSchema::all()[$docType]['title'] ?? strtoupper((string) $docType);
            $docNumber = $refreshedDoc->number ?? $refreshedDoc->nomor;

            ActivityLogger::record('document.submit', $refreshedDoc, [], [
                'nomor' => $docNumber,
                'tipe' => $docType,
                'keterangan' => "Pengajuan formulir {$docTypeTitle}",
                'approver' => $approver->nama,
            ], $requester->id);

            // Kirim notifikasi ke pejabat/approver yang ditugaskan
            $approver->notify(new DocumentNotification(
                document: $refreshedDoc,
                title: 'Menunggu Persetujuan Anda',
                message: "Dokumen {$docNumber} ({$docTypeTitle}) telah diajukan oleh {$requester->nama} dan menunggu persetujuan Anda.",
                actionType: 'need_approval',
                actorName: $requester->nama,
                extra: [
                    'category_label' => $docTypeTitle,
                    'note' => $note,
                ]
            ));

            return $refreshedDoc;
        });
    }

    public function resolveApproverNip(string $nip, User $from, string $field = 'approver_nip', string $label = 'penerima'): User
    {
        $user = User::where('is_active', true)->where('nip', $nip)->first();

        if (! $user || $user->id === $from->id) {
            throw ValidationException::withMessages([$field => "NIPP {$label} tidak valid."]);
        }

        return $user;
    }

    public function resolveHandoverParty(Document $doc, User $requester, ?int $signerId = null, ?string $signerNip = null): User
    {
        if ($signerId) {
            $user = User::where('is_active', true)->find($signerId);
            if ($user && $user->id !== $requester->id) {
                return $user;
            }
        }

        $nip = $signerNip
            ?? $doc->data['penerima']['nipp']
            ?? $doc->data['penerima']['nipp_identitas']
            ?? null;

        if ($nip === $requester->nip && ! empty($doc->data['penyerah']['nipp'])) {
            $nip = $doc->data['penyerah']['nipp'];
        }

        if ($nip) {
            $user = User::where('is_active', true)->where('nip', $nip)->first();
            if ($user && $user->id !== $requester->id) {
                return $user;
            }
        }

        throw ValidationException::withMessages([
            'penyerah_user_id' => 'Pihak kedua serah terima dengan NIPP tersebut belum terdaftar sebagai user aktif di sistem.',
        ]);
    }

    public function signUserHandover(Document $doc, User $requester, int $signerId, ?string $pin): Document
    {
        abort_unless($doc->type === 'ho02', 422, 'Tanda tangan langsung hanya berlaku untuk BAST User.');
        abort_unless($doc->requester_id === $requester->id, 403, 'Hanya pembuat dokumen yang dapat menandatangani.');
        abort_unless(in_array($doc->status, [Document::DRAFT, Document::REJECTED], true), 422, 'BAST User sudah dikirim atau selesai.');

        $signer = User::where('is_active', true)->find($signerId);
        if (! $signer || $signer->id === $requester->id) {
            throw ValidationException::withMessages(['approver_nip' => 'Pihak penerima harus merupakan user aktif selain pembuat.']);
        }
        if (! $this->signatures->exists($requester->signature_path)) {
            throw ValidationException::withMessages(['signature_pin' => 'Penyerah harus mengunggah tanda tangan digital terlebih dahulu.']);
        }
        if (! $this->signatures->verifyPin($requester, $pin)) {
            throw ValidationException::withMessages(['signature_pin' => 'PIN tanda tangan penyerah salah.']);
        }

        return DB::transaction(function () use ($doc, $requester, $signer) {
            $doc->number ??= $this->documents->generateNumber($doc);
            $doc->fill([
                'status' => Document::IN_REVIEW,
                'penandatangan_id' => $signer->id,
                'current_approver_id' => null,
                'submitted_at' => $doc->submitted_at ?? now(),
                'completed_at' => null,
                'requester_signature_path' => $requester->signature_path,
            ])->save();

            return $doc->refresh();
        });
    }

    public function signHandover(Document $doc, User $requester, int $signerId, int $approverId, ?string $pin): Document
    {
        abort_unless($doc->type === 'ho01', 422, 'Tanda tangan langsung hanya berlaku untuk BAST Barang.');
        abort_unless($doc->requester_id === $requester->id, 403, 'Hanya pembuat dokumen yang dapat menandatangani.');
        abort_unless(in_array($doc->status, [Document::DRAFT, Document::REJECTED], true), 422, 'BAST Barang sudah dikirim atau selesai.');

        $signer = User::where('is_active', true)->find($signerId);
        if (! $signer || $signer->id === $requester->id) {
            throw ValidationException::withMessages(['penyerah_user_id' => 'Pihak penyerah harus merupakan user aktif selain pembuat.']);
        }
        $approver = $this->resolveApprover($approverId, $requester);
        if (! $this->signatures->exists($requester->signature_path)) {
            throw ValidationException::withMessages(['signature_pin' => 'Pembuat harus mengunggah tanda tangan digital terlebih dahulu.']);
        }
        if (! $this->signatures->verifyPin($requester, $pin)) {
            throw ValidationException::withMessages(['signature_pin' => 'PIN tanda tangan pembuat salah.']);
        }
        $this->assets->assertAvailable($doc);

        return DB::transaction(function () use ($doc, $requester, $signer, $approver) {
            $doc->number ??= $this->documents->generateNumber($doc);
            $doc->fill([
                'status' => Document::IN_REVIEW,
                'penandatangan_id' => $signer->id,
                'current_approver_id' => $approver->id,
                'submitted_at' => $doc->submitted_at ?? now(),
                'completed_at' => null,
                'requester_signature_path' => $requester->signature_path,
            ])->save();

            return $doc->refresh();
        });
    }

    public function signHandoverAsParty(Document $doc, User $signer, ?string $pin): Document
    {
        abort_unless(in_array($doc->type, ['ho01', 'ho02'], true), 422, 'Tanda tangan langsung tidak berlaku untuk jenis dokumen ini.');
        abort_unless($doc->status === Document::IN_REVIEW && $doc->penandatangan_id === $signer->id, 403, 'Dokumen tidak menunggu tanda tangan Anda.');

        if (! $this->signatures->exists($signer->signature_path)) {
            throw ValidationException::withMessages(['signature_pin' => 'Unggah tanda tangan digital terlebih dahulu.']);
        }
        if (! $this->signatures->verifyPin($signer, $pin)) {
            throw ValidationException::withMessages(['signature_pin' => 'PIN tanda tangan salah.']);
        }

        return DB::transaction(function () use ($doc, $signer) {
            $doc->fill([
                'status' => $doc->type === 'ho02' ? Document::APPROVED : Document::IN_REVIEW,
                'penandatangan_id' => null,
                'handover_signature_path' => $signer->signature_path,
                'completed_at' => $doc->type === 'ho02' ? now() : null,
            ])->save();

            $approver = null;
            if ($doc->type === 'ho01') {
                $approverId = (int) $doc->current_approver_id;
                $this->addPending($doc, $approverId);
                $approver = User::find($approverId);
            }

            $refreshedDoc = $doc->refresh();
            $requester = $refreshedDoc->requester;

            $docType = $refreshedDoc->type ?? $refreshedDoc->tipe;
            $docTypeTitle = DocumentSchema::all()[$docType]['title'] ?? strtoupper((string) $docType);
            $docNumber = $refreshedDoc->number ?? $refreshedDoc->nomor;

            if ($approver) {
                ActivityLogger::record('document.submit', $refreshedDoc, [], [
                    'nomor' => $docNumber,
                    'tipe' => $docType,
                    'keterangan' => "Pengajuan formulir {$docTypeTitle}",
                    'approver' => $approver->nama,
                ], $requester?->id);

                // Kirim notifikasi ke pejabat/approver yang ditugaskan
                $approver->notify(new DocumentNotification(
                    document: $refreshedDoc,
                    title: 'Menunggu Persetujuan Anda',
                    message: "Dokumen {$docNumber} ({$docTypeTitle}) telah ditandatangani oleh {$signer->nama} dan menunggu persetujuan Anda.",
                    actionType: 'need_approval',
                    actorName: $signer->nama,
                    extra: [
                        'category_label' => $docTypeTitle,
                    ]
                ));
            }

            return $refreshedDoc;
        });
    }

    /**
     * Aksi approver: approve | reject | forward.
     * approve + next_approver_id = berantai; approve tanpa next = final.
     */
    public function act(Document $doc, User $actor, string $action, ?string $note, ?int $nextApproverId, ?string $pin): Document
    {
        if ($doc->status !== Document::IN_REVIEW || $doc->current_approver_id !== $actor->id) {
            abort(403, 'Dokumen ini tidak sedang menunggu tindakan Anda.');
        }

        if ($doc->type === 'ho01' && ($action === 'forward' || $nextApproverId !== null)) {
            throw ValidationException::withMessages([
                'next_approver_id' => 'HO-01 hanya memiliki satu tahap otorisasi antara pihak yang menyerahkan dan pihak yang menerima.',
            ]);
        }

        $pending = $doc->approvals()->where('approver_id', $actor->id)->where('action', Approval::PENDING)->latest('step')->firstOrFail();

        return DB::transaction(function () use ($doc, $actor, $action, $note, $nextApproverId, $pin, $pending) {
            $docType = $doc->type ?? $doc->tipe;
            $docTypeTitle = DocumentSchema::all()[$docType]['title'] ?? strtoupper((string) $docType);
            $docNumber = $doc->number ?? $doc->nomor;
            $requester = $doc->requester;

            switch ($action) {
                case 'approve':
                    if (! $this->signatures->exists($actor->signature_path)) {
                        throw ValidationException::withMessages(['action' => 'Unggah tanda tangan digital di profil sebelum menyetujui.']);
                    }
                    if (! $this->signatures->verifyPin($actor, $pin)) {
                        throw ValidationException::withMessages(['pin' => 'PIN/password validasi tanda tangan salah.']);
                    }

                    // WF-02: snapshot TTD user ke baris approval (dipakai saat cetak PDF).
                    $pending->update([
                        'action' => Approval::APPROVED, 'note' => $note,
                        'signature_path' => $actor->signature_path, 'acted_at' => now(),
                    ]);

                    $hasConfiguredChain = $doc->type !== 'ho01' && ! empty($this->approvalChain($doc));
                    if ($hasConfiguredChain && ! $nextApproverId) {
                        $nextApproverId = $this->nextChainApproverId($doc);
                    }

                    if ($nextApproverId) {
                        $next = $this->resolveApprover($nextApproverId, $actor, $hasConfiguredChain);
                        $doc->update(['current_approver_id' => $next->id]);
                        $this->addPending($doc, $next->id);

                        ActivityLogger::record('document.approve', $doc, [], [
                            'nomor' => $docNumber,
                            'tipe' => $docType,
                            'tahap' => $pending->step,
                            'keterangan' => "Disetujui tahap {$pending->step} dan diteruskan ke {$next->nama}",
                            'note' => $note,
                        ], $actor->id);

                        // Notifikasi ke Approver berikutnya
                        $next->notify(new DocumentNotification(
                            document: $doc,
                            title: 'Menunggu Persetujuan Anda',
                            message: "Dokumen {$docNumber} ({$docTypeTitle}) telah disetujui oleh {$actor->nama} dan kini menunggu persetujuan Anda.",
                            actionType: 'need_approval',
                            actorName: $actor->nama,
                            extra: [
                                'category_label' => $docTypeTitle,
                                'note' => $note,
                            ]
                        ));

                        // Notifikasi ke Pembuat/Pengaju Dokumen
                        if ($requester && $requester->id !== $actor->id) {
                            $requester->notify(new DocumentNotification(
                                document: $doc,
                                title: 'Dokumen Disetujui Tahap '.$pending->step,
                                message: "Dokumen {$docNumber} disetujui oleh {$actor->nama} dan diteruskan ke {$next->nama}.",
                                actionType: 'approved',
                                actorName: $actor->nama,
                                extra: [
                                    'category_label' => $docTypeTitle,
                                    'next_approver_name' => $next->nama,
                                    'note' => $note,
                                ]
                            ));
                        }
                    } else {
                        $doc->update(['status' => Document::APPROVED, 'current_approver_id' => null, 'completed_at' => now()]);
                        $this->assets->applyApproval($doc->fresh());

                        ActivityLogger::record('document.approve_final', $doc, [], [
                            'nomor' => $docNumber,
                            'tipe' => $docType,
                            'tahap' => $pending->step,
                            'keterangan' => "Disetujui sepenuhnya (final) oleh {$actor->nama}",
                            'note' => $note,
                        ], $actor->id);

                        // Notifikasi Final ke Pembuat/Pengaju Dokumen
                        if ($requester) {
                            $requester->notify(new DocumentNotification(
                                document: $doc,
                                title: 'Dokumen Telah Disetujui (Selesai)',
                                message: "Selamat! Dokumen {$docNumber} ({$docTypeTitle}) telah disetujui sepenuhnya oleh {$actor->nama}.",
                                actionType: 'completed',
                                actorName: $actor->nama,
                                extra: [
                                    'category_label' => $docTypeTitle,
                                    'note' => $note,
                                ]
                            ));
                        }
                    }
                    break;

                case 'reject':
                    if (blank($note)) {
                        throw ValidationException::withMessages(['note' => 'Catatan wajib diisi saat menolak.']);
                    }
                    $pending->update(['action' => Approval::REJECTED, 'note' => $note, 'acted_at' => now()]);
                    $doc->update(['status' => Document::REJECTED, 'current_approver_id' => null]);

                    ActivityLogger::record('document.reject', $doc, [], [
                        'nomor' => $docNumber,
                        'tipe' => $docType,
                        'keterangan' => "Penolakan berkas {$docTypeTitle}",
                        'note' => $note,
                    ], $actor->id);

                    // Notifikasi Penolakan ke Pengaju Dokumen
                    if ($requester) {
                        $requester->notify(new DocumentNotification(
                            document: $doc,
                            title: 'Dokumen Ditolak',
                            message: "Dokumen {$docNumber} ({$docTypeTitle}) ditolak oleh {$actor->nama}. Catatan: {$note}",
                            actionType: 'rejected',
                            actorName: $actor->nama,
                            extra: [
                                'category_label' => $docTypeTitle,
                                'note' => $note,
                            ]
                        ));
                    }
                    break;

                case 'forward':
                    if (! $nextApproverId) {
                        throw ValidationException::withMessages(['next_approver_id' => 'Pilih approver tujuan untuk meneruskan.']);
                    }
                    $next = $this->resolveApprover($nextApproverId, $actor);
                    $pending->update(['action' => Approval::FORWARDED, 'note' => $note, 'acted_at' => now()]);
                    $doc->update(['current_approver_id' => $next->id]);
                    $this->addPending($doc, $next->id);

                    // Notifikasi ke Pejabat yang menerima Forward
                    $next->notify(new DocumentNotification(
                        document: $doc,
                        title: 'Dokumen Diteruskan Kepada Anda',
                        message: "Dokumen {$docNumber} ({$docTypeTitle}) diteruskan kepada Anda oleh {$actor->nama}.",
                        actionType: 'need_approval',
                        actorName: $actor->nama,
                        extra: [
                            'category_label' => $docTypeTitle,
                            'note' => $note,
                        ]
                    ));

                    // Notifikasi ke Pengaju Dokumen
                    if ($requester && $requester->id !== $actor->id) {
                        $requester->notify(new DocumentNotification(
                            document: $doc,
                            title: 'Dokumen Diteruskan',
                            message: "Dokumen {$docNumber} diteruskan oleh {$actor->nama} ke {$next->nama}.",
                            actionType: 'forwarded',
                            actorName: $actor->nama,
                            extra: [
                                'category_label' => $docTypeTitle,
                                'next_approver_name' => $next->nama,
                                'note' => $note,
                            ]
                        ));
                    }
                    break;
            }

            return $doc->refresh();
        });
    }

    /**
     * Tentukan verifikator berikutnya berdasarkan urutan tahapan pada siklus pengajuan aktif.
     */
    private function nextChainApproverId(Document $doc): ?int
    {
        $chain = $this->approvalChain($doc);
        if (empty($chain)) {
            return null;
        }

        $doc->unsetRelation('approvals');
        $approvedInCycle = $doc->currentCycleApprovals()
            ->where('action', Approval::APPROVED)
            ->count();

        return $chain[$approvedInCycle] ?? null;
    }

    private function resolveApprover(int $id, User $from, bool $allowSameActor = false): User
    {
        $user = User::where('is_active', true)->find($id);

        if (! $user || (! $allowSameActor && $user->id === $from->id)) {
            throw ValidationException::withMessages(['approver_id' => 'Approver tujuan tidak valid.']);
        }

        return $user;
    }

    private function addPending(Document $doc, int $approverId, ?string $note = null): void
    {
        $doc->approvals()->create([
            'step' => ((int) $doc->approvals()->max('step')) + 1,
            'approver_id' => $approverId,
            'action' => Approval::PENDING,
            'note' => $note,
        ]);
    }
}
