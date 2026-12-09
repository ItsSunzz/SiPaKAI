<?php

namespace Database\Seeders;

use App\Models\Jabatan;
use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Akun contoh untuk development & sinkronisasi master jabatan.
     */
    public function run(): void
    {
        // 1. Pastikan master jabatan ada sesuai tabel 'jabatan'
        $positions = [
            'STAFF' => ['nama' => 'Staff / Pegawai', 'is_approver' => false, 'urutan' => 1],
            'ASMEN' => ['nama' => 'Asisten Manager', 'is_approver' => true, 'urutan' => 2],
            'MANAGER' => ['nama' => 'Manager', 'is_approver' => true, 'urutan' => 3],
            'KDAOP' => ['nama' => 'Kepala Daop', 'is_approver' => true, 'urutan' => 4],
            'VP' => ['nama' => 'Vice President', 'is_approver' => true, 'urutan' => 5],
        ];

        $jabatanIds = [];
        foreach ($positions as $kode => $attr) {
            $j = Jabatan::firstOrCreate(
                ['kode' => $kode],
                $attr + ['is_active' => true]
            );
            $jabatanIds[$kode] = $j->id;
        }

        // 2. Akun default
        $users = [
            [
                'nip' => '100001',
                'name' => 'Bambang Suryo Pratama',
                'jabatan_kode' => 'MANAGER',
                'unit_kerja' => 'Unit Kantor Pusat',
                'role' => User::ROLE_SUPER_ADMIN,
            ],
            [
                'nip' => '100002',
                'name' => 'Siti Nurhaliza Rahayu',
                'jabatan_kode' => 'STAFF',
                'unit_kerja' => 'Unit Kantor Pusat',
                'role' => User::ROLE_ADMIN,
            ],
            [
                'nip' => '100003',
                'name' => 'Ahmad Fauzi Setiawan',
                'jabatan_kode' => 'ASMEN',
                'unit_kerja' => 'Unit Kantor Pusat',
                'role' => User::ROLE_ADMIN,
            ],
            [
                'nip' => '100004',
                'name' => 'Hendra Gunawan',
                'jabatan_kode' => 'KDAOP',
                'unit_kerja' => 'Daop 1 Jakarta',
                'role' => User::ROLE_ADMIN,
            ],
            [
                'nip' => '100005',
                'name' => 'Raden Dwi Cahyono',
                'jabatan_kode' => 'VP',
                'unit_kerja' => 'Unit Kantor Pusat',
                'role' => User::ROLE_ADMIN,
            ],
            [
                'nip' => '200001',
                'name' => 'Dimas Arya Pratama',
                'jabatan_kode' => 'STAFF',
                'unit_kerja' => 'Unit TI & Sistem Informasi',
                'role' => User::ROLE_USER,
            ],
        ];

        foreach ($users as $u) {
            $jabatanId = $jabatanIds[$u['jabatan_kode']] ?? null;

            $existing = User::where('nip', $u['nip'])->first();
            if ($existing) {
                // Perbarui jabatan_id jika belum terisi
                if (! $existing->jabatan_id && $jabatanId) {
                    $existing->update(['jabatan_id' => $jabatanId]);
                }
            } else {
                User::create([
                    'nip' => $u['nip'],
                    'nama' => $u['name'],
                    'jabatan_id' => $jabatanId,
                    'unit_kerja' => $u['unit_kerja'],
                    'role' => $u['role'],
                    'password' => 'password123',
                    'is_active' => true,
                ]);
            }
        }
    }
}
