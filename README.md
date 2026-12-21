# SIPAKAI — Portal Manajemen Aset & Fasilitas TI PT KAI (Persero)

**SIPAKAI** adalah aplikasi web manajemen siklus hidup aset dan fasilitas Teknologi Informasi di lingkungan **PT Kereta Api Indonesia (Persero)**. Aplikasi ini mendigitalisasi proses pengajuan pemusnahan aset, berita acara pemusnahan, penghapusan aset TI, berita acara serah terima (BAST) barang & user aplikasi, buku tamu ruang TI, hingga tanda tangan elektronik (e-Sign) berjenjang sesuai standar formulir resmi ISO PT KAI.

---

## Fitur Utama

- **5 Modul Formulir Resmi Standar PT KAI**:
  1. **Permohonan Pemusnahan Aset** (`FR.SM/TI/011.004/10-2020`) — Verifikasi berjenjang 3 tingkat + e-Sign PIN.
  2. **Berita Acara Pemusnahan Aset/Perangkat** (`FR.SM/TI/011.006/10-2020`) — Penarikan/penggabungan permohonan yang disetujui + verifikasi 4 pihak.
  3. **Formulir Penghapusan Aset TI** (`FR.SM/TI/015.007/10-2020`) — Penarikan dari Berita Acara Pemusnahan yang disetujui + saksi & pejabat pengesah.
  4. **Berita Acara Serah Terima (BAST) Barang** (`FR.SM/TI/011.002/10-2020`) — Serah terima perangkat keras TI dua pihak dengan e-Sign PIN.
  5. **Berita Acara Serah Terima (BAST) User Aplikasi** (`FR.SM/TI/011.002/10-2020`) — Alur tanda tangan basah, meterai Rp 10.000, QR Code unik, upload scan, & verifikasi side-by-side.
- **Penomoran Referensi (`No. Ref`) Otomatis per Modul & Bulan**:
  - Format `0001/MM/YYYY` independen untuk tiap modul.
  - Otomatis reset kembali ke `0001` setiap berganti bulan/tahun.
  - Sinkronisasi dua arah antara `No. Ref` dan `Tanggal` permohonan/dokumen.
- **Auto-Suggest Master Aset TI**: Pencarian cepat aset berdasarkan CI ID, nama produk, serial number, atau lokasi langsung di dalam tabel formulir.
- **Tanda Tangan Digital (e-Sign) & PIN**: Mendukung **Gores Langsung (Canvas)** maupun **Upload Gambar (PNG/JPG)** satu kali di menu Pengaturan, lalu cukup konfirmasi PIN saat menyetujui dokumen.
- **Draft, Revisi, & Arsip Otomatis**: Pemisahan jelas antara tab *Daftar Permohonan/Pengajuan* (dalam proses, draf, ditolak) dan *Daftar Arsip* (disetujui penuh).
- **Buku Tamu Publik (Tanpa Login)**: Check-in tamu dengan nomor kartu & token, pencarian tamu, serta check-out.
- **Dark Mode & Light Mode**: Toggle geser tema di navbar atas (tersimpan otomatis di `localStorage`) dengan sidebar dan lembar dokumen cetak tetap kontras & bersih.
- **Import Master Aset, Manajemen Pengguna, & Log Aktivitas** (khusus Super Admin).

---

## Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, React Router v7, Lucide React |
| **Backend** | Laravel 12 (PHP 8.2+), Laravel Sanctum, DomPDF, Pure-PHP QR Code Generator |
| **Database** | MySQL 8 / MariaDB |

---

## Prasyarat

Pastikan perangkat Anda sudah terpasang:
- **Node.js** versi `18+` (disarankan `20 LTS`) & **npm**
- **PHP** versi `8.2+` (dengan ekstensi `gd`, `pdo_mysql`, `mbstring`, `fileinfo`)
- **Composer**
- **MySQL / MariaDB** (mis. via XAMPP / Laragon)

---

## Panduan Setup & Menjalankan Proyek

Aplikasi terdiri dari 2 repositori/folder: **Backend (`sipakai-backend`)** dan **Frontend (`SiPaKAI`)**. Jalankan backend terlebih dahulu sebelum membuka frontend.

### 1. Setup Backend (`sipakai-backend`)

```bash
cd sipakai-backend
composer install
cp .env.example .env
php artisan key:generate
```

Buka file `.env` dan sesuaikan konfigurasi database MySQL Anda:
```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=sipakai
DB_USERNAME=root
DB_PASSWORD=
```

Pastikan service **MySQL** sudah menyala, buat database bernama `sipakai`, lalu jalankan migrasi & server:
```bash
php artisan migrate
# (Opsional) jika tersedia seeder akun/master awal:
# php artisan db:seed
php artisan serve
```
Backend akan berjalan di `http://127.0.0.1:8000` (API: `http://127.0.0.1:8000/api`).

### 2. Setup Frontend (`SiPaKAI`)

Buka terminal baru pada folder `SiPaKAI`:
```bash
cd SiPaKAI
npm install
npm run dev
```
Frontend akan berjalan di `http://localhost:5173`.

> **Konfigurasi Base URL API**: Secara default seluruh panggilan API diarahkan ke `http://127.0.0.1:8000/api` (diatur di `src/services/api.js` atau melalui variabel `.env` `VITE_API_URL`).

### 3. Perintah Penting Frontend

| Perintah | Kegunaan |
| :--- | :--- |
| `npm run dev` | Menjalankan development server Vite (`localhost:5173`) |
| `npm run build` | Membuat build produksi ke folder `dist/` |
| `npm run preview` | Menjalankan pratinjau hasil build produksi |
| `npm run lint` | Menjalankan pemeriksaan ESLint |

---

## Peran & Hak Akses Pengguna (RBAC)

| Role | Akses Utama |
| :--- | :--- |
| **Staff / Pegawai** | Membuat & mengelola draf/revisi Permohonan Pemusnahan, BAST Barang, BAST User Aplikasi; menyetujui BAST yang ditujukan kepadanya; mengatur e-Sign & PIN. |
| **Manager / Asmen / VP / Verifikator** | Seluruh akses pegawai + meninjau, menyetujui (e-Sign PIN), atau menolak dokumen sesuai tahapan verifikasi yang ditugaskan. |
| **Admin** | Memantau seluruh dokumen, membuat Berita Acara Pemusnahan & Penghapusan Aset TI, memverifikasi scan BAST User Aplikasi, mengelola Buku Tamu. |
| **Satpam** | Dashboard khusus Satpam, pencatatan Buku Tamu, Checkout Tamu, Riwayat Kunjungan, dan Pengaturan akun. |
| **Super Admin** | Akses penuh ke seluruh modul + **Manajemen Pengguna**, **Laporan Buku Tamu**, **Log Aktivitas**, dan **Manajemen / Import Master Aset TI** di menu Pengaturan. |
| **Tamu (Publik / Tanpa Login)** | Mengisi formulir Check-in Buku Tamu, menerima nomor kartu & token, serta melakukan Check-out mandiri. |

---

## Alur Kerja (Workflow) Modul

### A. Alur Berurutan Pemusnahan & Penghapusan Aset TI

Proses pemusnahan aset mengikuti urutan berjenjang yang ketat (tidak boleh melompati tahapan):

```text
[1. Permohonan Pemusnahan]
   Draft ──► Ajukan ──► Verifikasi 3 Tahap (Atasan ──► Pengelola Aset ──► VP/Pimpinan SI)
                             ├── Ditolak ──► Pemohon Revisi ──► Reset ke Verifikator 1
                             └── Disetujui Penuh (Masuk Arsip)
                                        │
                                        ▼ (Tarik / Gabung 1 atau lebih permohonan)
[2. Berita Acara Pemusnahan]
   Draft ──► Ajukan ──► Verifikasi 4 Pihak (Admin ──► Pengelola ──► Atasan ──► VP/Pimpinan SI)
                             ├── Ditolak ──► Revisi ──► Reset ke Verifikator 1
                             └── Disetujui Penuh (Masuk Arsip)
                                        │
                                        ▼ (Tarik / Gabung dari BA Pemusnahan Disetujui)
[3. Penghapusan Aset TI]
   Draft ──► Ajukan ──► Verifikasi Penyetuju & Mengetahui + Saksi
                             ├── Ditolak ──► Revisi
                             └── Disetujui Penuh (Aset resmi dihapus dari inventaris aktif)
```

### B. Alur BAST Barang (Dua Pihak — e-Sign PIN)

```text
[Penyerah Buat BAST Barang] ──► Simpan Draf / Tanda Tangani (PIN)
                                        │
                                        ▼ (Status: Menunggu TTD Pihak II)
[Pihak Penerima Buka Dokumen]
   ├── Tolak Dokumen (dengan catatan) ──► Kembali ke Penyerah untuk Revisi
   └── Validasi PIN & Tanda Tangani ──► Disetujui / Sah (Masuk Arsip & PDF Resmi)
```

### C. Alur BAST User Aplikasi (Tanda Tangan Basah, Meterai & QR Code)

```text
[1. DRAFT]
   User isi data penyerah, penerima, daftar akun aplikasi, keperluan & masa aktif
         │
         ▼ Klik "Generate Dokumen"
[2. AWAITING WET SIGNATURE]  ◄─── (Pengingat otomatis H+3 & H+7 jika belum upload)
   • Form dikunci (read-only) & sistem membuat Document ID + QR Code unik (KAI-BAST-USER-...)
   • User unduh PDF Siap Cetak (full template tanpa TTD otomatis, sudah ada QR Code)
   • Cetak, tempel Meterai Rp 10.000, bubuhkan tanda tangan basah, lalu scan (PDF/JPG/PNG)
   • (Opsional) Jika ada salah ketik: klik "Batalkan & Edit Ulang (Void)" ──► kembali ke DRAFT
         │
         ▼ User klik "Upload Hasil Scan"
[3. UNDER VERIFICATION]
   • Notifikasi terkirim ke Pihak Penerima & Admin/Approver
   • Halaman verifikasi menampilkan perbandingan side-by-side: Data Sistem vs Pratinjau Scan
         │
         ├── TIDAK VALID (Buram / Meterai atau TTD kurang)
         │        ▼
         │   [4a. REJECTED / UPLOAD ULANG]
         │   Approver/Penerima isi alasan penolakan ──► User langsung Upload Ulang tanpa isi form awal
         │
         └── VALID
                  ▼
             [4b. APPROVED]
             Dokumen sah & terkunci permanen ──► Masuk ke Daftar Arsip
```

### D. Aturan Penomoran Referensi (`No. Ref`) & Tanggal

1. Setiap modul memiliki urutan `No. Ref` sendiri (`0001/MM/YYYY`, `0002/MM/YYYY`, dst.) dan **tidak saling bentrok** antar modul.
2. Saat bulan/tahun pada tanggal dokumen berubah, nomor urut otomatis mengambil nomor sesuai bulan tersebut (kembali ke `0001` jika bulan baru).
3. Tanggal permohonan/dokumen otomatis diselaraskan dengan bulan & tahun pada `No. Ref`.

---

## Panduan Cepat Pengguna Baru

1. **Login**: Masuk menggunakan **NIP / Username** dan **Password** yang terdaftar (tersedia juga fitur *Lupa Password* & *Reset Password*).
2. **Atur Tanda Tangan & PIN (Wajib untuk Verifikator / Penyerah BAST Barang)**:
   - Buka menu **Pengaturan** di sidebar kiri.
   - Pilih **Gores Langsung** pada kanvas atau **Upload Gambar** (disarankan PNG transparan).
   - Atur **PIN Keamanan (4–8 digit)** (PIN default pengujian: `123456`), lalu klik **Simpan Tanda Tangan & PIN**.
   - Gunakan kotak **Uji Coba Validasi PIN Cepat** untuk memastikan PIN siap dipakai.
3. **Buat Dokumen**: Pilih modul di sidebar → klik tombol oranye **Buat Permohonan / Buat Baru** → isi formulir (ketik nama/CI ID aset untuk memunculkan *auto-suggest* Master Aset) → pilih **Simpan Draf** atau **Ajukan / Generate Dokumen**.
4. **Pantau Status & Arsip**:
   - Gunakan tab **Daftar Permohonan/Pengajuan** untuk dokumen aktif (Menunggu Persetujuan, Draf, Ditolak).
   - Gunakan tab **Daftar Arsip** (atau klik kartu hijau **Disetujui / Selesai**) untuk dokumen yang telah sah dan siap diunduh PDF-nya.
5. **Ubah Tema Tampilan**: Klik **toggle switch Matahari/Bulan** di kanan atas navbar untuk berpindah antara **Light Mode** dan **Dark Mode**.

---

## Struktur Folder Proyek (Frontend)

```text
SiPaKAI/
├── public/
│   └── images/                  # Logo resmi KAI & aset gambar banner
├── src/
│   ├── components/              # Komponen reusable (Sidebar, TopNavbar, Modal, Header, dll.)
│   ├── context/                 # ThemeContext (Dark/Light mode)
│   ├── pages/                   # Halaman List, Form, Preview/Review setiap modul & Pengaturan
│   ├── services/                # api.js (integrasi seluruh endpoint REST API backend)
│   ├── utils/                   # Helper utilitas (sinkronisasi tanggal & No. Ref, dll.)
│   ├── App.jsx                  # Konfigurasi routing & proteksi role
│   ├── index.css                # Tailwind CSS v4 & tema Dark Mode global
│   └── main.jsx                 # Entry point aplikasi
├── index.html                   # HTML utama & inisialisasi tema tanpa kedipan
└── package.json
```

---

## Troubleshooting Umum

- **Daftar dokumen gagal dimuat / error koneksi**: Pastikan backend Laravel sudah berjalan (`php artisan serve` di `http://127.0.0.1:8000`) dan service MySQL aktif.
- **Error `Duplicate entry ... for key 'dokumen_nomor_unique'` saat simpan modul berbeda**: Jalankan `php artisan migrate` di folder `sipakai-backend` agar constraint unik tabel `dokumen` berubah menjadi komposit `(tipe, nomor)`.
- **PIN ditolak saat menyetujui dokumen**: Pastikan Anda sudah menyimpan tanda tangan digital & PIN di menu **Pengaturan** (atau gunakan PIN default pengujian `123456`).
- **Tampilan CSS/JS tidak terbarui**: Lakukan *hard refresh* browser (`Ctrl + Shift + R`) atau jalankan ulang `npm run dev`.
