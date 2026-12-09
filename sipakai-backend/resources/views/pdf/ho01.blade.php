<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>{{ $doc->number }}</title>
<style>
    @page { margin: 1.2cm 1.6cm; }
    body { font-family: DejaVu Sans, sans-serif; font-size: 9pt; color: #111; line-height: 1.3; }
    table { width: 100%; border-collapse: collapse; }
    .header { border: 1px solid #111; margin-bottom: 12px; }
    .header td { border-right: 1px solid #111; padding: 6px; vertical-align: middle; }
    .header td:last-child { border-right: 0; }
    .logo { width: 22%; text-align: center; }
    .title { width: 48%; text-align: center; font-weight: bold; }
    .title .form { border-top: 1px solid #111; margin: 6px -6px -6px; padding: 6px; }
    .meta { width: 30%; font-size: 7.5pt; }
    .meta td { padding: 2px 4px; border-bottom: 1px solid #111; }
    .meta tr:last-child td { border-bottom: 0; }
    .label { width: 34%; }
    .ref { width: 50%; border: 1px solid #111; margin-bottom: 12px; }
    .ref td { padding: 3px 6px; }
    .party { width: 100%; margin-bottom: 10px; }
    .party > tbody > tr > td { width: 50%; vertical-align: top; padding-right: 10px; }
    .party > tbody > tr > td + td { padding-right: 0; padding-left: 10px; }
    .party-box { border: 1px solid #111; }
    .party-box td { padding: 3px 5px; vertical-align: top; }
    .party-title { background: #f2f2f2; font-weight: bold; text-align: center; }
    .items th, .items td { border: 1px solid #111; padding: 4px 5px; vertical-align: top; }
    .items th { background: #f2f2f2; text-align: center; }
    .sign { margin-top: 18px; page-break-inside: avoid; }
    .sign td { width: 50%; text-align: center; vertical-align: top; padding: 3px; }
    .sig { height: 72px; margin: 3px 0; }
    .sig img { max-height: 50px; max-width: 130px; }
    /* Materai: tepat di bawah "Pihak Yang Menerima" dan di atas nama.
       Area di sekelilingnya dibiarkan kosong agar tanda tangan basah bisa menimpa materai. */
    .materai { width: 80px; height: 38px; margin: 10px auto 0; border: 1px dashed #666; text-align: center; padding-top: 10px; font-size: 6.5pt; line-height: 1.2; color: #666; }
    .foot { margin-top: 12px; font-size: 7pt; color: #555; }
</style>
</head>
<body>
@php
    $penyerah = $doc->data['penyerah'] ?? [];
    $penerima = $doc->data['penerima'] ?? [];
    $value = fn ($row, $key) => $row[$key] ?? '-';
@endphp

<table class="header">
    <tr>
        <td class="logo">
            @if($kaiLogo)<img src="{{ $kaiLogo }}" style="max-height:38px; max-width:105px;" alt="KAI">
            @else <strong style="font-size:15pt; color:#0b2046;">KAI</strong> @endif
            <div style="border:1px solid #ca8a04; color:#ca8a04; margin:4px auto 0; width:70px;">TERBATAS</div>
        </td>
        <td class="title">
            PT KERETA API INDONESIA (PERSERO)<br>
            <span>SISTEM INFORMASI</span>
            <div class="form">BERITA ACARA<br>SERAH TERIMA BARANG</div>
        </td>
        <td class="meta">
            <table>
                <tr><td class="label">Nomor</td><td>FR.SM/TI/011</td></tr>
                <tr><td class="label">Tanggal</td><td>{{ $tanggalSurat }}</td></tr>
                <tr><td class="label">Versi</td><td>001</td></tr>
                <tr><td class="label">Halaman</td><td>1 dari 1</td></tr>
            </table>
        </td>
    </tr>
</table>

<table class="ref">
    <tr><td class="label">Nomor Dokumen</td><td>:</td><td>{{ $doc->number }}</td></tr>
    <tr><td class="label">Tanggal Serah Terima</td><td>:</td><td>{{ $doc->data['tanggal_serah_terima'] ?? $tanggalSurat }}</td></tr>
    <tr><td class="label">Tempat Serah Terima</td><td>:</td><td>{{ $doc->data['tempat_serah_terima'] ?? '-' }}</td></tr>
</table>

<p>
    Dipergunakan untuk alat bantu kerja <strong>{{ $doc->data['nama_unit'] ?? '-' }}</strong>
    di wilayah <strong>{{ $doc->data['wilayah'] ?? '-' }}</strong> dan selanjutnya barang tersebut
    menjadi tanggung jawab penerima sepenuhnya serta wajib dirawat dengan penuh tanggung jawab.
</p>
<p>Telah dilaksanakan serah terima tanggung jawab barang fisik antara pihak berikut:</p>
<table class="party">
    <tr>
        <td>
            <table class="party-box">
                <tr><td colspan="3" class="party-title">PIHAK YANG MENYERAHKAN</td></tr>
                <tr><td>Nama Lengkap</td><td>:</td><td>{{ $value($penyerah, 'nama') }}</td></tr>
                <tr><td>NIPP</td><td>:</td><td>{{ $value($penyerah, 'nipp') }}</td></tr>
                <tr><td>Jabatan</td><td>:</td><td>{{ $value($penyerah, 'jabatan') }}</td></tr>
                <tr><td>Tempat Kedudukan</td><td>:</td><td>{{ $value($penyerah, 'tempat_kedudukan') }}</td></tr>
                <tr><td>Personal Area</td><td>:</td><td>{{ $value($penyerah, 'personal_area') }}</td></tr>
            </table>
        </td>
        <td>
            <table class="party-box">
                <tr><td colspan="3" class="party-title">PIHAK YANG MENERIMA</td></tr>
                <tr><td>Nama Lengkap</td><td>:</td><td>{{ $value($penerima, 'nama') }}</td></tr>
                <tr><td>NIPP</td><td>:</td><td>{{ $value($penerima, 'nipp') }}</td></tr>
                <tr><td>Jabatan</td><td>:</td><td>{{ $value($penerima, 'jabatan') }}</td></tr>
                <tr><td>Tempat Kedudukan</td><td>:</td><td>{{ $value($penerima, 'tempat_kedudukan') }}</td></tr>
                <tr><td>Personal Area</td><td>:</td><td>{{ $value($penerima, 'personal_area') }}</td></tr>
                <tr><td>Owner Responsible</td><td>:</td><td>{{ $value($penerima, 'owner_responsible') }}</td></tr>
                <tr><td>Custodian</td><td>:</td><td>{{ $value($penerima, 'custodian') }}</td></tr>
            </table>
        </td>
    </tr>
</table>

<table class="items">
    <thead><tr><th style="width:4%;">No</th><th>Nama Barang</th><th>Brand / Series</th><th>No. Inventaris</th><th>Serial Number</th><th>Keterangan</th></tr></thead>
    <tbody>
    @foreach($items as $i => $row)
        <tr>
            <td style="text-align:center;">{{ $i + 1 }}</td>
            <td>{{ $row['nama_barang'] ?? '-' }}</td>
            <td>{{ $row['brand_series'] ?? '-' }}</td>
            <td>{{ $row['no_inventaris'] ?? '-' }}</td>
            <td>{{ $row['serial_number'] ?? '-' }}</td>
            <td>{{ $row['keterangan'] ?? '-' }}</td>
        </tr>
    @endforeach
    @for($i = count($items); $i < 5; $i++)
        <tr><td style="text-align:center;">{{ $i + 1 }}</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>
    @endfor
    </tbody>
</table>

<p>Dengan ditandatanganinya berita acara ini, tanggung jawab atas barang tersebut berpindah kepada pihak penerima.</p>
<table class="sign">
    <tr>
        <td>
            Pihak Yang Menyerahkan
            <div class="sig">@if($requesterSig)<img src="{{ $requesterSig }}" alt="Tanda tangan">@endif</div>
            <strong>{{ $value($penyerah, 'nama') }}</strong><br>NIPP. {{ $value($penyerah, 'nipp') }}
        </td>
        <td>
            Pihak Yang Menerima
            <div class="sig">
                {{-- Materai tepat di bawah judul dan di atas nama; tanda tangan basah penerima menimpa materai --}}
                <div class="materai">Materai<br>Rp. 10.000</div>
            </div>
            <strong>{{ $value($penerima, 'nama') }}</strong><br>NIPP. {{ $value($penerima, 'nipp') }}
        </td>
    </tr>
</table>
<div class="foot">Dokumen ini dihasilkan oleh SIPAKAI. Tanda tangan dibubuhkan secara basah pada dokumen cetak.</div>
</body>
</html>
