<?php

namespace Tests\Feature;

use App\Models\Aset;
use App\Models\Document;
use App\Models\User;
use App\Services\DocumentSchema;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DocumentWorkflowTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_create_asset_destruction_minutes_from_template_fields(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        $v4 = User::factory()->create(['role' => User::ROLE_ADMIN]);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp02',
            'data' => [
                'nomor_referensi' => 'BA/001/2026',
                'business_area' => 'Kantor Pusat Bandung',
                'tanggal_pelaksanaan' => '2026-10-23',
                'waktu_pelaksanaan' => '14:30',
                'lokasi' => 'Unit Sistem Informasi',
                'konfirmasi_backup' => true,
                'verifikator_4_id' => $v4->id,
            ],
            'items' => [[
                'nama_aset' => 'Server Dell PowerEdge',
                'jenis_aset' => 'Fisik',
                'id_aset' => 'AST-001',
                'metode_pemusnahan' => 'Penghancuran fisik',
            ]],
        ]);

        $response->assertCreated()
            ->assertJsonPath('document.type', 'dsp02')
            ->assertJsonPath('document.data.nomor_referensi', 'BA/001/2026')
            ->assertJsonPath('document.data.business_area', 'Kantor Pusat Bandung')
            ->assertJsonPath('document.data.verifikator_4_id', $v4->id)
            ->assertJsonPath('document.items.0.metode_pemusnahan', 'Penghancuran fisik');

        $this->assertDatabaseHas('dokumen', [
            'tipe' => 'dsp02',
            'pemohon_id' => $user->id,
            'status' => Document::DRAFT,
        ]);
    }

    public function test_asset_destruction_minutes_use_the_official_pdf_template(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);
        $document = Document::create([
            'type' => 'dsp02',
            'requester_id' => $user->id,
            'status' => Document::DRAFT,
            'data' => [
                'tanggal_pelaksanaan' => '2026-10-23',
                'waktu_pelaksanaan' => '14:30',
                'lokasi' => 'Unit Sistem Informasi',
                'konfirmasi_backup' => true,
            ],
            'items' => [[
                'nama_aset' => 'Server Dell PowerEdge',
                'jenis_aset' => 'Fisik',
                'id_aset' => 'AST-001',
                'metode_pemusnahan' => 'Penghancuran fisik',
            ]],
        ]);

        $response = $this->actingAs($user, 'sanctum')->get("/api/documents/{$document->id}/pdf");

        $response->assertOk()
            ->assertHeader('content-type', 'application/pdf');
    }

    public function test_user_can_create_asset_deletion_form_from_template_fields(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp03',
            'data' => [
                'tanggal' => '2026-10-23',
                'nama_pelaksana' => 'Budi Santoso',
                'nipp_pelaksana' => 'P001',
                'jabatan_pelaksana' => 'Staff TI',
                'lokasi' => 'Ruang Server',
                'status_kondisi' => 'Dimusnahkan',
                'saksi' => 'Andi, Siti',
            ],
            'items' => [[
                'nama_barang' => 'Laptop Dell Latitude',
                'jumlah' => 2,
                'serial_nomor' => 'SN-001',
                'no_inventaris' => 'INV-001',
                'lokasi_aset' => 'Ruang Server',
                'keterangan' => 'Rusak total',
            ]],
        ]);

        $response->assertCreated()
            ->assertJsonPath('document.type', 'dsp03')
            ->assertJsonPath('document.data.saksi.0', 'Andi')
            ->assertJsonPath('document.items.0.nama_barang', 'Laptop Dell Latitude');

        $titledResponse = $this->actingAs($user, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp03',
            'data' => [
                'tanggal' => '2026-10-23',
                'nama_pelaksana' => 'Budi Santoso',
                'nipp_pelaksana' => 'P001',
                'jabatan_pelaksana' => 'Staff TI',
                'lokasi' => 'Ruang Server',
                'status_kondisi' => 'Dimusnahkan',
                'saksi' => 'Andi Wijaya, S.Kom., Siti Aminah, S.T., M.T.',
            ],
            'items' => [[
                'nama_barang' => 'Laptop Dell Latitude',
                'jumlah' => 2,
                'serial_nomor' => 'SN-001',
                'no_inventaris' => 'INV-001',
                'lokasi_aset' => 'Ruang Server',
                'keterangan' => 'Rusak total',
            ]],
        ]);

        $titledResponse->assertCreated()
            ->assertJsonCount(2, 'document.data.saksi')
            ->assertJsonPath('document.data.saksi.0', 'Andi Wijaya, S.Kom.')
            ->assertJsonPath('document.data.saksi.1', 'Siti Aminah, S.T., M.T.');
    }

    public function test_asset_deletion_form_uses_the_official_pdf_template(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);
        $document = Document::create([
            'type' => 'dsp03',
            'requester_id' => $user->id,
            'status' => Document::DRAFT,
            'data' => [
                'tanggal' => '2026-10-23',
                'nama_pelaksana' => 'Budi Santoso',
                'nipp_pelaksana' => 'P001',
                'jabatan_pelaksana' => 'Staff TI',
                'lokasi' => 'Ruang Server',
                'status_kondisi' => 'Tidak Layak-Rusak',
                'saksi' => 'Andi Wijaya, S.Kom., Siti Aminah, S.T.',
            ],
            'items' => [[
                'nama_barang' => 'Laptop Dell Latitude',
                'jumlah' => 1,
                'no_inventaris' => 'INV-002',
            ]],
        ]);

        $response = $this->actingAs($user, 'sanctum')->get("/api/documents/{$document->id}/pdf");

        $response->assertOk()
            ->assertHeader('content-type', 'application/pdf');

        $html = view('pdf.dsp03', [
            'doc' => $document,
            'def' => DocumentSchema::get('dsp03'),
            'items' => $document->items,
            'kaiLogo' => null,
            'approved' => collect(),
            'tanggalSurat' => '23 Oktober 2026',
            'v1User' => null,
            'v2User' => null,
            'v3User' => null,
            'v4User' => null,
            'sigV1' => null,
            'sigV2' => null,
            'sigV3' => null,
            'sigV4' => null,
            'requesterSig' => null,
        ])->render();

        $this->assertStringNotContainsString('<u>', $html);
        $this->assertStringNotContainsString('.details .value { border-bottom:', $html);
        $this->assertStringNotContainsString('____', $html);
        $this->assertMatchesRegularExpression('/<tr>\s*<td><span class="box ">?<\/span>Dimusnahkan<\/td>\s*<\/tr>\s*<tr>\s*<td><span class="box checked"><\/span>Tidak Layak\/Rusak<\/td>\s*<\/tr>/s', $html);
        $this->assertStringContainsString('Andi Wijaya, S.Kom.', $html);
        $this->assertStringContainsString('Siti Aminah, S.T.', $html);
        $this->assertStringNotContainsString('<strong>3.</strong>', $html);
    }

    public function test_user_can_create_draft_document(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        $payload = [
            'type' => 'dsp01',
            'data' => [
                'tanggal_permohonan' => '2026-10-06',
                'nama_pemohon' => $user->name,
                'nip_pemohon' => $user->nip,
                'unit_kerja' => 'Unit TI',
            ],
            'items' => [
                [
                    'nama_aset' => 'Server Dell PowerEdge',
                    'jenis_aset' => 'Fisik',
                    'id_aset' => 'AST-001',
                    'kondisi' => 'Rusak Total',
                    'alasan_pemusnahan' => 'Sudah tidak dapat diperbaiki',
                ],
            ],
        ];

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/documents', $payload);

        $response->assertStatus(201)
            ->assertJsonPath('document.type', 'dsp01')
            ->assertJsonPath('document.status', Document::DRAFT);

        $this->assertDatabaseHas('documents', [
            'type' => 'dsp01',
            'requester_id' => $user->id,
            'status' => Document::DRAFT,
        ]);
    }

    public function test_user_can_submit_document_to_approver(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);
        $approver = User::factory()->create([
            'role' => User::ROLE_ADMIN,
            'jabatan' => 'Asmen TI',
        ]);

        $document = Document::create([
            'type' => 'dsp01',
            'requester_id' => $user->id,
            'status' => Document::DRAFT,
            'data' => ['tanggal_permohonan' => '2026-10-06'],
            'items' => [
                [
                    'nama_aset' => 'Server Dell',
                    'jenis_aset' => 'Fisik',
                    'id_aset' => 'AST-001',
                    'kondisi' => 'Rusak',
                    'alasan' => 'Pemusnahan',
                ],
            ],
        ]);

        $response = $this->actingAs($user, 'sanctum')->postJson("/api/documents/{$document->id}/submit", [
            'approver_id' => $approver->id,
            'note' => 'Mohon persetujuan pemusnahan aset',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('document.status', Document::IN_REVIEW)
            ->assertJsonPath('document.current_approver_id', $approver->id);

        // Approver inbox should have this document
        $inboxResponse = $this->actingAs($approver, 'sanctum')->getJson('/api/documents/inbox');
        $inboxResponse->assertStatus(200)
            ->assertJsonFragment(['id' => $document->id]);
    }

    public function test_approver_can_reject_document_with_note(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);
        $approver = User::factory()->create([
            'role' => User::ROLE_ADMIN,
            'jabatan' => 'Asmen TI',
        ]);

        $document = Document::create([
            'type' => 'dsp01',
            'requester_id' => $user->id,
            'status' => Document::DRAFT,
            'data' => ['tanggal_permohonan' => '2026-10-06'],
            'items' => [
                [
                    'nama_aset' => 'Server Dell',
                    'jenis_aset' => 'Fisik',
                    'id_aset' => 'AST-001',
                    'kondisi' => 'Rusak',
                    'alasan' => 'Pemusnahan',
                ],
            ],
        ]);

        // Submit first
        $this->actingAs($user, 'sanctum')->postJson("/api/documents/{$document->id}/submit", [
            'approver_id' => $approver->id,
        ]);

        // Approver rejects
        $response = $this->actingAs($approver, 'sanctum')->postJson("/api/documents/{$document->id}/action", [
            'action' => 'reject',
            'note' => 'Data aset tidak lengkap, mohon lampirkan foto fisik.',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('document.status', Document::REJECTED);
    }

    public function test_user_can_update_draft_document(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        $document = Document::create([
            'type' => 'dsp01',
            'requester_id' => $user->id,
            'status' => Document::DRAFT,
            'data' => [
                'tanggal_permohonan' => '2026-10-06',
                'nama_pemohon' => $user->name,
                'nip_pemohon' => $user->nip,
                'unit_kerja' => 'Unit TI',
            ],
            'items' => [
                [
                    'nama_aset' => 'Server Dell',
                    'jenis_aset' => 'Fisik',
                    'id_aset' => 'AST-001',
                    'kondisi' => 'Rusak',
                    'alasan_pemusnahan' => 'Pemusnahan',
                ],
            ],
        ]);

        $response = $this->actingAs($user, 'sanctum')->putJson("/api/documents/{$document->id}", [
            'data' => [
                'tanggal_permohonan' => '2026-10-07',
                'nama_pemohon' => $user->name,
                'nip_pemohon' => $user->nip,
                'unit_kerja' => 'Unit TI Baru',
            ],
            'items' => [
                [
                    'nama_aset' => 'Server HP ProLiant',
                    'jenis_aset' => 'Fisik',
                    'id_aset' => 'AST-002',
                    'kondisi' => 'Mati Total',
                    'alasan_pemusnahan' => 'Pemusnahan Baru',
                ],
            ],
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('document.items.0.nama_aset', 'Server HP ProLiant');
    }

    public function test_user_can_partially_update_bast_draft_without_resetting_existing_data(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        $document = Document::create([
            'type' => 'ho01',
            'requester_id' => $user->id,
            'status' => Document::DRAFT,
            'data' => [
                'tanggal_serah_terima' => '2026-10-16',
                'tempat_serah_terima' => 'Daop 6 Yogyakarta',
                'nama_unit' => 'Unit Teknologi Informasi',
                'wilayah' => 'Daop 6 Yogyakarta',
                'penyerah' => [
                    'nama' => 'Penyerah Barang',
                    'nipp' => 'P001',
                    'jabatan' => 'Manager',
                    'tempat_kedudukan' => 'Yogyakarta',
                    'personal_area' => 'PA01',
                ],
                'penerima' => [
                    'nama' => 'Penerima Barang',
                    'nipp' => 'P002',
                    'jabatan' => 'Staff',
                    'tempat_kedudukan' => 'Yogyakarta',
                    'personal_area' => 'PA02',
                    'owner_responsible' => 'Owner',
                    'custodian' => 'Custodian',
                ],
            ],
            'items' => [[
                'nama_barang' => 'Laptop Dell',
                'brand_series' => 'Latitude 5440',
                'no_inventaris' => 'INV-001',
                'serial_number' => 'SN-001',
                'keterangan' => 'Siap digunakan',
            ]],
        ]);

        $response = $this->actingAs($user, 'sanctum')->putJson("/api/documents/{$document->id}", [
            'data' => [
                'tempat_serah_terima' => 'Kantor Pusat',
            ],
        ]);

        $response->assertOk()
            ->assertJsonPath('document.data.tempat_serah_terima', 'Kantor Pusat')
            ->assertJsonPath('document.data.wilayah', 'Daop 6 Yogyakarta')
            ->assertJsonPath('document.items.0.nama_barang', 'Laptop Dell')
            ->assertJsonPath('document.items.0.no_inventaris', 'INV-001');
    }

    public function test_user_can_create_bast_barang_with_asset_snapshot(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/documents', [
            'type' => 'ho01',
            'data' => [
                'tanggal_serah_terima' => '2026-10-16',
                'tempat_serah_terima' => 'Daop 6 Yogyakarta',
                'nama_unit' => 'Unit Teknologi Informasi',
                'wilayah' => 'Daop 6 Yogyakarta',
                'penyerah' => [
                    'nama' => 'Penyerah Barang',
                    'nipp' => 'P001',
                    'jabatan' => 'Manager',
                    'tempat_kedudukan' => 'Yogyakarta',
                    'personal_area' => 'PA01',
                ],
                'penerima' => [
                    'nama' => 'Penerima Barang',
                    'nipp' => 'P002',
                    'jabatan' => 'Staff',
                    'tempat_kedudukan' => 'Yogyakarta',
                    'personal_area' => 'PA02',
                    'owner_responsible' => 'Owner',
                    'custodian' => 'Custodian',
                ],
            ],
            'items' => [[
                'nama_barang' => 'Laptop Dell',
                'brand_series' => 'Latitude 5440',
                'no_inventaris' => 'INV-001',
                'serial_number' => 'SN-001',
                'keterangan' => 'Siap digunakan',
            ]],
        ]);

        $response->assertCreated()
            ->assertJsonPath('document.type', 'ho01')
            ->assertJsonPath('document.data.penerima.owner_responsible', 'Owner')
            ->assertJsonPath('document.items.0.nama_barang', 'Laptop Dell');

        $this->assertDatabaseHas('aset', [
            'kode_aset' => 'INV-001',
            'nama' => 'Laptop Dell',
            'merk_tipe' => 'Latitude 5440',
            'nomor_seri' => 'SN-001',
        ]);
    }

    public function test_bast_requires_handover_signature_then_approver_signature(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('signatures/requester.png', 'signature');
        Storage::disk('local')->put('signatures/signer.png', 'signature');
        Storage::disk('local')->put('signatures/approver.png', 'signature');

        $user = User::factory()->create(['role' => User::ROLE_USER]);
        $signer = User::factory()->create([
            'role' => User::ROLE_ADMIN,
            'jabatan' => 'Manager',
            'signature_path' => 'signatures/signer.png',
        ]);
        $approver = User::factory()->create([
            'role' => User::ROLE_ADMIN,
            'signature_path' => 'signatures/approver.png',
        ]);
        $user->update(['signature_path' => 'signatures/requester.png']);

        $document = Document::create([
            'type' => 'ho01',
            'requester_id' => $user->id,
            'status' => Document::DRAFT,
            'data' => [
                'tanggal_serah_terima' => '2026-10-16',
                'tempat_serah_terima' => 'Yogyakarta',
                'nama_unit' => 'Unit Teknologi Informasi',
                'wilayah' => 'Daop 6 Yogyakarta',
                'penyerah' => ['nama' => 'Penyerah', 'nipp' => 'P001', 'jabatan' => 'Manager', 'tempat_kedudukan' => 'Yogyakarta', 'personal_area' => 'PA01'],
                'penerima' => ['nama' => 'Penerima', 'nipp' => 'P002', 'jabatan' => 'Staff', 'tempat_kedudukan' => 'Yogyakarta', 'personal_area' => 'PA02'],
            ],
            'items' => [[
                'nama_barang' => 'Laptop Dell',
                'no_inventaris' => 'INV-002',
            ]],
        ]);

        $asset = Aset::where('kode_aset', 'INV-002')->firstOrFail();

        $this->actingAs($user, 'sanctum')->postJson('/api/documents', [
            'type' => 'ho01',
            'data' => $document->data,
            'items' => [['nama_barang' => 'Laptop Dell', 'no_inventaris' => 'INV-002']],
            'submit' => true,
            'penyerah_user_id' => $signer->id,
            'approver_id' => $approver->id,
            'signature_pin' => '123456',
        ])->assertCreated()
            ->assertJsonPath('document.status', Document::IN_REVIEW);

        $pending = Document::where('type', 'ho01')->latest('id')->firstOrFail();
        $this->actingAs($signer, 'sanctum')->postJson("/api/documents/{$pending->id}/sign", [
            'signature_pin' => '123456',
        ])->assertOk()
            ->assertJsonPath('document.status', Document::IN_REVIEW);

        $this->actingAs($approver, 'sanctum')->postJson("/api/documents/{$pending->id}/action", [
            'action' => 'approve',
            'pin' => '123456',
        ])->assertOk()
            ->assertJsonPath('document.status', Document::APPROVED);

        $this->assertDatabaseHas('aset', [
            'id' => $asset->id,
            'nama_pemegang' => 'Penerima',
            'nipp_pemegang' => 'P002',
        ]);
    }

    public function test_bast_barang_requires_handover_data_when_submitting(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('signatures/approver.png', 'signature');

        $user = User::factory()->create(['role' => User::ROLE_USER]);
        $approver = User::factory()->create([
            'role' => User::ROLE_ADMIN,
            'signature_path' => 'signatures/approver.png',
        ]);
        $document = Document::create([
            'type' => 'ho01',
            'requester_id' => $user->id,
            'status' => Document::DRAFT,
            'data' => [
                'tanggal_serah_terima' => '2026-10-16',
                'tempat_serah_terima' => 'Yogyakarta',
                'nama_unit' => 'Unit Teknologi Informasi',
                'wilayah' => 'Daop 6 Yogyakarta',
                'penyerah' => ['nama' => 'Penyerah', 'nipp' => 'P001', 'jabatan' => 'Manager', 'tempat_kedudukan' => 'Yogyakarta', 'personal_area' => 'PA01'],
                'penerima' => ['nama' => 'Penerima', 'nipp' => 'P002', 'jabatan' => 'Staff', 'tempat_kedudukan' => 'Yogyakarta', 'personal_area' => 'PA02'],
            ],
            'items' => [['nama_barang' => 'Laptop Dell', 'no_inventaris' => 'INV-003']],
        ]);

        $this->actingAs($user, 'sanctum')->postJson("/api/documents/{$document->id}/submit", [
            'approver_id' => $approver->id,
        ])->assertUnprocessable();

        $this->assertDatabaseHas('dokumen', [
            'id' => $document->id,
            'status' => Document::DRAFT,
        ]);
    }

    public function test_bast_user_encrypts_password_once_and_returns_it_to_requester(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/documents', [
            'type' => 'ho02',
            'data' => [
                'penyerah' => [
                    'nama' => 'Petugas TI',
                    'nipp' => 'P001',
                    'jabatan' => 'Manager',
                    'tempat_kedudukan' => 'Bandung',
                    'personal_area' => 'PA01',
                ],
                'penerima' => [
                    'nama' => 'Pengguna Aplikasi',
                    'nipp_identitas' => 'P002',
                    'jabatan_instansi' => 'Unit TI',
                ],
                'keperluan' => 'Akses aplikasi pekerjaan',
                'masa_aktif_mulai' => '2026-10-01',
                'masa_aktif_sampai' => '2026-12-31',
            ],
            'items' => [[
                'nama_aplikasi' => 'SIPAKAI',
                'username' => 'pengguna.ti',
                'password' => 'Rahasia-123',
            ]],
        ]);

        $response->assertCreated()
            ->assertJsonPath('document.items.0.password', 'Rahasia-123');

        $storedPassword = $response->json('document.items.0.password');
        $this->assertSame('Rahasia-123', $storedPassword);
        $this->assertNotSame('Rahasia-123', DB::table('item_dokumen')->value('password_aplikasi'));
        $this->assertSame('Rahasia-123', Crypt::decryptString(DB::table('item_dokumen')->value('password_aplikasi')));
    }

    public function test_bast_barang_can_be_submitted_with_approver_nip_and_auto_resolved_recipient_nip(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('signatures/creator.png', 'sig1');
        Storage::disk('local')->put('signatures/penerima.png', 'sig2');
        Storage::disk('local')->put('signatures/approver.png', 'sig3');

        $creator = User::factory()->create([
            'role' => User::ROLE_USER,
            'nip' => 'CREATOR01',
            'signature_path' => 'signatures/creator.png',
        ]);
        $recipient = User::factory()->create([
            'role' => User::ROLE_USER,
            'nip' => 'RECIPIENT01',
            'signature_path' => 'signatures/penerima.png',
        ]);
        $approver = User::factory()->create([
            'role' => User::ROLE_ADMIN,
            'nip' => 'APPROVER01',
            'signature_path' => 'signatures/approver.png',
        ]);

        $asset = Aset::create([
            'kode_aset' => 'AST-NIP-001',
            'nama' => 'Laptop Lenovo',
            'status' => Aset::ACTIVE,
        ]);

        $response = $this->actingAs($creator, 'sanctum')->postJson('/api/documents', [
            'type' => 'ho01',
            'submit' => true,
            'approver_nip' => $approver->nip,
            'signature_pin' => '123456',
            'data' => [
                'tanggal_serah_terima' => '2026-10-25',
                'tempat_serah_terima' => 'Bandung',
                'nama_unit' => 'Unit TI',
                'wilayah' => 'Kantor Pusat',
                'penyerah' => [
                    'nama' => $creator->nama,
                    'nipp' => $creator->nip,
                    'jabatan' => 'Staff Hardware',
                    'tempat_kedudukan' => 'Bandung',
                    'personal_area' => 'PA01',
                ],
                'penerima' => [
                    'nama' => $recipient->nama,
                    'nipp' => $recipient->nip,
                    'jabatan' => 'Staff Operasional',
                    'tempat_kedudukan' => 'Bandung',
                    'personal_area' => 'PA02',
                ],
            ],
            'items' => [[
                'nama_barang' => 'Laptop Lenovo',
                'no_inventaris' => $asset->kode_aset,
            ]],
        ]);

        $response->assertCreated()
            ->assertJsonPath('document.status', Document::IN_REVIEW)
            ->assertJsonPath('document.handover_signer_id', $recipient->id);

        $docId = $response->json('document.id');

        // Pihak penerima tanda tangan
        $this->actingAs($recipient, 'sanctum')->postJson("/api/documents/{$docId}/sign", [
            'signature_pin' => '123456',
        ])->assertOk()
            ->assertJsonPath('document.status', Document::IN_REVIEW);

        // Approver menyetujui
        $this->actingAs($approver, 'sanctum')->postJson("/api/documents/{$docId}/action", [
            'action' => 'approve',
            'pin' => '123456',
        ])->assertOk()
            ->assertJsonPath('document.status', Document::APPROVED);

        $this->assertDatabaseHas('aset', [
            'id' => $asset->id,
            'nama_pemegang' => $recipient->nama,
            'nipp_pemegang' => $recipient->nip,
        ]);
    }

    public function test_user_can_preview_pdf_directly_from_backend_template(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        $response = $this->actingAs($user, 'sanctum')->post('/api/documents/preview-pdf', [
            'type' => 'ho01',
            'data' => [
                'tanggal_serah_terima' => '2026-10-25',
                'tempat_serah_terima' => 'Bandung',
                'nama_unit' => 'Unit TI',
                'wilayah' => 'Kantor Pusat',
                'penyerah' => [
                    'nama' => 'Penyerah',
                    'nipp' => 'P001',
                    'jabatan' => 'Staff Hardware',
                    'tempat_kedudukan' => 'Bandung',
                    'personal_area' => 'PA01',
                ],
                'penerima' => [
                    'nama' => 'Penerima',
                    'nipp' => 'P002',
                    'jabatan' => 'Staff Operasional',
                    'tempat_kedudukan' => 'Bandung',
                    'personal_area' => 'PA02',
                ],
            ],
            'items' => [[
                'nama_barang' => 'Laptop Lenovo',
                'no_inventaris' => 'INV-001',
            ]],
        ]);

        $response->assertOk();
        $this->assertStringContainsString('application/pdf', $response->headers->get('content-type'));
    }

    public function test_user_can_preview_and_download_ho02_manual_template_without_recipient_signature(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        $previewResponse = $this->actingAs($user, 'sanctum')->post('/api/documents/preview-pdf', [
            'type' => 'ho02',
            'template' => 'manual',
            'data' => [
                'penyerah' => [
                    'nama' => 'Petugas TI',
                    'nipp' => 'P001',
                    'jabatan' => 'Manager',
                    'tempat_kedudukan' => 'Bandung',
                    'personal_area' => 'PA01',
                ],
                'penerima' => [
                    'nama' => 'Pengguna Aplikasi',
                    'nipp_identitas' => 'P002',
                    'jabatan_instansi' => 'Unit TI',
                ],
                'keperluan' => 'Akses aplikasi pekerjaan',
                'masa_aktif_mulai' => '2026-10-01',
                'masa_aktif_sampai' => '2026-12-31',
            ],
            'items' => [[
                'nama_aplikasi' => 'SIPAKAI',
                'username' => 'pengguna.ti',
                'password' => 'Rahasia-123',
            ]],
        ]);

        $previewResponse->assertOk();
        $this->assertStringContainsString('application/pdf', $previewResponse->headers->get('content-type'));
    }

    public function test_user_can_fetch_revision_form_and_revise_rejected_permohonan(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('signatures/v1.png', 'sig-v1');
        Storage::disk('local')->put('signatures/v2.png', 'sig-v2');
        Storage::disk('local')->put('signatures/v3.png', 'sig-v3');

        $requester = User::factory()->create(['role' => User::ROLE_USER, 'unit_kerja' => 'Daop 6 Yogyakarta']);
        $v1 = User::factory()->create(['role' => User::ROLE_ADMIN, 'signature_path' => 'signatures/v1.png']);
        $v2 = User::factory()->create(['role' => User::ROLE_ADMIN, 'signature_path' => 'signatures/v2.png']);
        $v3 = User::factory()->create(['role' => User::ROLE_ADMIN, 'signature_path' => 'signatures/v3.png']);

        $createResponse = $this->actingAs($requester, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp01',
            'submit' => true,
            'approver_id' => $v1->id,
            'data' => [
                'tanggal_permohonan' => '2026-10-25',
                'unit_kerja' => 'Daop 6 Yogyakarta',
                'verifikator_1_id' => $v1->id,
                'verifikator_2_id' => $v2->id,
                'verifikator_3_id' => $v3->id,
            ],
            'items' => [[
                'nama_aset' => 'PC Desktop Lama',
                'jenis_aset' => 'Fisik',
                'id_aset' => 'AST-REV-001',
                'alasan_pemusnahan' => 'Rusak',
            ]],
        ])->assertCreated();

        $docId = $createResponse->json('document.id');

        // Tahap 1 (V1) menyetujui -> lanjut ke V2
        $this->actingAs($v1, 'sanctum')->postJson("/api/documents/{$docId}/action", [
            'action' => 'approve',
            'pin' => '123456',
        ])->assertOk()
            ->assertJsonPath('document.current_approver_id', $v2->id);

        // Tahap 2 (V2) menolak dengan catatan
        $this->actingAs($v2, 'sanctum')->postJson("/api/documents/{$docId}/action", [
            'action' => 'reject',
            'note' => 'Alasan pemusnahan terlalu singkat, jelaskan kerusakan komponen.',
        ])->assertOk()
            ->assertJsonPath('document.status', Document::REJECTED);

        // Ambil data formulir revisi
        $revisionFormResponse = $this->actingAs($requester, 'sanctum')
            ->getJson("/api/documents/{$docId}/revision")
            ->assertOk()
            ->assertJsonPath('document.can_revise', true)
            ->assertJsonPath('rejection.approver_id', $v2->id)
            ->assertJsonPath('rejection.note', 'Alasan pemusnahan terlalu singkat, jelaskan kerusakan komponen.')
            ->assertJsonPath('default_approver_id', $v1->id)
            ->assertJsonPath('schema.type', 'dsp01');

        $this->assertArrayHasKey('catatan_revisi', $revisionFormResponse->json('schema.header'));

        // Kirim formulir revisi -> otomatis diajukan ulang ke Verifikator 1
        $reviseResponse = $this->actingAs($requester, 'sanctum')
            ->postJson("/api/documents/{$docId}/revise", [
                'catatan_revisi' => 'Sudah ditambahkan detail kerusakan motherboard dan power supply.',
                'data' => [
                    'tanggal_permohonan' => '2026-10-26',
                ],
                'items' => [[
                    'nama_aset' => 'PC Desktop Lama',
                    'jenis_aset' => 'Fisik',
                    'id_aset' => 'AST-REV-001',
                    'alasan_pemusnahan' => 'Motherboard mati total dan komponen sudah discontinue.',
                ]],
            ])->assertOk()
            ->assertJsonPath('document.status', Document::IN_REVIEW)
            ->assertJsonPath('document.current_approver_id', $v1->id)
            ->assertJsonPath('document.is_revised', true)
            ->assertJsonPath('document.revision_count', 1)
            ->assertJsonPath('document.revision_note', 'Sudah ditambahkan detail kerusakan motherboard dan power supply.')
            ->assertJsonPath('document.items.0.alasan_pemusnahan', 'Motherboard mati total dan komponen sudah discontinue.')
            ->assertJsonPath('document.revision_history.0.revisi_ke', 1)
            ->assertJsonPath('document.revision_history.0.ditolak_oleh_id', $v2->id);

        // Verifikasi siklus persetujuan baru berjalan mulai dari V1 -> V2 -> V3
        $this->actingAs($v1, 'sanctum')->postJson("/api/documents/{$docId}/action", [
            'action' => 'approve',
            'pin' => '123456',
        ])->assertOk()
            ->assertJsonPath('document.current_approver_id', $v2->id);

        $this->actingAs($v2, 'sanctum')->postJson("/api/documents/{$docId}/action", [
            'action' => 'approve',
            'pin' => '123456',
        ])->assertOk()
            ->assertJsonPath('document.current_approver_id', $v3->id);

        $this->actingAs($v3, 'sanctum')->postJson("/api/documents/{$docId}/action", [
            'action' => 'approve',
            'pin' => '123456',
        ])->assertOk()
            ->assertJsonPath('document.status', Document::APPROVED);

        $doc = Document::findOrFail($docId);
        $this->assertCount(3, $doc->currentCycleApprovals());
    }

    public function test_resubmitted_revision_restarts_from_first_verifier_chosen_by_requester(): void
    {
        Storage::fake('local');
        foreach (['v1', 'v2', 'v3', 'v4'] as $name) {
            Storage::disk('local')->put("signatures/{$name}.png", "sig-{$name}");
        }

        $requester = User::factory()->create(['role' => User::ROLE_USER]);
        $v1 = User::factory()->create(['role' => User::ROLE_ADMIN, 'signature_path' => 'signatures/v1.png']);
        $v2 = User::factory()->create(['role' => User::ROLE_ADMIN, 'signature_path' => 'signatures/v2.png']);
        $v3 = User::factory()->create(['role' => User::ROLE_ADMIN, 'signature_path' => 'signatures/v3.png']);
        $v4 = User::factory()->create(['role' => User::ROLE_ADMIN, 'signature_path' => 'signatures/v4.png']);

        $docId = $this->actingAs($requester, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp01',
            'submit' => true,
            'approver_id' => $v1->id,
            'data' => [
                'tanggal_permohonan' => '2026-10-25',
                'verifikator_1_id' => $v1->id,
                'verifikator_2_id' => $v2->id,
                'verifikator_3_id' => $v3->id,
            ],
            'items' => [[
                'nama_aset' => 'PC Lama',
                'jenis_aset' => 'Fisik',
                'id_aset' => 'AST-REV-002',
                'alasan_pemusnahan' => 'Rusak',
            ]],
        ])->assertCreated()->json('document.id');

        $this->actingAs($v1, 'sanctum')->postJson("/api/documents/{$docId}/action", ['action' => 'approve', 'pin' => '123456'])->assertOk();
        $this->actingAs($v2, 'sanctum')->postJson("/api/documents/{$docId}/action", ['action' => 'approve', 'pin' => '123456'])->assertOk();
        $this->actingAs($v3, 'sanctum')->postJson("/api/documents/{$docId}/action", [
            'action' => 'reject',
            'note' => 'Lengkapi data.',
        ])->assertOk()->assertJsonPath('document.status', Document::REJECTED);

        // Pemohon mengubah urutan verifikator (V4 -> V2) dan frontend mengirim approver_id verifikator yang menolak.
        $this->actingAs($requester, 'sanctum')->postJson("/api/documents/{$docId}/revise", [
            'catatan_revisi' => 'Sudah dilengkapi.',
            'approver_id' => $v3->id,
            'data' => [
                'verifikator_1_id' => $v4->id,
                'verifikator_2_id' => $v2->id,
                'verifikator_3_id' => null,
            ],
        ])->assertOk()
            ->assertJsonPath('document.status', Document::IN_REVIEW)
            ->assertJsonPath('document.current_approver_id', $v4->id)
            ->assertJsonPath('document.data.approval_chain', [$v4->id, $v2->id]);

        $this->actingAs($v4, 'sanctum')->postJson("/api/documents/{$docId}/action", ['action' => 'approve', 'pin' => '123456'])
            ->assertOk()
            ->assertJsonPath('document.current_approver_id', $v2->id);

        $this->actingAs($v2, 'sanctum')->postJson("/api/documents/{$docId}/action", ['action' => 'approve', 'pin' => '123456'])
            ->assertOk()
            ->assertJsonPath('document.status', Document::APPROVED);
    }

    public function test_all_verifier_roles_follow_uniform_verification_stages_and_rules(): void
    {
        Storage::fake('local');
        foreach (['asmen', 'admin', 'vp', 'super'] as $name) {
            Storage::disk('local')->put("signatures/{$name}.png", "sig-{$name}");
        }

        $requester = User::factory()->create(['role' => User::ROLE_USER, 'jabatan' => 'Staff TI']);
        $asmen = User::factory()->create(['role' => User::ROLE_USER, 'jabatan' => 'Asmen', 'signature_path' => 'signatures/asmen.png']);
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN, 'jabatan' => 'Staff', 'signature_path' => 'signatures/admin.png']);
        $vp = User::factory()->create(['role' => User::ROLE_USER, 'jabatan' => 'VP', 'signature_path' => 'signatures/vp.png']);
        $superAdmin = User::factory()->create(['role' => User::ROLE_SUPER_ADMIN, 'jabatan' => 'Manager', 'signature_path' => 'signatures/super.png']);

        // Seluruh role verifikator menerima daftar verifikator yang seragam dari /api/approvers
        $approverIdsForUser = collect($this->actingAs($requester, 'sanctum')->getJson('/api/approvers')->assertOk()->json('data'))->pluck('id')->sort()->values()->all();
        foreach ([$asmen, $admin, $vp, $superAdmin] as $verifier) {
            $this->assertTrue($verifier->isVerifier());
            $ids = collect($this->actingAs($verifier, 'sanctum')->getJson('/api/approvers')->assertOk()->json('data'))->pluck('id')->sort()->values()->all();
            $this->assertSame($approverIdsForUser, $ids);
            $this->assertContains($admin->id, $ids);
            $this->assertContains($vp->id, $ids);
            $this->assertContains($superAdmin->id, $ids);
        }

        // Buat permohonan dengan urutan lintas role: Super Admin (Tahap 1) -> Admin (Tahap 2) -> VP (Tahap 3)
        // Meski approver_id dikirim berbeda (mis. VP), pengajuan tetap dimulai dari Tahap 1 (Super Admin).
        $createRes = $this->actingAs($requester, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp01',
            'submit' => true,
            'approver_id' => $vp->id,
            'data' => [
                'tanggal_permohonan' => '2026-10-28',
                'verifikator_1_id' => $superAdmin->id,
                'verifikator_2_id' => $admin->id,
                'verifikator_3_id' => $vp->id,
            ],
            'items' => [[
                'nama_aset' => 'Router Cisco',
                'jenis_aset' => 'Jaringan',
                'id_aset' => 'AST-UNIFORM-01',
                'alasan_pemusnahan' => 'Sudah melewati masa pakai',
            ]],
        ])->assertCreated()
            ->assertJsonPath('document.status', Document::IN_REVIEW)
            ->assertJsonPath('document.current_approver_id', $superAdmin->id)
            ->assertJsonPath('document.current_step', 1)
            ->assertJsonPath('document.total_steps', 3)
            ->assertJsonCount(3, 'document.verification_steps');

        $docId = $createRes->json('document.id');

        // Tahap 1: Super Admin menyetujui -> lanjut ke Tahap 2 (Admin)
        $this->actingAs($superAdmin, 'sanctum')->postJson("/api/documents/{$docId}/action", [
            'action' => 'approve',
            'pin' => '123456',
        ])->assertOk()
            ->assertJsonPath('document.current_approver_id', $admin->id)
            ->assertJsonPath('document.current_step', 2)
            ->assertJsonPath('document.verification_steps.0.status', 'approved')
            ->assertJsonPath('document.verification_steps.1.status', 'pending')
            ->assertJsonPath('document.verification_steps.2.status', 'waiting');

        // Tahap 2: Admin menolak -> status menjadi rejected
        $this->actingAs($admin, 'sanctum')->postJson("/api/documents/{$docId}/action", [
            'action' => 'reject',
            'note' => 'Mohon perbaiki nomor inventaris router.',
        ])->assertOk()
            ->assertJsonPath('document.status', Document::REJECTED);

        // Pemohon merevisi dan mengajukan ulang -> step di-reset ke 1 (Super Admin)
        $this->actingAs($requester, 'sanctum')->postJson("/api/documents/{$docId}/revise", [
            'catatan_revisi' => 'Nomor inventaris router sudah diperbaiki.',
            'items' => [[
                'nama_aset' => 'Router Cisco',
                'jenis_aset' => 'Jaringan',
                'id_aset' => 'AST-UNIFORM-01-REV',
                'alasan_pemusnahan' => 'Sudah melewati masa pakai',
            ]],
        ])->assertOk()
            ->assertJsonPath('document.status', Document::IN_REVIEW)
            ->assertJsonPath('document.current_approver_id', $superAdmin->id)
            ->assertJsonPath('document.current_step', 1)
            ->assertJsonPath('document.approvals.0.step', 1)
            ->assertJsonPath('document.approvals.0.action', 'pending')
            ->assertJsonCount(1, 'document.approvals')
            ->assertJsonPath('document.verification_steps.0.status', 'pending')
            ->assertJsonPath('document.verification_steps.1.status', 'waiting')
            ->assertJsonPath('document.verification_steps.2.status', 'waiting');

        // Tahap 1 (Super Admin) -> Tahap 2 (Admin) -> Tahap 3 (VP) semuanya berjalan seragam
        $this->actingAs($superAdmin, 'sanctum')->postJson("/api/documents/{$docId}/action", ['action' => 'approve', 'pin' => '123456'])
            ->assertOk()
            ->assertJsonPath('document.current_approver_id', $admin->id)
            ->assertJsonPath('document.current_step', 2);

        $this->actingAs($admin, 'sanctum')->postJson("/api/documents/{$docId}/action", ['action' => 'approve', 'pin' => '123456'])
            ->assertOk()
            ->assertJsonPath('document.current_approver_id', $vp->id)
            ->assertJsonPath('document.current_step', 3);

        $this->actingAs($vp, 'sanctum')->postJson("/api/documents/{$docId}/action", ['action' => 'approve', 'pin' => '123456'])
            ->assertOk()
            ->assertJsonPath('document.status', Document::APPROVED)
            ->assertJsonPath('document.verification_steps.0.status', 'approved')
            ->assertJsonPath('document.verification_steps.1.status', 'approved')
            ->assertJsonPath('document.verification_steps.2.status', 'approved');
    }

    public function test_dsp02_and_dsp03_can_pull_from_approved_dsp01_and_reject_unapproved_dsp01(): void
    {
        $user = User::factory()->create([
            'role' => User::ROLE_USER,
            'name' => 'Andi Pemohon',
            'nip' => '19910001',
            'jabatan' => 'Staff TI',
            'unit_kerja' => 'Daop 6 Yogyakarta',
        ]);

        Aset::create([
            'kode_aset' => 'AST-PULL-001',
            'nama' => 'Server Dell PowerEdge R740',
            'tipe' => 'Fisik',
            'nomor_seri' => 'SN-DELL-740',
            'lokasi' => 'Ruang Server Daop 6',
            'status' => Aset::ACTIVE,
        ]);

        // Buat DSP-01 berstatus draft (belum approved)
        $draftDsp01 = Document::create([
            'type' => 'dsp01',
            'requester_id' => $user->id,
            'status' => Document::DRAFT,
            'data' => [
                'tanggal_permohonan' => '2026-10-20',
                'nama_pemohon' => $user->name,
                'nip_pemohon' => $user->nip,
                'unit_kerja' => 'Daop 6 Yogyakarta',
            ],
            'items' => [[
                'nama_aset' => 'Server Dell PowerEdge R740',
                'jenis_aset' => 'Fisik',
                'id_aset' => 'AST-PULL-001',
                'alasan_pemusnahan' => 'Motherboard terbakar dan sudah melewati umur ekonomis',
            ]],
        ]);

        // Menarik dari DSP-01 yang belum approved harus ditolak (422)
        $this->actingAs($user, 'sanctum')
            ->getJson("/api/documents/{$draftDsp01->id}/pull?target_type=dsp02")
            ->assertUnprocessable();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/documents', [
                'type' => 'dsp02',
                'parent_id' => $draftDsp01->id,
                'data' => [
                    'tanggal_pelaksanaan' => '2026-10-25',
                    'waktu_pelaksanaan' => '10:00',
                ],
            ])
            ->assertUnprocessable();

        // Ubah DSP-01 menjadi approved lengkap dengan nomor dokumen
        $draftDsp01->update([
            'number' => 'PMH/0009/X/2026',
            'status' => Document::APPROVED,
            'completed_at' => now(),
        ]);
        $approvedDsp01 = $draftDsp01->fresh();

        // 1. Cek daftar DSP-01 approved di endpoint /api/documents/approved-dsp01
        $listRes = $this->actingAs($user, 'sanctum')
            ->getJson('/api/documents/approved-dsp01')
            ->assertOk();

        $this->assertCount(1, $listRes->json('data'));
        $this->assertSame($approvedDsp01->id, $listRes->json('data.0.id'));
        $this->assertSame('PMH/0009/X/2026', $listRes->json('data.0.dsp02_prefill.data.nomor_referensi'));
        $this->assertSame('SN-DELL-740', $listRes->json('data.0.dsp03_prefill.items.0.serial_nomor'));

        // 2. Tarik prefill DSP-02 dari DSP-01 approved
        $this->actingAs($user, 'sanctum')
            ->getJson("/api/documents/{$approvedDsp01->id}/pull?target_type=dsp02")
            ->assertOk()
            ->assertJsonPath('parent_id', $approvedDsp01->id)
            ->assertJsonPath('data.nomor_referensi', 'PMH/0009/X/2026')
            ->assertJsonPath('items.0.nama_aset', 'Server Dell PowerEdge R740')
            ->assertJsonPath('items.0.id_aset', 'AST-PULL-001');

        // 3. Buat dokumen DSP-02 hanya dengan mengirim dsp01_id (tanpa menulis ulang items)
        $dsp02Res = $this->actingAs($user, 'sanctum')
            ->postJson('/api/documents', [
                'type' => 'dsp02',
                'dsp01_id' => $approvedDsp01->id,
                'data' => [
                    'tanggal_pelaksanaan' => '2026-10-28',
                    'waktu_pelaksanaan' => '13:30',
                    'metode_pemusnahan' => 'Dihancurkan dengan mesin shredder',
                ],
            ])
            ->assertCreated()
            ->assertJsonPath('document.type', 'dsp02')
            ->assertJsonPath('document.parent_id', $approvedDsp01->id)
            ->assertJsonPath('document.parent_document.number', 'PMH/0009/X/2026')
            ->assertJsonPath('document.data.nomor_referensi', 'PMH/0009/X/2026')
            ->assertJsonPath('document.items.0.nama_aset', 'Server Dell PowerEdge R740')
            ->assertJsonPath('document.items.0.id_aset', 'AST-PULL-001')
            ->assertJsonPath('document.items.0.metode_pemusnahan', 'Dihancurkan dengan mesin shredder');

        // 4. Buat dokumen DSP-03 dengan menarik dari DSP-01 approved
        $dsp03Res = $this->actingAs($user, 'sanctum')
            ->postJson('/api/documents', [
                'type' => 'dsp03',
                'parent_id' => $approvedDsp01->id,
                'data' => [
                    'tanggal' => '2026-10-29',
                    'status_kondisi' => 'Dimusnahkan',
                    'saksi_1' => 'Budi Santoso, S.Kom.',
                    'saksi_2' => 'Siti Aminah, S.T.',
                ],
            ])
            ->assertCreated()
            ->assertJsonPath('document.type', 'dsp03')
            ->assertJsonPath('document.parent_id', $approvedDsp01->id)
            ->assertJsonPath('document.parent_document.number', 'PMH/0009/X/2026')
            ->assertJsonPath('document.items.0.nama_barang', 'Server Dell PowerEdge R740')
            ->assertJsonPath('document.items.0.no_inventaris', 'AST-PULL-001')
            ->assertJsonPath('document.items.0.serial_nomor', 'SN-DELL-740')
            ->assertJsonPath('document.items.0.keterangan', 'Motherboard terbakar dan sudah melewati umur ekonomis');
    }

    public function test_all_modules_support_csv_and_rows_import_and_templates(): void
    {
        $superAdmin = User::factory()->create([
            'role' => User::ROLE_SUPER_ADMIN,
            'name' => 'Super Admin Import',
            'nip' => '99990001',
            'jabatan' => 'VP TI',
            'unit_kerja' => 'Kantor Pusat Bandung',
        ]);

        // 1. Cek unduh template CSV untuk seluruh modul dokumen
        foreach (['dsp01', 'dsp02', 'dsp03', 'ho01', 'ho02'] as $docType) {
            $this->actingAs($superAdmin, 'sanctum')
                ->get("/api/documents/import-template?type={$docType}")
                ->assertOk()
                ->assertHeader('content-type', 'text/csv; charset=UTF-8');
        }

        // 2. Import DSP-01 via upload file CSV
        $csvDsp01 = implode("\n", [
            'nama_aset,jenis_aset,id_aset,alasan_pemusnahan,tanggal_permohonan,unit_kerja',
            'PC All in One HP,Fisik,AST-IMP-101,Motherboard rusak berat,2026-10-30,Daop 2 Bandung',
            'Router Mikrotik CCR,Jaringan,AST-IMP-102,Port mati karena petir,2026-10-30,Daop 2 Bandung',
        ]);
        $fileDsp01 = UploadedFile::fake()->createWithContent('import-dsp01.csv', $csvDsp01);

        $this->actingAs($superAdmin, 'sanctum')
            ->post('/api/documents/import', [
                'type' => 'dsp01',
                'file' => $fileDsp01,
            ])
            ->assertCreated()
            ->assertJsonPath('total_rows', 2)
            ->assertJsonPath('document.type', 'dsp01')
            ->assertJsonPath('document.items.0.id_aset', 'AST-IMP-101')
            ->assertJsonPath('document.items.1.id_aset', 'AST-IMP-102');

        // 3. Import DSP-02, DSP-03, HO-01, dan HO-02
        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/documents/import', [
                'type' => 'dsp02',
                'rows' => [[
                    'nama_aset' => 'PC All in One HP',
                    'jenis_aset' => 'Fisik',
                    'id_aset' => 'AST-IMP-101',
                    'metode_pemusnahan' => 'Penghancuran fisik',
                    'tanggal_pelaksanaan' => '2026-10-31',
                    'waktu_pelaksanaan' => '09:30',
                    'lokasi' => 'Bandung',
                ]],
            ])
            ->assertCreated()
            ->assertJsonPath('document.type', 'dsp02');

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/documents/import', [
                'type' => 'dsp03',
                'rows' => [[
                    'nama_barang' => 'PC All in One HP',
                    'jumlah' => 1,
                    'serial_nomor' => 'SN-HP-101',
                    'no_inventaris' => 'AST-IMP-101',
                    'lokasi_aset' => 'Bandung',
                    'keterangan' => 'Dimusnahkan sesuai BAP',
                    'tanggal' => '2026-10-31',
                ]],
            ])
            ->assertCreated()
            ->assertJsonPath('document.type', 'dsp03');

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/documents/import', [
                'type' => 'ho01',
                'rows' => [[
                    'nama_barang' => 'Laptop MacBook Pro',
                    'brand_series' => 'M3 Pro',
                    'no_inventaris' => 'INV-HO-01',
                    'serial_number' => 'SN-MBP-01',
                    'keterangan' => 'Unit baru',
                    'penerima_nama' => 'Pegawai Penerima',
                    'penerima_nipp' => '19980011',
                    'penerima_jabatan' => 'Staff Desain',
                ]],
            ])
            ->assertCreated()
            ->assertJsonPath('document.type', 'ho01');

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/documents/import', [
                'type' => 'ho02',
                'rows' => [[
                    'nama_aplikasi' => 'SAP KAI',
                    'username' => 'sap.user01',
                    'password' => 'SangatRahasia123',
                    'keperluan' => 'Operasional ERP',
                    'penerima_nama' => 'Pegawai ERP',
                    'penerima_nipp_identitas' => '19980022',
                    'penerima_jabatan_instansi' => 'Unit Keuangan',
                ]],
            ])
            ->assertCreated()
            ->assertJsonPath('document.type', 'ho02');

        // 4. Import Master Aset, Buku Tamu, User, dan Jabatan
        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/assets/import', [
                'rows' => [[
                    'kode_aset' => 'AST-MASTER-01',
                    'nama' => 'Firewall Fortinet',
                    'tipe' => 'Jaringan',
                    'nomor_seri' => 'SN-FG-100F',
                    'lokasi' => 'Data Center',
                ]],
            ])
            ->assertCreated()
            ->assertJsonPath('total_imported', 1);

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/visitors/import', [
                'rows' => [[
                    'visit_date' => '2026-10-30',
                    'visitor_card_no' => 'BT-IMP-01',
                    'name' => 'Tamu Vendor',
                    'institution' => 'PT Mitra TI',
                    'purpose' => 'Instalasi Server',
                    'host_name' => 'Budi Santoso',
                    'time_in' => '08:30',
                ]],
            ])
            ->assertCreated()
            ->assertJsonPath('total_imported', 1);

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/users/import', [
                'rows' => [[
                    'nip' => '19998877',
                    'name' => 'Pegawai Hasil Import',
                    'jabatan' => 'Staff TI',
                    'unit_kerja' => 'Bandung',
                    'role' => 'user',
                    'password' => 'Password123!',
                ]],
            ])
            ->assertCreated()
            ->assertJsonPath('total_imported', 1);

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/positions/import', [
                'rows' => [[
                    'kode' => 'SPV_TI',
                    'nama' => 'Supervisor TI',
                    'is_approver' => true,
                    'urutan' => 5,
                ]],
            ])
            ->assertCreated()
            ->assertJsonPath('total_imported', 1);
    }

    public function test_assets_can_be_imported_and_managed_with_daop_excel_template_fields(): void
    {
        $admin = User::factory()->create([
            'role' => User::ROLE_ADMIN,
            'name' => 'Admin Aset Daop 6',
        ]);

        // 1. Cek template import aset memiliki kolom sesuai Excel Daop 6
        $templateRes = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/assets/import-template?format=json')
            ->assertOk();

        $this->assertSame([
            'CI ID+',
            'Product Name+',
            'Manufacturer',
            'Serial Number',
            'Status*',
            'Tier 1',
            'Tier 2',
            'Tier 3',
            'Company+',
            'Site+',
        ], $templateRes->json('headers'));

        // 2. Import CSV dengan struktur persis seperti Excel Aset Daop 6 (termasuk baris judul atas & footer bawah)
        $csvDaop = implode("\n", [
            'Asset Daop 6,,,,,,,,,', 'CI ID+,Product Name+,Manufacturer,Serial Number,Status*,Tier 1,Tier 2,Tier 3,Company+,Site+', 'IT.045.0120.1.B060.00001,8U,IndoRack,WM_PAM DAOP,Deployed,Hardware,Data Center,Rack Server / wallmount,PT Kereta Api Indonesia (Persero),9160 - Information Sys', 'IT.045.0120.1.B060.00002,Switch Core,Cisco,SN-CISCO-01,End of Life,Network,Switch,Core Switch,PT Kereta Api Indonesia (Persero),9160 - Sta. LPN', '"Oct 1, 2026 10:21 AM",,,,,,,,,',
        ]);
        $csvFile = UploadedFile::fake()->createWithContent('Aset_daop_6.csv', $csvDaop);

        $importRes = $this->actingAs($admin, 'sanctum')
            ->post('/api/assets/import', [
                'file' => $csvFile,
            ])
            ->assertCreated()
            ->assertJsonPath('total_imported', 2);

        $this->assertDatabaseHas('aset', [
            'kode_aset' => 'IT.045.0120.1.B060.00001',
            'nama' => '8U',
            'merk_tipe' => 'IndoRack',
            'nomor_seri' => 'WM_PAM DAOP',
            'status' => Aset::ACTIVE,
            'status_ci' => 'Deployed',
            'tipe' => 'Fisik',
            'tier_1' => 'Hardware',
            'tier_2' => 'Data Center',
            'tier_3' => 'Rack Server / wallmount',
            'company' => 'PT Kereta Api Indonesia (Persero)',
            'lokasi' => '9160 - Information Sys',
        ]);

        $this->assertDatabaseHas('aset', [
            'kode_aset' => 'IT.045.0120.1.B060.00002',
            'nama' => 'Switch Core',
            'merk_tipe' => 'Cisco',
            'status' => Aset::ACTIVE,
            'status_ci' => 'End of Life',
            'tipe' => 'Jaringan',
            'tier_1' => 'Network',
            'tier_2' => 'Switch',
            'tier_3' => 'Core Switch',
            'lokasi' => '9160 - Sta. LPN',
        ]);

        // 3. Buat dan filter aset menggunakan field template Excel
        $createRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/assets', [
                'ci_id' => 'IT.045.0999.1.B060.00099',
                'product_name' => '12U Wallmount',
                'manufacturer' => 'IndoRack',
                'serial_number' => 'SN-WALL-99',
                'status' => 'In Inventory',
                'tier_1' => 'Hardware',
                'tier_2' => 'Data Center',
                'tier_3' => 'Rack Server / wallmount',
                'company' => 'PT Kereta Api Indonesia (Persero)',
                'site' => '9160 - Sta. SLO',
            ])
            ->assertCreated()
            ->assertJsonPath('asset.ci_id', 'IT.045.0999.1.B060.00099')
            ->assertJsonPath('asset.product_name', '12U Wallmount')
            ->assertJsonPath('asset.manufacturer', 'IndoRack')
            ->assertJsonPath('asset.status_ci', 'In Inventory')
            ->assertJsonPath('asset.tier_1', 'Hardware')
            ->assertJsonPath('asset.tier_2', 'Data Center')
            ->assertJsonPath('asset.tier_3', 'Rack Server / wallmount')
            ->assertJsonPath('asset.company', 'PT Kereta Api Indonesia (Persero)')
            ->assertJsonPath('asset.site', '9160 - Sta. SLO')
            ->assertJsonPath('asset.jenis_aset', 'Fisik');

        // Filter berdasarkan tier_2 dan status_ci
        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/assets?tier_2=Switch&status=End of Life')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.ci_id', 'IT.045.0120.1.B060.00002');
    }

    public function test_document_reference_number_is_generated_automatically_and_resets_per_month(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER]);

        // 1. Dokumen 1 di bulan Oktober 2026 -> sequence 0001 (0001/10/2026)
        $docOct1 = $this->actingAs($user, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp01',
            'data' => [
                'tanggal_permohonan' => '2026-10-05',
                'nama_pemohon' => 'Budi Santoso',
            ],
            'items' => [[
                'nama_aset' => 'PC Dell',
                'jenis_aset' => 'Fisik',
                'id_aset' => 'AST-OCT-01',
                'alasan_pemusnahan' => 'Rusak',
            ]],
        ])->assertCreated();

        $this->assertSame('0001/10/2026', $docOct1->json('document.number'));
        $this->assertSame('0001/10/2026', $docOct1->json('document.data.nomor_referensi'));

        // 2. Dokumen 2 di bulan Oktober 2026 -> sequence berlanjut ke 0002 (0002/10/2026)
        $docOct2 = $this->actingAs($user, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp01',
            'data' => [
                'tanggal_permohonan' => '2026-10-20',
                'nama_pemohon' => 'Budi Santoso',
            ],
            'items' => [[
                'nama_aset' => 'PC HP',
                'jenis_aset' => 'Fisik',
                'id_aset' => 'AST-OCT-02',
                'alasan_pemusnahan' => 'Rusak total',
            ]],
        ])->assertCreated();

        $this->assertSame('0002/10/2026', $docOct2->json('document.number'));
        $this->assertSame('0002/10/2026', $docOct2->json('document.data.nomor_referensi'));

        // 3. Dokumen 3 di bulan November 2026 -> berganti bulan, nomor urut kembali ke 1 (0001/11/2026)
        $docNov1 = $this->actingAs($user, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp01',
            'data' => [
                'tanggal_permohonan' => '2026-11-02',
                'nama_pemohon' => 'Budi Santoso',
            ],
            'items' => [[
                'nama_aset' => 'Switch Cisco',
                'jenis_aset' => 'Jaringan',
                'id_aset' => 'AST-NOV-01',
                'alasan_pemusnahan' => 'Mati total',
            ]],
        ])->assertCreated();

        $this->assertSame('0001/11/2026', $docNov1->json('document.number'));
        $this->assertSame('0001/11/2026', $docNov1->json('document.data.nomor_referensi'));

        // 4. Dokumen 4 di bulan Desember 2026 -> berganti bulan lagi, nomor urut kembali ke 1 (0001/12/2026)
        $docDec1 = $this->actingAs($user, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp01',
            'data' => [
                'tanggal_permohonan' => '2026-12-15',
                'nama_pemohon' => 'Budi Santoso',
            ],
            'items' => [[
                'nama_aset' => 'Router Mikrotik',
                'jenis_aset' => 'Jaringan',
                'id_aset' => 'AST-DEC-01',
                'alasan_pemusnahan' => 'Discontinue',
            ]],
        ])->assertCreated();

        $this->assertSame('0001/12/2026', $docDec1->json('document.number'));
        $this->assertSame('0001/12/2026', $docDec1->json('document.data.nomor_referensi'));

        // 5. Endpoint GET /api/documents/reference-number untuk cek nomor referensi berikutnya
        $refResNov = $this->actingAs($user, 'sanctum')
            ->getJson('/api/documents/reference-number?type=dsp01&date=2026-11-20')
            ->assertOk();
        $this->assertSame('0002/11/2026', $refResNov->json('nomor_referensi'));

        $refResDec = $this->actingAs($user, 'sanctum')
            ->getJson('/api/documents/reference-number?type=dsp01&date=2026-12-25')
            ->assertOk();
        $this->assertSame('0002/12/2026', $refResDec->json('nomor_referensi'));

        $refResJan = $this->actingAs($user, 'sanctum')
            ->getJson('/api/documents/reference-number?type=dsp01&date=2027-01-10')
            ->assertOk();
        $this->assertSame('0001/01/2027', $refResJan->json('nomor_referensi'));

        // 6. Cek format konsisten sederhana (0001/01/2026) tanpa prefix di seluruh modul
        $refBap = $this->actingAs($user, 'sanctum')
            ->getJson('/api/documents/reference-number?type=dsp02&date=2026-01-15')
            ->assertOk();
        $this->assertSame('0001/01/2026', $refBap->json('nomor_referensi'));

        $refPnh = $this->actingAs($user, 'sanctum')
            ->getJson('/api/documents/reference-number?type=dsp03&date=2026-02-15')
            ->assertOk();
        $this->assertSame('0001/02/2026', $refPnh->json('nomor_referensi'));

        $refBst = $this->actingAs($user, 'sanctum')
            ->getJson('/api/documents/reference-number?type=ho01&date=2026-03-15')
            ->assertOk();
        $this->assertSame('0001/03/2026', $refBst->json('nomor_referensi'));

        $refBsu = $this->actingAs($user, 'sanctum')
            ->getJson('/api/documents/reference-number?type=ho02&date=2026-04-15')
            ->assertOk();
        $this->assertSame('0001/04/2026', $refBsu->json('nomor_referensi'));
    }

    public function test_asset_ci_statuses_and_destruction_lifecycle(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('signatures/requester.png', 'signature');
        Storage::disk('local')->put('signatures/approver.png', 'signature');

        $requester = User::factory()->create(['role' => User::ROLE_USER, 'signature_path' => 'signatures/requester.png']);
        $approver = User::factory()->create(['role' => User::ROLE_ADMIN, 'signature_path' => 'signatures/approver.png']);

        // 1. Uji resolusi status CI resmi: Deployed, End of Life, In Inventory, In Repair, On Loan
        $resolvedDep = Aset::resolveStatuses('active', 'Deployed');
        $this->assertSame(Aset::ACTIVE, $resolvedDep['status']);
        $this->assertSame('Deployed', $resolvedDep['status_ci']);

        $resolvedEol = Aset::resolveStatuses('active', 'End of Life');
        $this->assertSame(Aset::ACTIVE, $resolvedEol['status']);
        $this->assertSame('End of Life', $resolvedEol['status_ci']);

        $resolvedInv = Aset::resolveStatuses('active', 'In Inventory');
        $this->assertSame(Aset::ACTIVE, $resolvedInv['status']);
        $this->assertSame('In Inventory', $resolvedInv['status_ci']);

        $resolvedRep = Aset::resolveStatuses('active', 'In Repair');
        $this->assertSame(Aset::ACTIVE, $resolvedRep['status']);
        $this->assertSame('In Repair', $resolvedRep['status_ci']);

        $resolvedLoan = Aset::resolveStatuses('active', 'On Loan');
        $this->assertSame(Aset::ACTIVE, $resolvedLoan['status']);
        $this->assertSame('On Loan', $resolvedLoan['status_ci']);

        // 2. Sinkronisasi dua arah: jika destroyed, status_ci otomatis 'Destroyed' dan status 'destroyed'
        $asset1 = Aset::create([
            'kode_aset' => 'AST-CI-001',
            'nama' => 'Switch Cisco Core',
            'status' => Aset::ACTIVE,
            'status_ci' => 'Deployed',
        ]);
        $this->assertFalse($asset1->is_destroyed);

        $asset1->update(['status' => Aset::DESTROYED]);
        $this->assertSame('Destroyed', $asset1->fresh()->status_ci);
        $this->assertTrue($asset1->fresh()->is_destroyed);

        $asset2 = Aset::create([
            'kode_aset' => 'AST-CI-002',
            'nama' => 'Server Dell Tua',
            'status' => Aset::ACTIVE,
            'status_ci' => 'End of Life',
        ]);
        $asset2->update(['status_ci' => 'Destroyed']);
        $this->assertSame(Aset::DESTROYED, $asset2->fresh()->status);
        $this->assertTrue($asset2->fresh()->is_destroyed);

        // 3. Lifecycle approval DSP-02: mengubah status aset ke destroyed & status_ci ke Destroyed
        $assetForDsp02 = Aset::create([
            'kode_aset' => 'AST-SCRAP-999',
            'nama' => 'Access Point Rusak',
            'status' => Aset::ACTIVE,
            'status_ci' => 'In Repair',
        ]);

        $createBap = $this->actingAs($requester, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp02',
            'submit' => true,
            'approver_id' => $approver->id,
            'signature_pin' => '123456',
            'data' => [
                'tanggal_pelaksanaan' => now()->toDateString(),
                'waktu_pelaksanaan' => '10:00',
                'metode_pemusnahan' => 'Pemusnahan Fisik',
                'lokasi' => 'Daop 6',
                'konfirmasi_backup' => true,
            ],
            'items' => [[
                'nama_aset' => 'Access Point Rusak',
                'jenis_aset' => 'Fisik',
                'id_aset' => 'AST-SCRAP-999',
                'metode_pemusnahan' => 'Pemusnahan Fisik',
                'asset_id' => $assetForDsp02->id,
            ]],
        ])->assertCreated();

        $bapDocId = $createBap->json('document.id');

        $this->actingAs($approver, 'sanctum')->postJson("/api/documents/{$bapDocId}/action", [
            'action' => 'approve',
            'pin' => '123456',
        ])->assertOk();

        $freshScrapped = $assetForDsp02->fresh();
        $this->assertSame(Aset::DESTROYED, $freshScrapped->status);
        $this->assertSame('Destroyed', $freshScrapped->status_ci);
        $this->assertTrue($freshScrapped->is_destroyed);

        // 4. Aset yang dihancurkan tidak dapat diajukan di dokumen baru
        $this->actingAs($requester, 'sanctum')->postJson('/api/documents', [
            'type' => 'dsp01',
            'submit' => true,
            'approver_id' => $approver->id,
            'signature_pin' => '123456',
            'data' => [
                'tanggal_permohonan' => now()->toDateString(),
                'nama_pemohon' => 'Tester',
                'unit_kerja' => 'TI',
            ],
            'items' => [[
                'nama_aset' => 'Access Point Rusak',
                'jenis_aset' => 'Fisik',
                'id_aset' => 'AST-SCRAP-999',
                'alasan_pemusnahan' => 'Rusak berat',
            ]],
        ])->assertStatus(422)
            ->assertJsonValidationErrors('items');

        // 5. Endpoint GET /api/assets?exclude_destroyed=1 menyaring aset yang sudah dimusnahkan
        $resAssets = $this->actingAs($requester, 'sanctum')
            ->getJson('/api/assets?exclude_destroyed=1')
            ->assertOk();

        $codes = collect($resAssets->json('data'))->pluck('kode_aset')->all();
        $this->assertNotContains('AST-SCRAP-999', $codes);
        $this->assertNotContains('AST-CI-001', $codes);
        $this->assertNotContains('AST-CI-002', $codes);
    }
}
