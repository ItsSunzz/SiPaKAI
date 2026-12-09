<?php

namespace App\Services;

use App\Models\Approval;
use App\Models\Aset;
use App\Models\Document;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DocumentService
{
    public const MASK = '********';

    /**
     * Tarik data header dan items dari dokumen DSP-01 yang sudah berstatus approved
     * untuk digunakan pada pembuatan/pembaruan dokumen DSP-02 atau DSP-03.
     *
     * @param  array<string, mixed>  $overrideData
     * @param  array<int, array<string, mixed>>  $overrideItems
     * @return array{parent_id: int, source_document: array<string, mixed>, data: array<string, mixed>, items: array<int, array<string, mixed>>}
     */
    public function pullFromDsp01(
        Document $sourceDoc,
        string $targetType,
        ?User $actor = null,
        array $overrideData = [],
        array $overrideItems = []
    ): array {
        $targetType = strtolower(trim($targetType));
        if (! in_array($targetType, ['dsp02', 'dsp03'], true)) {
            throw ValidationException::withMessages([
                'target_type' => ['Penarikan dokumen DSP-01 hanya berlaku untuk modul DSP-02 atau DSP-03.'],
            ]);
        }

        if ($sourceDoc->type !== 'dsp01') {
            throw ValidationException::withMessages([
                'parent_id' => ['Dokumen sumber harus merupakan dokumen DSP-01 (Permohonan Pemusnahan Aset).'],
            ]);
        }

        if ($sourceDoc->status !== Document::APPROVED) {
            throw ValidationException::withMessages([
                'parent_id' => ['Dokumen DSP-01 yang ditarik harus sudah berstatus disetujui (approved).'],
            ]);
        }

        $sourceDoc->loadMissing(['requester', 'items.asset']);
        $sourceItems = app(DocumentItemService::class)->rows($sourceDoc, $actor);

        $assetsByCode = [];
        $assetsById = [];
        foreach ($sourceDoc->getRelation('items') as $itemRow) {
            if ($itemRow->asset) {
                $assetsById[$itemRow->asset->id] = $itemRow->asset;
                if ($itemRow->asset->kode_aset) {
                    $assetsByCode[$itemRow->asset->kode_aset] = $itemRow->asset;
                }
            }
        }

        $sourceUnit = $sourceDoc->data['unit_kerja']
            ?? $sourceDoc->data['lokasi']
            ?? $sourceDoc->requester?->unit_kerja
            ?? 'Unit Sistem Informasi';

        if ($targetType === 'dsp02') {
            $defaultData = [
                'nomor_referensi' => $sourceDoc->number,
                'business_area' => $sourceDoc->data['business_area'] ?? 'B060',
                'tanggal_pelaksanaan' => today()->toDateString(),
                'waktu_pelaksanaan' => now()->format('H:i'),
                'lokasi' => $sourceDoc->data['lokasi'] ?? $sourceUnit,
                'konfirmasi_backup' => true,
            ];

            $mappedItems = [];
            foreach ($sourceItems as $idx => $srcItem) {
                $overrideItem = $overrideItems[$idx] ?? [];
                $mappedItems[] = array_filter([
                    'asset_id' => $overrideItem['asset_id'] ?? $srcItem['asset_id'] ?? null,
                    'nama_aset' => $overrideItem['nama_aset'] ?? $srcItem['nama_aset'] ?? '',
                    'jenis_aset' => $overrideItem['jenis_aset'] ?? $srcItem['jenis_aset'] ?? 'Fisik',
                    'id_aset' => $overrideItem['id_aset'] ?? $srcItem['id_aset'] ?? '',
                    'metode_pemusnahan' => $overrideItem['metode_pemusnahan']
                        ?? $overrideData['metode_pemusnahan']
                        ?? 'Pemusnahan Fisik / Penghancuran',
                ], fn ($v) => $v !== null);
            }
        } else {
            $defaultData = [
                'nomor_referensi' => $sourceDoc->number,
                'tanggal' => today()->toDateString(),
                'nama_pelaksana' => $actor?->name ?? $sourceDoc->data['nama_pemohon'] ?? $sourceDoc->requester?->name ?? 'Pelaksana TI',
                'nipp_pelaksana' => $actor?->nip ?? $sourceDoc->data['nip_pemohon'] ?? $sourceDoc->requester?->nip ?? '-',
                'jabatan_pelaksana' => $actor?->jabatan ?? $sourceDoc->requester?->jabatan ?? 'Staff TI',
                'lokasi' => $sourceDoc->data['lokasi'] ?? $sourceUnit,
                'status_kondisi' => 'Dimusnahkan',
            ];

            $mappedItems = [];
            foreach ($sourceItems as $idx => $srcItem) {
                $overrideItem = $overrideItems[$idx] ?? [];
                $assetId = $overrideItem['asset_id'] ?? $srcItem['asset_id'] ?? null;
                $code = $overrideItem['no_inventaris'] ?? $srcItem['id_aset'] ?? null;

                /** @var Aset|null $linkedAsset */
                $linkedAsset = ($assetId && isset($assetsById[$assetId]))
                    ? $assetsById[$assetId]
                    : (($code && isset($assetsByCode[$code])) ? $assetsByCode[$code] : ($code ? Aset::where('kode_aset', $code)->first() : null));

                $mappedItems[] = [
                    'asset_id' => $assetId ?? $linkedAsset?->id,
                    'nama_barang' => $overrideItem['nama_barang'] ?? $srcItem['nama_aset'] ?? $linkedAsset?->nama ?? '',
                    'jumlah' => (int) ($overrideItem['jumlah'] ?? 1),
                    'serial_nomor' => $overrideItem['serial_nomor'] ?? $linkedAsset?->nomor_seri ?? null,
                    'no_inventaris' => $overrideItem['no_inventaris'] ?? $srcItem['id_aset'] ?? $linkedAsset?->kode_aset ?? null,
                    'lokasi_aset' => $overrideItem['lokasi_aset'] ?? $linkedAsset?->lokasi ?? $sourceUnit,
                    'keterangan' => $overrideItem['keterangan'] ?? $srcItem['alasan_pemusnahan'] ?? null,
                ];
            }
        }

        // Jika overrideItems mengirim lebih banyak baris atau kustom penuh dan sourceItems kosong
        if (empty($mappedItems) && ! empty($overrideItems)) {
            $mappedItems = array_values($overrideItems);
        }

        $cleanOverrideData = array_filter($overrideData, fn ($v) => $v !== null && $v !== '');
        $mergedData = array_replace_recursive($defaultData, $cleanOverrideData);

        if ($actor) {
            [$mergedData, $mappedItems] = $this->prepare($targetType, $actor, $mergedData, $mappedItems);
        }

        return [
            'parent_id' => $sourceDoc->id,
            'source_document' => [
                'id' => $sourceDoc->id,
                'type' => $sourceDoc->type,
                'number' => $sourceDoc->number,
                'status' => $sourceDoc->status,
                'tanggal_permohonan' => $sourceDoc->data['tanggal_permohonan'] ?? null,
                'nama_pemohon' => $sourceDoc->data['nama_pemohon'] ?? $sourceDoc->requester?->name,
                'nip_pemohon' => $sourceDoc->data['nip_pemohon'] ?? $sourceDoc->requester?->nip,
                'unit_kerja' => $sourceUnit,
                'completed_at' => $sourceDoc->completed_at?->toISOString(),
            ],
            'data' => $mergedData,
            'items' => $mappedItems,
        ];
    }

    /** Auto-fill data pemohon dari sesi login, pecah saksi, dan siapkan password BAST User untuk dienkripsi. */
    public function prepare(string $type, User $user, array $data, array $items): array
    {
        if ($type === 'dsp01') {
            $data['nama_pemohon'] = $data['nama_pemohon'] ?? $user->name;
            $data['nip_pemohon'] = $data['nip_pemohon'] ?? $user->nip;
            $data['unit_kerja'] = $data['unit_kerja'] ?? $user->unit_kerja;
        }

        $verifikators = array_values(array_filter([
            $data['verifikator_1_id'] ?? null,
            $data['verifikator_2_id'] ?? null,
            $data['verifikator_3_id'] ?? null,
            $data['verifikator_4_id'] ?? null,
        ]));
        if (! empty($verifikators)) {
            $chain = array_values(array_map('intval', $verifikators));
            $data['approval_chain'] = $chain;
            foreach ($chain as $idx => $vId) {
                $data['verifikator_'.($idx + 1).'_id'] = $vId;
            }
        } elseif (is_array($data['approval_chain'] ?? null)) {
            $chain = array_values(array_map('intval', array_filter($data['approval_chain'])));
            $data['approval_chain'] = $chain;
            foreach ($chain as $idx => $vId) {
                if ($idx < 4) {
                    $data['verifikator_'.($idx + 1).'_id'] = $vId;
                }
            }
        }

        if (in_array($type, ['ho01', 'ho02'], true)) {
            $data['penyerah'] = array_merge([
                'nama' => $user->name ?? $user->nama,
                'nipp' => $user->nip,
                'jabatan' => $user->jabatanRelasi?->nama ?? $user->jabatan,
                'tempat_kedudukan' => $user->unit_kerja,
                'personal_area' => $user->unit_kerja,
            ], array_filter($data['penyerah'] ?? []));
        }

        if ($type === 'ho02') {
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

        if ($type === 'dsp03') {
            $data['saksi'] = $this->parseWitnesses(
                $data['saksi'] ?? null,
                $data['saksi_1'] ?? $data['saksi1'] ?? null,
                $data['saksi_2'] ?? $data['saksi2'] ?? null,
            );
        }

        if ($type === 'dsp02') {
            if (blank($data['business_area'] ?? null)) {
                $data['business_area'] = 'B060';
            }
        }

        if (blank($data['nomor_referensi'] ?? null)) {
            $data['nomor_referensi'] = $this->generateNumber($type, $this->resolveDocumentDate($type, $data));
        }

        return [$data, array_values($items)];
    }

    /**
     * Normalisasi daftar saksi pada Form Penghapusan Aset TI (maksimal 2 saksi).
     * Tanda koma diikuti gelar akademik/profesi (mis. ", S.Kom.", ", S.T.") tetap menyatu
     * dengan nama saksi dan tidak dipecah menjadi baris saksi berikutnya.
     *
     * @return array<int, string>
     */
    public function parseWitnesses(mixed $raw, ?string $saksi1 = null, ?string $saksi2 = null): array
    {
        if (! blank($saksi1) || ! blank($saksi2)) {
            return array_values(array_filter(
                array_map(fn ($v) => trim((string) $v), [$saksi1, $saksi2]),
                fn (string $v) => $v !== ''
            ));
        }

        if (blank($raw)) {
            return [];
        }

        if (is_string($raw)) {
            $trimmed = trim($raw);
            if ($trimmed === '') {
                return [];
            }

            if (preg_match('/(?:^|\s)1[.)]\s*(.+?)\s+2[.)]\s*(.+)$/s', $trimmed, $m)) {
                return [
                    trim($m[1], " \t\n\r\0\x0B,;"),
                    trim($m[2], " \t\n\r\0\x0B,;"),
                ];
            }

            if (preg_match('/[\r\n;]/', $trimmed)) {
                $lines = preg_split('/[\r\n;]+/', $trimmed) ?: [];
                $cleaned = array_values(array_filter(array_map(
                    fn (string $line) => trim((string) preg_replace('/^\s*[12][.)]\s*/', '', $line)),
                    $lines
                ), fn (string $v) => $v !== ''));

                return array_slice($cleaned, 0, 2);
            }

            $parts = array_values(array_filter(array_map('trim', explode(',', $trimmed)), fn (string $v) => $v !== ''));
        } elseif (is_array($raw)) {
            $parts = [];
            foreach ($raw as $item) {
                if (! is_string($item) && ! is_numeric($item)) {
                    continue;
                }
                $itemStr = trim((string) $item);
                if ($itemStr !== '') {
                    $parts[] = $itemStr;
                }
            }
        } else {
            return [];
        }

        $witnesses = [];
        foreach ($parts as $part) {
            $cleanPart = trim((string) preg_replace('/^\s*[12][.)]\s*/', '', $part));
            if ($cleanPart === '') {
                continue;
            }

            if (! empty($witnesses) && ($this->isAcademicTitle($cleanPart) || count($witnesses) >= 2)) {
                $lastIndex = count($witnesses) - 1;
                $witnesses[$lastIndex] .= ', '.$cleanPart;
            } else {
                $witnesses[] = $cleanPart;
            }
        }

        return array_slice($witnesses, 0, 2);
    }

    /** Deteksi apakah segmen setelah tanda koma merupakan gelar akademik/vokasi/profesi. */
    private function isAcademicTitle(string $part): bool
    {
        $clean = trim($part);
        if ($clean === '') {
            return false;
        }

        $tokens = preg_split('/\s+/', $clean) ?: [];
        $knownDegreePattern = '/^(?:S\.?Kom|S\.?T|S\.?E|S\.?H|S\.?Pd|S\.?Si|S\.?Sos|S\.?Psi|S\.?AP|S\.?IP|S\.?M|S\.?Ak|S\.?I\.?Kom|S\.?Tr\.?[A-Za-z]+|S\.?ST|S\.?Hum|S\.?Ds|S\.?Ars|S\.?Stat|S\.?Kel|S\.?Pi|S\.?Pt|S\.?P|S\.?Hut|S\.?Ked|S\.?KG|S\.?Farm|M\.?Kom|M\.?T|M\.?M|M\.?Si|M\.?Sc|M\.?Pd|M\.?H|M\.?Ak|M\.?B\.?A|M\.?Eng|M\.?Cs|M\.?TI|M\.?A|M\.?Hum|M\.?Stat|A\.?Md(?:\.[A-Za-z]+)?|A\.?Ma|A\.?P|Ph\.?D|B\.?Sc|B\.?Eng|B\.?A|D\.?III|D\.?IV|D3|D4|S1|S2|S3|Ak|CA|CPA|PMP|QIA|CISA|CISSP|CCNA|CEH|Ners|Apt|Gr|Dr|Ir|Prof|Drs|Dra)\.?$/i';

        foreach ($tokens as $token) {
            $token = trim($token, ',;');
            if ($token === '') {
                continue;
            }

            $isTokenDegree = str_contains($token, '.')
                || (bool) preg_match('/^[A-Z]{2,6}$/', $token)
                || (bool) preg_match('/^[A-Z][A-Za-z]*[A-Z][A-Za-z]*$/', $token)
                || (bool) preg_match($knownDegreePattern, $token);

            if (! $isTokenDegree) {
                return false;
            }
        }

        return true;
    }

    /** Ambil informasi penolakan terakhir pada dokumen bila ada. */
    public function latestRejectionInfo(Document $doc): ?array
    {
        $doc->loadMissing('approvals.approver');

        /** @var Approval|null $lastRejection */
        $lastRejection = $doc->approvals
            ->where('action', Approval::REJECTED)
            ->sortByDesc('step')
            ->first();

        if (! $lastRejection) {
            return $doc->status === Document::REJECTED ? ($doc->data['last_rejection'] ?? null) : null;
        }

        return [
            'id' => $lastRejection->id,
            'step' => $lastRejection->step,
            'approver_id' => $lastRejection->approver_id,
            'approver_name' => $lastRejection->approver?->nama ?? $lastRejection->approver?->name,
            'approver_nip' => $lastRejection->approver?->nip,
            'note' => $lastRejection->note,
            'rejected_at' => $lastRejection->acted_at?->toISOString(),
        ];
    }

    /**
     * Susun tahapan verifikasi yang seragam untuk seluruh role verifikator.
     *
     * @return array<int, array<string, mixed>>
     */
    public function verificationSteps(Document $doc): array
    {
        $doc->loadMissing('approvals.approver');
        $cycleApprovals = $doc->currentCycleApprovals()->values();
        $chain = app(WorkflowService::class)->approvalChain($doc);

        $stageLabels = match ($doc->type) {
            'dsp01' => [
                1 => 'Atasan Pengguna Aset',
                2 => 'Pengelola Aset',
                3 => 'VP IT Operation / Pimpinan Unit Sistem Informasi Daerah',
            ],
            'dsp02' => [
                1 => 'Administrator',
                2 => 'Pengelola Aset',
                3 => 'Atasan Pengguna Aset',
                4 => 'VP IT Operation / Pimpinan Unit Sistem Informasi Daerah',
            ],
            'dsp03' => [
                1 => 'Disetujui',
                2 => 'Mengetahui',
            ],
            default => [],
        };

        $totalStages = max(count($chain), $cycleApprovals->count());
        if ($totalStages === 0) {
            return [];
        }

        $userIds = array_values(array_unique(array_filter(array_merge(
            $chain,
            $cycleApprovals->pluck('approver_id')->all()
        ))));
        $users = User::with('jabatanRelasi')->whereIn('id', $userIds)->get()->keyBy('id');

        $steps = [];
        for ($i = 0; $i < $totalStages; $i++) {
            $stepNum = $i + 1;
            /** @var Approval|null $approval */
            $approval = $cycleApprovals->get($i);
            $approverId = $approval?->approver_id ?? ($chain[$i] ?? null);
            /** @var User|null $approver */
            $approver = $approval?->approver ?? ($approverId ? $users->get((int) $approverId) : null);

            $status = $approval?->action ?? 'waiting';
            $isCurrent = $doc->status === Document::IN_REVIEW
                && $approval !== null
                && $approval->action === Approval::PENDING
                && (int) $doc->current_approver_id === (int) $approverId;

            $steps[] = [
                'step' => $stepNum,
                'label' => $stageLabels[$stepNum] ?? "Verifikator {$stepNum}",
                'approver_id' => $approverId ? (int) $approverId : null,
                'approver_name' => $approver?->nama ?? $approver?->name,
                'approver_nip' => $approver?->nip,
                'approver_jabatan' => $approver?->jabatan,
                'approver_role' => $approver?->role,
                'action' => $status,
                'status' => $status,
                'is_current' => $isCurrent,
                'note' => $approval?->note,
                'acted_at' => $approval?->acted_at?->toISOString(),
            ];
        }

        return $steps;
    }

    /** Tambahkan atribut standar revisi & tahapan verifikasi pada model Document untuk list/inbox. */
    public function enrichDocument(Document $doc, User $viewer): Document
    {
        $rejection = $this->latestRejectionInfo($doc);
        $revisionCount = (int) ($doc->data['revisi_ke'] ?? 0);
        $steps = $this->verificationSteps($doc);
        $currentStep = collect($steps)->firstWhere('is_current', true)['step'] ?? null;
        $hasUserApproved = $doc->currentCycleApprovals()
            ->where('approver_id', $viewer->id)
            ->where('action', Approval::APPROVED)
            ->isNotEmpty();

        $doc->setAttribute('can_revise', $doc->status === Document::REJECTED && (int) $doc->requester_id === (int) $viewer->id);
        $doc->setAttribute('can_verify', $doc->status === Document::IN_REVIEW && (int) $doc->current_approver_id === (int) $viewer->id);
        $doc->setAttribute('has_user_approved', $hasUserApproved);
        $doc->setAttribute('hasUserApproved', $hasUserApproved);
        $doc->setAttribute('is_revised', $revisionCount > 0);
        $doc->setAttribute('revision_count', $revisionCount);
        $doc->setAttribute('revision_note', $doc->data['catatan_revisi'] ?? null);
        $doc->setAttribute('rejection_note', $rejection['note'] ?? null);
        $doc->setAttribute('rejection_info', $rejection);
        $doc->setAttribute('revision_history', $doc->data['riwayat_revisi'] ?? []);
        $doc->setAttribute('current_step', $currentStep);
        $doc->setAttribute('total_steps', count($steps));
        $doc->setAttribute('verification_steps', $steps);

        return $doc;
    }

    /** Bentuk respons; password BAST User terlihat oleh pengguna yang berhak melihat dokumen. */
    public function present(Document $doc, User $viewer): array
    {
        $this->enrichDocument($doc, $viewer);

        $arr = $doc->toArray();
        $arr['items'] = app(DocumentItemService::class)->rows($doc, $viewer);
        $arr['type_title'] = DocumentSchema::get($doc->type)['title'];

        if ($doc->parent_id) {
            $doc->loadMissing('parent:id,tipe,nomor,status,data,completed_at');
            if ($doc->parent) {
                $arr['parent_document'] = [
                    'id' => $doc->parent->id,
                    'type' => $doc->parent->type,
                    'number' => $doc->parent->number,
                    'status' => $doc->parent->status,
                    'tanggal_permohonan' => $doc->parent->data['tanggal_permohonan'] ?? null,
                    'nama_pemohon' => $doc->parent->data['nama_pemohon'] ?? null,
                    'unit_kerja' => $doc->parent->data['unit_kerja'] ?? null,
                    'completed_at' => $doc->parent->completed_at?->toISOString(),
                ];
            }
        }

        return $arr;
    }

    /**
     * Tentukan tanggal referensi dokumen dari field data atau tanggal sistem.
     */
    public function resolveDocumentDate(string $type, array $data = [], ?Document $doc = null): Carbon
    {
        $rawDate = match ($type) {
            'dsp01' => $data['tanggal_permohonan'] ?? $doc?->data['tanggal_permohonan'] ?? null,
            'dsp02' => $data['tanggal_pelaksanaan'] ?? $doc?->data['tanggal_pelaksanaan'] ?? null,
            'dsp03' => $data['tanggal'] ?? $doc?->data['tanggal'] ?? null,
            'ho01' => $data['tanggal_serah_terima'] ?? $doc?->data['tanggal_serah_terima'] ?? null,
            'ho02' => $data['masa_aktif_mulai'] ?? $doc?->data['masa_aktif_mulai'] ?? null,
            default => null,
        };

        if ($rawDate) {
            try {
                return Carbon::parse($rawDate);
            } catch (\Throwable) {
                // fallback jika format tidak standar
            }
        }

        if ($doc?->submitted_at) {
            return Carbon::parse($doc->submitted_at);
        }

        if ($doc?->created_at) {
            return Carbon::parse($doc->created_at);
        }

        return now();
    }

    /**
     * Nomor dokumen / Nomor referensi berurutan berdasarkan bulan dan tahun:
     * 0001/01/2026, 0002/01/2026, dst. (tanpa prefix PMH/BAP/PNH/BST/BSU).
     * Jika berganti bulan, nomor urut otomatis kembali ke 1 (misal 0001/02/2026).
     */
    public function generateNumber(Document|string|null $typeOrDoc = null, ?\DateTimeInterface $date = null): string
    {
        $type = $typeOrDoc instanceof Document ? $typeOrDoc->type : ($typeOrDoc ?? 'dsp01');
        $doc = $typeOrDoc instanceof Document ? $typeOrDoc : null;

        $resolvedDate = $date ? Carbon::parse($date) : $this->resolveDocumentDate($type, $doc?->data ?? [], $doc);

        return DB::transaction(function () use ($resolvedDate, $doc) {
            $year = $resolvedDate->year;
            $month = $resolvedDate->month;
            $monthStr = sprintf('%02d', $month);

            $pattern = sprintf('#^(?:[A-Z0-9_-]+/)?(\d+)/%02d/%d$#', $month, $year);

            if ($doc?->exists && ! empty($doc->nomor) && preg_match($pattern, $doc->nomor)) {
                return $doc->nomor;
            }

            $existing = Document::withTrashed()
                ->when($doc?->exists, fn ($q) => $q->where('id', '!=', $doc->id))
                ->where(function ($q) use ($monthStr, $year, $month) {
                    $q->where('nomor', 'like', "%/{$monthStr}/{$year}")
                        ->orWhere('data->nomor_referensi', 'like', "%/{$monthStr}/{$year}")
                        ->orWhere(function ($sub) use ($year, $month) {
                            $sub->where(function ($w) use ($year, $month) {
                                $w->whereYear('submitted_at', $year)->whereMonth('submitted_at', $month);
                            })->orWhere(function ($w) use ($year, $month) {
                                $w->whereYear('created_at', $year)->whereMonth('created_at', $month);
                            });
                        });
                })
                ->lockForUpdate()
                ->get(['nomor', 'data']);

            $maxSeq = 0;
            foreach ($existing as $item) {
                if (! empty($item->nomor) && preg_match($pattern, $item->nomor, $m)) {
                    $maxSeq = max($maxSeq, (int) $m[1]);
                }
                $ref = $item->data['nomor_referensi'] ?? null;
                if (! empty($ref) && preg_match($pattern, $ref, $m)) {
                    $maxSeq = max($maxSeq, (int) $m[1]);
                }
            }

            $nextSeq = $maxSeq + 1;

            return sprintf('%04d/%02d/%d', $nextSeq, $month, $year);
        });
    }
}
