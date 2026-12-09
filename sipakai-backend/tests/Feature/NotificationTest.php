<?php

namespace Tests\Feature;

use App\Models\Document;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class NotificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_approver_and_requester_receive_notifications(): void
    {
        $requester = User::factory()->create([
            'role' => User::ROLE_USER,
            'nama' => 'Pengaju Dokumen',
        ]);
        $approver = User::factory()->create([
            'role' => User::ROLE_ADMIN,
            'nama' => 'Pejabat Approver',
            'jabatan' => 'Asmen TI',
        ]);

        $document = Document::create([
            'type' => 'dsp01',
            'requester_id' => $requester->id,
            'status' => Document::DRAFT,
            'data' => ['tanggal_permohonan' => '2026-10-16'],
            'items' => [
                [
                    'nama_aset' => 'Laptop Asus',
                    'jenis_aset' => 'Fisik',
                    'id_aset' => 'AST-009',
                    'kondisi' => 'Rusak',
                    'alasan' => 'Scrap',
                ],
            ],
        ]);

        // 1. Requester submits document to approver
        $submitResponse = $this->actingAs($requester, 'sanctum')->postJson("/api/documents/{$document->id}/submit", [
            'approver_id' => $approver->id,
            'note' => 'Mohon persetujuan segera',
        ]);
        $submitResponse->assertStatus(200);

        // 2. Approver checks notifications
        $approverNotifRes = $this->actingAs($approver, 'sanctum')->getJson('/api/notifications');
        $approverNotifRes->assertStatus(200)
            ->assertJsonPath('unread_count', 1)
            ->assertJsonPath('notifications.0.data.action_type', 'need_approval');

        $notifId = $approverNotifRes->json('notifications.0.id');

        // 3. Approver marks notification as read
        $readRes = $this->actingAs($approver, 'sanctum')->patchJson("/api/notifications/{$notifId}/read");
        $readRes->assertStatus(200)->assertJsonPath('unread_count', 0);

        // 4. Approver rejects document with note
        $rejectRes = $this->actingAs($approver, 'sanctum')->postJson("/api/documents/{$document->id}/action", [
            'action' => 'reject',
            'note' => 'Lampiran foto fisik belum diunggah.',
        ]);
        $rejectRes->assertStatus(200);

        // 5. Requester checks notifications and receives reject notification
        $requesterNotifRes = $this->actingAs($requester, 'sanctum')->getJson('/api/notifications');
        $requesterNotifRes->assertStatus(200)
            ->assertJsonPath('unread_count', 1)
            ->assertJsonPath('notifications.0.data.action_type', 'rejected');

        // 6. Requester marks all as read
        $markAllRes = $this->actingAs($requester, 'sanctum')->postJson('/api/notifications/read-all');
        $markAllRes->assertStatus(200)->assertJsonPath('unread_count', 0);
    }
}
