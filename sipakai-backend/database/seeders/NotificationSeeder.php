<?php

namespace Database\Seeders;

use App\Models\Dokumen;
use App\Models\User;
use App\Notifications\DocumentNotification;
use App\Services\DocumentSchema;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class NotificationSeeder extends Seeder
{
    public function run(): void
    {
        // Berikan notifikasi untuk dokumen yang sedang in_review kepada approver-nya
        $inReviewDocs = Dokumen::where('status', 'in_review')
            ->whereNotNull('penyetuju_id')
            ->get();

        foreach ($inReviewDocs as $doc) {
            $approver = User::find($doc->penyetuju_id);
            $requester = User::find($doc->pemohon_id);

            if ($approver && $requester) {
                $docType = $doc->tipe ?? 'dsp01';
                $title = DocumentSchema::all()[$docType]['title'] ?? 'Pemusnahan Aset TI';

                $approver->notify(new DocumentNotification(
                    document: $doc,
                    title: 'Menunggu Persetujuan Anda',
                    message: "Dokumen {$doc->nomor} ({$title}) diajukan oleh {$requester->nama} dan menunggu persetujuan Anda.",
                    actionType: 'need_approval',
                    actorName: $requester->nama,
                    extra: [
                        'category_label' => $title,
                    ]
                ));
            }
        }

        // Berikan notifikasi untuk dokumen yang sudah approved kepada pemohon-nya
        $approvedDocs = Dokumen::where('status', 'approved')
            ->whereNotNull('pemohon_id')
            ->get();

        foreach ($approvedDocs as $doc) {
            $requester = User::find($doc->pemohon_id);
            if ($requester) {
                $docType = $doc->tipe ?? 'dsp01';
                $title = DocumentSchema::all()[$docType]['title'] ?? 'Pemusnahan Aset TI';

                $requester->notify(new DocumentNotification(
                    document: $doc,
                    title: 'Dokumen Telah Disetujui (Selesai)',
                    message: "Selamat! Dokumen {$doc->nomor} ({$title}) telah disetujui sepenuhnya.",
                    actionType: 'completed',
                    actorName: 'Sistem KAI',
                    extra: [
                        'category_label' => $title,
                    ]
                ));
            }
        }
    }
}
