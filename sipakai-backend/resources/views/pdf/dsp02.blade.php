<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>{{ $doc->number }}</title>
<style>
    @page { margin: 1.2cm 1.6cm 1.2cm 1.6cm; }
    body { font-family: 'DejaVu Sans', Helvetica, Arial, sans-serif; font-size: 9pt; color: #111; line-height: 1.3; }
    table { width: 100%; border-collapse: collapse; }
    .header { border: 1px solid #000; margin-bottom: 12px; }
    .header td { vertical-align: middle; padding: 0; }
    .logo-cell { width: 22%; text-align: center; padding: 6px 4px !important; }
    .logo { max-height: 38px; max-width: 105px; margin: 0 auto 4px; }
    .restricted { display: inline-block; border: 1px solid #ca8a04; color: #ca8a04; font-size: 7.5pt; font-weight: bold; letter-spacing: .8px; padding: 1px 12px; }
    .title-cell { width: 46%; border-left: 1px solid #000; border-right: 1px solid #000; text-align: center; }
    .company { font-size: 9pt; font-weight: bold; padding: 6px 4px 5px; line-height: 1.2; }
    .form-title { border-top: 1px solid #000; font-size: 9.5pt; font-weight: bold; padding: 6px 4px; line-height: 1.25; }
    .meta-cell { width: 32%; vertical-align: top !important; }
    .meta td { font-size: 8pt; padding: 2.5px 5px; border-bottom: 1px solid #000; }
    .meta tr:last-child td { border-bottom: 0; }
    .meta .label { width: 30%; border-right: 1px solid #000; }
    .ref { width: 45%; border: 1px solid #000; margin-bottom: 14px; }
    .ref td { font-size: 8.5pt; padding: 2px 6px; }
    .ref .label { width: 34%; }
    .ref .colon { width: 3%; text-align: center; }
    .details { margin-bottom: 10px; }
    .details td { padding: 3px 0; vertical-align: bottom; }
    .details .label { width: 135px; }
    .details .colon { width: 15px; text-align: center; }
    .details .value { border-bottom: 1px solid #000; padding: 2px 4px 1px; }
    .assets { margin: 6px 0 10px; }
    .assets th, .assets td { border: 1px solid #000; padding: 4px 5px; vertical-align: top; }
    .assets th { background: #f2f2f2; text-align: center; font-size: 8.5pt; }
    .assets th span { display: block; color: #b91c1c; font-size: 7pt; font-style: italic; font-weight: normal; line-height: 1.15; }
    .assets td { font-size: 8.5pt; }
    .assets .empty td { height: 20px; padding: 2px; }
    .statement { margin: 8px 0; }
    .signatures { margin-top: 12px; page-break-inside: avoid; }
    .signatures td { width: 50%; text-align: center; vertical-align: top; padding: 2px 10px; font-size: 8.5pt; }
    .signature-box { height: 46px; line-height: 46px; margin: 2px 0 2px; }
    .signature { max-height: 44px; max-width: 125px; vertical-align: middle; }
    .name { font-weight: bold; }
    .footnote { font-size: 7pt; color: #555; margin-top: 10px; font-style: italic; }
</style>
</head>
<body>
@php
    $data = $doc->data ?? [];
    $refNumber = $data['nomor_referensi'] ?? $doc->number ?? '___ / ___ / ______';
    $unitKerja = $data['business_area'] ?? $data['lokasi'] ?? $doc->requester?->unit_kerja ?? '-';
    $tanggal = $data['tanggal_pelaksanaan'] ?? $tanggalSurat;
    $tanggal = \Carbon\Carbon::parse($tanggal)->locale('id')->translatedFormat('d F Y');
    $waktu = $data['waktu_pelaksanaan'] ?? '-';
    $get = fn ($row, $key) => is_array($row) ? ($row[$key] ?? null) : ($row->{$key} ?? null);
    $itemCount = is_countable($items) ? count($items) : 0;
@endphp

<table class="header">
    <tr>
        <td class="logo-cell">
            @if($kaiLogo)
                <img src="{{ $kaiLogo }}" class="logo" alt="KAI">
            @else
                <div style="font-size: 15pt; font-weight: bold; color: #0b2046; margin-bottom: 4px;">KAI</div>
            @endif
            <div class="restricted">TERBATAS</div>
        </td>
        <td class="title-cell">
            <div class="company">PT KERETA API INDONESIA (PERSERO)<br>SISTEM INFORMASI</div>
            <div class="form-title">FORMULIR<br>BERITA ACARA PEMUSNAHAN ASET/PERANGKAT</div>
        </td>
        <td class="meta-cell">
            <table class="meta">
                <tr><td class="label">Nomor</td><td>FR.SM/TI/011.006/10-2020</td></tr>
                <tr><td class="label">Tanggal</td><td>12 Oktober 2020</td></tr>
                <tr><td class="label">Versi</td><td>002-2020</td></tr>
                <tr><td class="label">Halaman</td><td>1 dari 1</td></tr>
            </table>
        </td>
    </tr>
</table>

<table class="ref">
    <tr><td class="label">No. Ref</td><td class="colon">:</td><td>{{ $refNumber }}</td></tr>
    <tr><td class="label">Tanggal</td><td class="colon">:</td><td>{{ $tanggal }}</td></tr>
    <tr><td class="label">Business Area</td><td class="colon">:</td><td>{{ $unitKerja }}</td></tr>
</table>

<table class="details">
    <tr><td class="label">Hari &amp; Tanggal</td><td class="colon">:</td><td class="value">{{ $tanggal }}</td></tr>
    <tr><td class="label">Waktu</td><td class="colon">:</td><td class="value">{{ $waktu }}</td></tr>
    <tr><td class="label">Lokasi</td><td class="colon">:</td><td class="value">{{ $data['lokasi'] ?? '-' }}</td></tr>
</table>

<div>Dengan ini telah dilaksanakan pemusnahan aset sebagai berikut:</div>
<table class="assets">
    <thead>
        <tr>
            <th style="width: 5%;">No</th>
            <th style="width: 24%;">Nama Aset<span>(berisi nama aset yang akan dimusnahkan)</span></th>
            <th style="width: 19%;">Jenis Aset<span>(aset fisik, jaringan, informasi (HC/SC))</span></th>
            <th style="width: 18%;">ID Aset<span>(berisi nomor ID aset)</span></th>
            <th style="width: 34%;">Metode Pemusnahan<span>(cara pelaksanaan pemusnahan aset)</span></th>
        </tr>
    </thead>
    <tbody>
        @foreach($items as $index => $item)
            <tr>
                <td style="text-align: center;">{{ $index + 1 }}</td>
                <td>{{ $get($item, 'nama_aset') ?: '-' }}</td>
                <td>{{ $get($item, 'jenis_aset') ?: '-' }}</td>
                <td>{{ $get($item, 'id_aset') ?: '-' }}</td>
                <td>{{ $get($item, 'metode_pemusnahan') ?: '-' }}</td>
            </tr>
        @endforeach
        @for($index = $itemCount; $index < 5; $index++)
            <tr class="empty">
                <td style="text-align: center;">{{ $index + 1 }}</td><td></td><td></td><td></td><td></td>
            </tr>
        @endfor
    </tbody>
</table>

<div class="statement">
    Sebelumnya, telah dilakukan backup terhadap Informasi yang termuat pada aset dan lisensi yang terkait telah dipindahkan / dihapuskan.
</div>
<div>Demikian Berita Acara Pemusnahan Aset ini dibuat.</div>

<table style="margin-top: 10px; margin-bottom: 2px;">
    <tr><td style="text-align: right; font-size: 8.5pt;">{{ $data['lokasi'] ?? 'Bandung' }}, {{ $tanggal }}</td></tr>
</table>

<table class="signatures">
    <tr>
        <td>
            Administrator
            <div class="signature-box">@if($sigV1)<img src="{{ $sigV1 }}" class="signature" alt="e-Sign Administrator">@endif</div>
            <div class="name">( {{ $v1User?->name ?? '_____________________________' }} )</div>
        </td>
        <td>
            Pengelola Aset
            <div class="signature-box">@if($sigV2)<img src="{{ $sigV2 }}" class="signature" alt="e-Sign Pengelola Aset">@endif</div>
            <div class="name">( {{ $v2User?->name ?? '_____________________________' }} )</div>
        </td>
    </tr>
    <tr>
        <td style="padding-top: 8px;">
            Atasan Pengguna Aset
            <div class="signature-box">@if($sigV3)<img src="{{ $sigV3 }}" class="signature" alt="e-Sign Atasan Pengguna Aset">@endif</div>
            <div class="name">( {{ $v3User?->name ?? '_____________________________' }} )</div>
        </td>
        <td style="padding-top: 8px;">
            VP IT Operation/Pimpinan Unit Sistem<br>Informasi Daerah
            <div class="signature-box">@if($sigV4)<img src="{{ $sigV4 }}" class="signature" alt="e-Sign VP IT Operation">@endif</div>
            <div class="name">( {{ $v4User?->name ?? '_____________________________' }} )</div>
        </td>
    </tr>
</table>

<div class="footnote">Dokumen ini dihasilkan secara elektronik oleh SIPAKAI.</div>
</body>
</html>
