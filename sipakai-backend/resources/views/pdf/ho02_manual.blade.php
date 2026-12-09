<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>{{ $doc->number }}</title>
<style>
    @page { margin: 1.2cm 1.7cm; }
    body { font-family: DejaVu Sans, sans-serif; font-size: 9pt; color: #111; line-height: 1.2; }
    table { width: 100%; border-collapse: collapse; }
    .header { border: 1px solid #111; margin-bottom: 12px; }
    .header td { border-right: 1px solid #111; padding: 5px; vertical-align: middle; }
    .header td:last-child { border-right: 0; }
    .logo { width: 20%; text-align: center; }
    .title { width: 50%; text-align: center; font-weight: bold; }
    .title .form { border-top: 1px solid #111; margin: 5px -5px -5px; padding: 5px; }
    .meta { width: 30%; font-size: 7.5pt; }
    .meta td { padding: 2px 4px; border-bottom: 1px solid #111; }
    .meta tr:last-child td { border-bottom: 0; }
    .label { width: 42%; }
    .ref { width: 56%; margin-bottom: 12px; }
    .ref td { padding: 3px 6px; border: 1px solid #111; }
    .intro { margin: 10px 0 8px; }
    .party { width: 58%; margin-bottom: 12px; }
    .party td { padding: 2px 4px; }
    .party .key { width: 34%; }
    .items { margin: 8px 0 12px; }
    .items th, .items td { border: 1px solid #111; padding: 4px 5px; vertical-align: top; }
    .items th { text-align: center; }
    .description { margin: 5px 0 8px; }
    .period td { padding: 2px 4px; }
    .clauses { margin: 12px 0 10px; text-align: justify; }
    .clauses p { margin: 5px 0; }
    .sign { margin-top: 18px; page-break-inside: avoid; }
    .sign td { width: 50%; text-align: center; vertical-align: top; padding: 4px; }
    .sig { height: 72px; margin: 3px 0; }
    .sig img { max-height: 52px; max-width: 135px; }
    /* Materai: tepat di bawah "Pihak Yang Menerima" dan di atas nama.
       Area di sekelilingnya dibiarkan kosong agar tanda tangan basah bisa menimpa materai. */
    .materai { width: 80px; height: 38px; margin: 10px auto 0; border: 1px dashed #666; text-align: center; padding-top: 10px; font-size: 6.5pt; line-height: 1.2; color: #666; }
    .foot { margin-top: 12px; font-size: 7pt; color: #222; }
    .note { margin-top: 12px; font-size: 7.5pt; }
</style>
</head>
<body>
@php
    $penyerah = $doc->data['penyerah'] ?? [];
    $penerima = $doc->data['penerima'] ?? [];
    $value = fn (array $row, string $key): string => (string) ($row[$key] ?? '-');
    $date = fn ($date): string => $date ? \Carbon\Carbon::parse($date)->locale('id')->translatedFormat('d F Y') : '-';
    $day = fn ($date): string => $date ? \Carbon\Carbon::parse($date)->locale('id')->translatedFormat('l') : '-';
@endphp

<table class="header">
    <tr>
        <td class="logo">
            @if($kaiLogo)
                <img src="{{ $kaiLogo }}" style="max-height:38px; max-width:100px;" alt="KAI">
            @else
                <strong style="font-size:15pt; color:#0b2046;">KAI</strong>
            @endif
            <div style="border:1px solid #ca8a04; color:#ca8a04; margin:4px auto 0; width:64px;">RAHASIA</div>
        </td>
        <td class="title">
            PT KERETA API INDONESIA (PERSERO)<br>
            SISTEM INFORMASI
            <div class="form">FORMULIR BERITA ACARA<br>SERAH TERIMA USER APLIKASI</div>
        </td>
        <td class="meta">
            <table>
                <tr><td class="label">Nomor</td><td>FR.SM/TI/011.002/10-2020</td></tr>
                <tr><td class="label">Tanggal Terbit</td><td>12 Oktober 2020</td></tr>
                <tr><td class="label">Versi</td><td>02-2020</td></tr>
                <tr><td class="label">Halaman</td><td>1 dari 2</td></tr>
            </table>
        </td>
    </tr>
</table>

<table class="ref">
    <tr><td class="label">No. Ref</td><td>:</td><td>{{ $doc->number ?? '__/__/____' }}</td></tr>
    <tr><td class="label">Tanggal</td><td>:</td><td>{{ $date($doc->submitted_at ?? $doc->created_at) }}</td></tr>
    <tr><td class="label">Business Area</td><td>:</td><td>{{ $value($penerima, 'personal_area') }}</td></tr>
</table>

<p class="intro">Pada hari ini, {{ $day($doc->submitted_at ?? $doc->created_at) }} tanggal {{ $date($doc->submitted_at ?? $doc->created_at) }}</p>

<table class="party">
    <tr><td class="key">Nama</td><td>:</td><td>{{ $value($penyerah, 'nama') }}</td></tr>
    <tr><td class="key">NIPP</td><td>:</td><td>{{ $value($penyerah, 'nipp') }}</td></tr>
    <tr><td class="key">Jabatan</td><td>:</td><td>{{ $value($penyerah, 'jabatan') }}</td></tr>
    <tr><td class="key">Tempat Kedudukan</td><td>:</td><td>{{ $value($penyerah, 'tempat_kedudukan') }}</td></tr>
    <tr><td class="key">Personal Area</td><td>:</td><td>{{ $value($penyerah, 'personal_area') }}</td></tr>
</table>

<p>Menyerahkan user aplikasi sebagai berikut:</p>
<table class="items">
    <thead><tr><th style="width:7%;">No</th><th>Nama Aplikasi</th><th>Username</th><th>Password</th></tr></thead>
    <tbody>
    @foreach($items as $i => $row)
        <tr>
            <td style="text-align:center;">{{ $i + 1 }}</td>
            <td>{{ $row['nama_aplikasi'] ?? '-' }}</td>
            <td>{{ $row['username'] ?? '-' }}</td>
            <td>{{ $row['password'] ?? '-' }}</td>
        </tr>
    @endforeach
    @for($i = count($items); $i < 2; $i++)
        <tr><td style="text-align:center;">{{ $i + 1 }}</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>
    @endfor
    </tbody>
</table>

<table class="party">
    <tr><td colspan="3">Kepada</td></tr>
    <tr><td class="key">Nama</td><td>:</td><td>{{ $value($penerima, 'nama') }}</td></tr>
    <tr><td class="key">NIPP / No Identitas</td><td>:</td><td>{{ $value($penerima, 'nipp_identitas') }}</td></tr>
    <tr><td class="key">Jabatan / Instansi</td><td>:</td><td>{{ $value($penerima, 'jabatan_instansi') }}</td></tr>
    <tr><td class="key">Tempat Kedudukan</td><td>:</td><td>{{ $value($penerima, 'tempat_kedudukan') }}</td></tr>
    <tr><td class="key">Personal Area</td><td>:</td><td>{{ $value($penerima, 'personal_area') }}</td></tr>
    <tr><td class="key">Owner Responsible</td><td>:</td><td>{{ $value($penerima, 'owner_responsible') }}</td></tr>
    <tr><td class="key">Custodian</td><td>:</td><td>{{ $value($penerima, 'custodian') }}</td></tr>
</table>

<p><strong>Keperluan :</strong></p>
<p class="description">{{ $doc->data['keperluan'] ?? '-' }}</p>
<table class="period">
    <tr>
        <td>Masa Aktif User:</td>
        <td>Mulai Tanggal {{ $date($doc->data['masa_aktif_mulai'] ?? null) }}</td>
        <td>s/d Tanggal {{ $date($doc->data['masa_aktif_sampai'] ?? null) }}</td>
    </tr>
</table>

<div class="clauses">
    <p>1. Untuk dipergunakan sebagai alat kerja mengakses aplikasi sesuai dengan tugas dan tanggung jawabnya.</p>
    <p>2. Pemegang user aplikasi bertanggung jawab penuh terhadap semua transaksi yang dilakukannya dan tidak memberitahukan kepada orang lain username dan password aplikasi yang dimiliki.</p>
    <p>3. Username akan otomatis dinonaktifkan setelah masa aktif user berakhir. PT. Kereta Api Indonesia (Persero) berhak mencabut hak penggunaan aplikasi secara sepihak jika terjadi penyalahgunaan user aplikasi.</p>
    <p>4. Apabila dikemudian hari terbukti Pemegang user aplikasi melakukan pelanggaran, maka Pemegang user aplikasi bersedia menerima sanksi dari PT. Kereta Api Indonesia (Persero) dan/atau pihak lain yang berwenang sesuai ketentuan perundang-undangan yang berlaku.</p>
</div>

<table class="sign">
    <tr>
        <td>
            Pihak Yang Menyerahkan
            <div class="sig">
                @if($requesterSig)<img src="{{ $requesterSig }}" alt="Tanda tangan">@endif
            </div>
            <strong>{{ $value($penyerah, 'nama') }}</strong><br>
            NIPP. {{ $value($penyerah, 'nipp') }}
        </td>
        <td>
            Pihak Yang Menerima
            <div class="sig">
                {{-- Materai tepat di bawah judul dan di atas nama; tanda tangan basah penerima menimpa materai --}}
                <div class="materai">Materai<br>Rp. 10.000</div>
            </div>
            <strong>{{ $value($penerima, 'nama') }}</strong><br>
            {{ $value($penerima, 'nipp_identitas') }}
        </td>
    </tr>
</table>

<div class="note">
    * NIPP &amp; Jabatan diisi khusus untuk pegawai PT. Kereta Api Indonesia (Persero).<br>
    * No Identitas = No KTP (untuk WNI) atau No Paspor (WNA).
</div>

<div class="foot">Dokumen ini dihasilkan secara elektronik oleh SIPAKAI (Template Tanda Tangan Manual).</div>
</body>
</html>
