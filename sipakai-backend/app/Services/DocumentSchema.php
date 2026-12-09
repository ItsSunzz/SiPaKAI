<?php

namespace App\Services;

/**
 * Sumber tunggal definisi form (Module 2 & 3): label, aturan validasi, dan kolom tabel.
 * Dipakai untuk validasi API dan render PDF.
 */
class DocumentSchema
{
    public const JENIS_ASET = 'Fisik,Jaringan,Informasi,Informasi HC,Informasi SC';

    public static function types(): array
    {
        return array_keys(self::all());
    }

    public static function get(?string $type): array
    {
        return self::all()[$type] ?? abort(422, 'Jenis dokumen tidak dikenal.');
    }

    /** Aturan validasi Laravel untuk payload {data:{}, items:[]}. */
    public static function rules(?string $type = null): array
    {
        $baseRules = [
            'data' => ['required', 'array'],
            'data.verifikator_1_id' => ['nullable', 'integer'],
            'data.verifikator_2_id' => ['nullable', 'integer'],
            'data.verifikator_3_id' => ['nullable', 'integer'],
            'data.verifikator_4_id' => ['nullable', 'integer'],
            'data.approval_chain' => ['nullable', 'array'],
            'data.approval_chain.*' => ['nullable', 'integer'],
            'data.nomor_referensi' => ['nullable', 'string', 'max:100'],
            'data.lokasi' => ['nullable', 'string', 'max:150'],
            'data.catatan_revisi' => ['nullable', 'string', 'max:1000'],
            'data.revisi_ke' => ['nullable', 'integer', 'min:0'],
            'data.riwayat_revisi' => ['nullable', 'array'],
            'items' => ['required', 'array', 'min:1'],
            'parent_id' => ['nullable', 'integer', 'exists:dokumen,id'],
            'dsp01_id' => ['nullable', 'integer', 'exists:dokumen,id'],
            'source_document_id' => ['nullable', 'integer', 'exists:dokumen,id'],
            'penyerah_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'penyerah_nip' => ['nullable', 'string', 'max:50'],
            'approver_nip' => ['nullable', 'string', 'max:50'],
            'signature_pin' => ['nullable', 'string'],
        ];

        if (! $type || ! isset(self::all()[$type])) {
            return $baseRules;
        }

        $def = self::all()[$type];
        $rules = $baseRules;

        foreach ($def['header'] as $key => [$label, $rule]) {
            $rules['data.'.$key] = $rule;
        }
        foreach ($def['items'] as $key => [$label, $rule]) {
            $rules['items.*.'.$key] = $rule;
        }

        return $rules;
    }

    public static function all(): array
    {

        return [
            // DSP-01 Permohonan Pemusnahan
            'dsp01' => [
                'title' => 'Permohonan Pemusnahan Aset',
                'prefix' => 'PMH',
                'header' => [
                    'tanggal_permohonan' => ['Tanggal Permohonan', 'required|date'],
                    'nama_pemohon' => ['Nama Pemohon', 'nullable|string|max:150'],
                    'nip_pemohon' => ['NIP Pemohon', 'nullable|string|max:50'],
                    'unit_kerja' => ['Unit Kerja', 'nullable|string|max:150'],
                    'catatan_revisi' => ['Catatan Revisi', 'nullable|string|max:1000'],
                ],
                'items' => [
                    'nama_aset' => ['Nama Aset', 'required|string|max:255'],
                    'jenis_aset' => ['Jenis Aset', 'required|in:'.self::JENIS_ASET],
                    'id_aset' => ['ID Aset', 'required|string|max:100'],
                    'alasan_pemusnahan' => ['Alasan Pemusnahan', 'required|string|max:1000'],
                ],
            ],

            // DSP-02 Berita Acara Pemusnahan
            'dsp02' => [
                'title' => 'Berita Acara Pemusnahan Aset',
                'prefix' => 'BAP',
                'header' => [
                    'business_area' => ['Business Area', 'nullable|string|max:150'],
                    'tanggal_pelaksanaan' => ['Hari & Tanggal Pelaksanaan', 'required|date'],
                    'waktu_pelaksanaan' => ['Waktu / Jam Pelaksanaan', 'required|date_format:H:i'],
                    'lokasi' => ['Lokasi / Unit Kerja', 'required|string|max:255'],
                    'konfirmasi_backup' => ['Konfirmasi Backup Data & Lisensi', 'required|accepted'],
                ],
                'items' => [
                    'nama_aset' => ['Nama Aset', 'required|string|max:255'],
                    'jenis_aset' => ['Jenis Aset', 'required|in:'.self::JENIS_ASET],
                    'id_aset' => ['ID Aset', 'required|string|max:100'],
                    'metode_pemusnahan' => ['Metode Pemusnahan', 'required|string|max:255'],
                ],
            ],

            // DSP-03 Form Penghapusan Aset TI
            'dsp03' => [
                'title' => 'Form Penghapusan Aset TI',
                'prefix' => 'PNH',
                'header' => [
                    'tanggal' => ['Hari & Tanggal', 'required|date'],
                    'nama_pelaksana' => ['Nama Pelaksana', 'required|string|max:150'],
                    'nipp_pelaksana' => ['NIPP Pelaksana', 'required|string|max:50'],
                    'jabatan_pelaksana' => ['Jabatan Pelaksana', 'required|string|max:150'],
                    'lokasi' => ['Lokasi', 'required|string|max:255'],
                    'status_kondisi' => ['Status Kondisi Aset', 'required|in:Dimusnahkan,Tidak Layak-Rusak,Tidak Layak/Rusak'],
                    'saksi' => ['Daftar Nama Saksi', ['nullable']],
                    'saksi_1' => ['Nama Saksi 1', 'nullable|string|max:255'],
                    'saksi_2' => ['Nama Saksi 2', 'nullable|string|max:255'],
                ],
                'items' => [
                    'nama_barang' => ['Nama Barang', 'required|string|max:255'],
                    'jumlah' => ['Jumlah', 'required|integer|min:1'],
                    'serial_nomor' => ['Serial Nomor', 'nullable|string|max:100'],
                    'no_inventaris' => ['No. Inventaris', 'nullable|string|max:100'],
                    'lokasi_aset' => ['Lokasi Aset', 'nullable|string|max:255'],
                    'keterangan' => ['Keterangan', 'nullable|string|max:500'],
                ],
            ],

            // HO-01 BAST Barang
            'ho01' => [
                'title' => 'Berita Acara Serah Terima Barang',
                'prefix' => 'BST',
                'header' => [
                    'tanggal_serah_terima' => ['Tanggal Serah Terima', 'required|date'],
                    'tempat_serah_terima' => ['Tempat Serah Terima', 'required|string|max:255'],
                    'nama_unit' => ['Nama Unit', 'required|string|max:150'],
                    'wilayah' => ['Wilayah', 'required|string|max:150'],
                    'penyerah' => ['Pihak Penyerah', 'required|array'],
                    'penyerah.nama' => ['Nama Penyerah', 'required|string|max:150'],
                    'penyerah.nipp' => ['NIPP', 'required|string|max:50'],
                    'penyerah.jabatan' => ['Jabatan', 'required|string|max:150'],
                    'penyerah.tempat_kedudukan' => ['Tempat Kedudukan', 'required|string|max:150'],
                    'penyerah.personal_area' => ['Personal Area', 'required|string|max:150'],
                    'penerima' => ['Pihak Penerima', 'required|array'],
                    'penerima.nama' => ['Nama Penerima', 'required|string|max:150'],
                    'penerima.nipp' => ['NIPP', 'required|string|max:50'],
                    'penerima.jabatan' => ['Jabatan', 'required|string|max:150'],
                    'penerima.tempat_kedudukan' => ['Tempat Kedudukan', 'required|string|max:150'],
                    'penerima.personal_area' => ['Personal Area', 'required|string|max:150'],
                    'penerima.owner_responsible' => ['Owner Responsible', 'nullable|string|max:150'],
                    'penerima.custodian' => ['Custodian', 'nullable|string|max:150'],
                ],
                'items' => [
                    'nama_barang' => ['Nama Barang', 'required|string|max:255'],
                    'brand_series' => ['Brand / Series', 'nullable|string|max:150'],
                    'no_inventaris' => ['No. Inventaris', 'required|string|max:100'],
                    'serial_number' => ['Serial Number', 'nullable|string|max:100'],
                    'keterangan' => ['Keterangan', 'nullable|string|max:500'],
                ],
            ],

            // HO-02 BAST User Aplikasi
            'ho02' => [
                'title' => 'Berita Acara Serah Terima User Aplikasi',
                'prefix' => 'BSU',
                'header' => [
                    'penyerah' => ['Pihak Penyerah', 'required|array'],
                    'penyerah.nama' => ['Nama Penyerah', 'required|string|max:150'],
                    'penyerah.nipp' => ['NIPP', 'required|string|max:50'],
                    'penyerah.jabatan' => ['Jabatan', 'required|string|max:150'],
                    'penyerah.tempat_kedudukan' => ['Tempat Kedudukan', 'required|string|max:150'],
                    'penyerah.personal_area' => ['Personal Area', 'required|string|max:150'],
                    'penerima' => ['Pihak Penerima', 'required|array'],
                    'penerima.nama' => ['Nama Penerima', 'required|string|max:150'],
                    'penerima.nipp_identitas' => ['NIPP / No. Identitas (KTP/Paspor)', 'required|string|max:50'],
                    'penerima.nipp' => ['NIPP', 'nullable|string|max:50'],
                    'penerima.jabatan_instansi' => ['Jabatan / Instansi', 'required|string|max:200'],
                    'penerima.jabatan' => ['Jabatan', 'nullable|string|max:200'],
                    'penerima.tempat_kedudukan' => ['Tempat Kedudukan', 'nullable|string|max:150'],
                    'penerima.personal_area' => ['Personal Area', 'nullable|string|max:150'],
                    'penerima.owner_responsible' => ['Owner Responsible', 'nullable|string|max:150'],
                    'penerima.custodian' => ['Custodian', 'nullable|string|max:150'],
                    'keperluan' => ['Keperluan', 'required|string|max:1000'],
                    'masa_aktif_mulai' => ['Masa Aktif Mulai', 'required|date'],
                    'masa_aktif_sampai' => ['Masa Aktif s/d', 'required|date|after_or_equal:data.masa_aktif_mulai'],
                    'masa_aktif_selesai' => ['Masa Aktif Selesai', 'nullable|date'],
                    'masa_aktif' => ['Masa Aktif', 'nullable|array'],
                    'accounts' => ['Daftar Akun', 'nullable|array'],
                    'metode_ttd' => ['Metode Tanda Tangan', 'nullable|string|in:otomatis,manual'],
                    'template' => ['Varian Template', 'nullable|string|max:50'],
                ],
                'items' => [
                    'nama_aplikasi' => ['Nama Aplikasi', 'required|string|max:150'],
                    'username' => ['Username', 'required|string|max:150'],
                    'password' => ['Password', 'required|string|max:255'],
                ],
            ],
        ];
    }
}
