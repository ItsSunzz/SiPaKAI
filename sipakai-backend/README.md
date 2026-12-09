# SIPAKAI Backend (Laravel 12 + Sanctum + DomPDF)

Backend API untuk **SIPAKAI (Sistem Informasi Pengelolaan & Administrasi KAI)**.

## Prasyarat Lingkungan (Local PC)

- **PHP**: Versi `>= 8.2` (disarankan PHP 8.2 atau 8.3)
  - Pastikan ekstensi berikut aktif di `php.ini`: `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `gd` (wajib untuk DomPDF dan tanda tangan digital).
- **Composer**: Versi `>= 2.x`
- **Database**: MySQL `>= 8.0` atau MariaDB `>= 10.4` (bisa menggunakan Laragon / XAMPP)

## Panduan Instalasi (Setelah Clone dari GitHub)

```bash
# 1. Masuk ke folder backend
cd sipakai-backend

# 2. Pasang dependensi PHP via Composer
composer install

# 3. Salin file environment konfigurasi
cp .env.example .env
# Catatan untuk Windows PowerShell jika 'cp' tidak dikenali:
# copy .env.example .env

# 4. Generate application key Laravel
php artisan key:generate

# 5. Konfigurasi Database di file .env
# Buat database baru bernama 'sipakai' di MySQL (misal via HeidiSQL / phpMyAdmin),
# lalu pastikan kredensial DB di file .env sudah sesuai:
# DB_CONNECTION=mysql
# DB_HOST=127.0.0.1
# DB_PORT=3306
# DB_DATABASE=sipakai
# DB_USERNAME=root
# DB_PASSWORD=

# 6. Jalankan migrasi dan seeder awal
php artisan migrate --seed

# 7. Buat symbolic link storage (untuk upload berkas & TTD)
php artisan storage:link

# 8. Jalankan local development server
php artisan serve
```

Server backend akan berjalan di `http://127.0.0.1:8000`. Dokumentasi API Swagger/Scramble dapat diakses di `http://127.0.0.1:8000/docs/api`.

Akun seed (password `password123`, ganti sebelum produksi):
`100001` Super Admin, `100002` Admin, `100003` Asmen, `100004` KDaop, `100005` VP, `200001` User.

## Pemetaan spesifikasi -> endpoint

| ID | Endpoint |
|----|----------|
| AUTH-01 | `POST /api/auth/login` `{nip, password, role?}` -> token Bearer + daftar menu; `GET /api/auth/me` |
| AUTH-02 (Nice to Have) | `POST /api/auth/register` (aktif jika `SIPAKAI_ALLOW_SELF_REGISTER=true`, role dipaksa `user`); Super Admin membuat user via `POST /api/users` |
| AUTH-03 | `POST /api/profile/signature` (multipart: `signature` JPG/PNG, `password`, `pin?`, `signature_type` basah/bse), `GET/DELETE /api/profile/signature` |
| DSP-01/02/03, HO-01/02 | `POST /api/documents` dengan `type` = `dsp01`/`dsp02`/`dsp03`/`ho01`/`ho02`, body `{data:{...}, items:[...]}`; `GET /api/documents/schema` untuk daftar field |
| WF-01 | `POST /api/documents/{id}/submit` `{approver_id, note}`; `POST /api/documents/{id}/action` `{action: approve\|reject\|forward, note, next_approver_id, pin}`; `GET /api/documents/inbox`; `GET /api/approvers` |
| WF-02 | Saat `approve`, TTD approver dari database di-snapshot ke tabel `approvals` (perlu PIN/password) |
| DOC-01 | `GET /api/documents/{id}/pdf` (`?inline=1` untuk pratinjau/print), hanya jika status `approved` |
| VST-01 | Publik: `POST /api/visitors`, `PATCH /api/visitors/{id}/checkout`. Admin: `GET /api/visitors`, `POST /api/visitors/{id}` (jam keluar, TTD petugas, `validate=1`) |
| Master user | `apiResource /api/users` (Super Admin) |

## Alur approval

`draft -> in_review -> approved | rejected`. Approver memilih **Setuju** (jika `next_approver_id` diisi, lanjut
berantai; jika kosong, dokumen final), **Tolak** (catatan wajib; pembuat bisa mengubah lalu ajukan ulang), atau
**Teruskan** (tanpa TTD). Nomor dokumen dibuat saat pertama diajukan (mis. `PMH/0001/IX/2026`).

## Keputusan desain yang perlu Anda cek

- Form disimpan generik: header di kolom JSON `data`, baris tabel di `items`; aturan validasi ada di
  `app/Services/DocumentSchema.php` (satu tempat untuk ubah field).
- Password di BAST User (HO-02) dienkripsi di DB, dapat dilihat oleh pengguna yang berhak melihat dokumen, dan dicetak di PDF.
- BAST User (HO-02) menggunakan tanda tangan langsung dua pihak: penyerah menandatangani saat submit, penerima menandatangani melalui endpoint sign, lalu dokumen langsung selesai tanpa approval berantai.
- Jenis Aset: `Fisik, Jaringan, Informasi, Informasi HC, Informasi SC` (spesifikasi menulis "Informasi (HC/SC)").
- Check-out tamu memakai `checkout_token` yang dikembalikan saat check-in, agar ID berurutan tidak bisa disalahgunakan.

### HO-01 BAST Barang

HO-01 (`type=ho01`) mencatat pemindahan tanggung jawab barang fisik. Header wajib berisi
`tanggal_serah_terima`, `tempat_serah_terima`, `nama_unit`, `wilayah`, data `penyerah` (nama, NIPP, jabatan,
tempat kedudukan, personal area), serta data `penerima` dengan tambahan `owner_responsible`
dan `custodian`. Setiap item wajib memuat `nama_barang` dan `no_inventaris`; field lain yang
didukung adalah `brand_series`, `serial_number`, dan `keterangan`.

HO-01 menggunakan dua tahap tanda tangan. Saat membuat dokumen, pembuat mengirim `submit=true`,
`penyerah_user_id`, `approver_id`, dan `signature_pin`; tanda tangan profil pembuat langsung
disimpan dan dokumen menunggu tanda tangan pihak penyerah. Pihak penyerah kemudian mengirim
`signature_pin` ke `POST /api/documents/{id}/sign` menggunakan akun yang dipilih. Setelah itu,
dokumen masuk ke inbox approver dan approver menyelesaikannya melalui `POST /api/documents/{id}/action`
dengan `action=approve` dan `pin`. Kedua user wajib memiliki tanda tangan digital di profil.
PDF menampilkan tanda tangan pembuat dan pihak penyerah sebagai dua pihak penandatangan.

Saat item HO-01 disimpan, nomor inventaris dipakai untuk mencari atau membuat master aset.
Saat approval terakhir berhasil, nama dan NIPP penerima dicatat sebagai pemegang aset. Aset
yang berstatus `destroyed` tidak dapat dipakai pada BAST baru.

Master aset tersedia untuk user login melalui `GET /api/assets`, `GET /api/assets/{id}`, dan
`GET /api/assets/{id}/history`. Operasi `POST`, `PUT`, dan `DELETE` dibatasi untuk Admin dan
Super Admin. PDF HO-01 tersedia melalui `GET /api/documents/{id}/pdf` dan menggunakan template
khusus yang menampilkan kedua pihak, rincian barang, serta otorisasi approval.
- File TTD disimpan di disk privat (`storage/app/private`), tidak diakses lewat URL publik.
- Belum ada: notifikasi email, audit log, dan test otomatis.
