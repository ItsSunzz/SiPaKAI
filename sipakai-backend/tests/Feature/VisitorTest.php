<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Visitor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class VisitorTest extends TestCase
{
    use RefreshDatabase;

    private const SAMPLE_BASE64_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

    public function test_public_can_register_visitor(): void
    {
        $response = $this->postJson('/api/visitors', [
            'visitor_card_no' => 'VISIT-001',
            'name' => 'Budi Santoso',
            'institution' => 'PT Vendor Jaya',
            'purpose' => 'Maintenance server',
            'host_name' => 'Pak Joko',
            'phone' => '081234567890',
            'visitor_signature' => self::SAMPLE_BASE64_PNG,
        ]);

        $response->assertStatus(201)
            ->assertJsonStructure([
                'visitor' => ['id', 'name', 'visitor_card_no', 'visit_date'],
                'checkout_token',
            ]);

        $this->assertDatabaseHas('visitors', [
            'visitor_card_no' => 'VISIT-001',
            'name' => 'Budi Santoso',
        ]);
    }

    public function test_visitor_can_checkout_with_valid_token(): void
    {
        $visitor = Visitor::create([
            'visit_date' => today()->toDateString(),
            'visitor_card_no' => 'VISIT-002',
            'name' => 'Ani Wijaya',
            'purpose' => 'Meeting',
            'host_name' => 'Bu Siti',
            'time_in' => '09:00',
            'visitor_signature_path' => 'signatures/visitor_test.png',
            'checkout_token' => 'valid-checkout-token-1234567890',
        ]);

        $response = $this->patchJson("/api/visitors/{$visitor->id}/checkout", [
            'checkout_token' => 'valid-checkout-token-1234567890',
            'time_out' => '11:30',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('visitor.time_out', '11:30');

        $this->assertNotNull($visitor->fresh()->time_out);
    }

    public function test_admin_can_view_visitor_list(): void
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);

        Visitor::create([
            'visit_date' => today()->toDateString(),
            'visitor_card_no' => 'VISIT-003',
            'name' => 'Test Visitor',
            'purpose' => 'Visit',
            'host_name' => 'Host',
            'time_in' => '10:00',
            'visitor_signature_path' => 'signatures/visitor_test.png',
            'checkout_token' => 'token-123',
        ]);

        $response = $this->actingAs($admin, 'sanctum')->getJson('/api/visitors');

        $response->assertStatus(200)
            ->assertJsonStructure(['data']);
    }
}
