<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>{{ $doc->number }}</title>
<style>
    @page { margin: 1.2cm 1.25cm 1.2cm 1.25cm; }
    body { font-family: 'DejaVu Sans', Helvetica, Arial, sans-serif; font-size: 8.5pt; color: #111; line-height: 1.25; }
    table { width: 100%; border-collapse: collapse; }
    .header { border: 1px solid #000; margin-bottom: 10px; }
    .header td { vertical-align: middle; padding: 0; }
    .logo-cell { width: 22%; text-align: center; padding: 6px 4px !important; }
    .logo { max-height: 38px; max-width: 105px; margin: 0 auto 4px; }
    .restricted { display: inline-block; border: 1px solid #ca8a04; color: #ca8a04; font-size: 7pt; font-weight: bold; letter-spacing: .8px; padding: 1px 10px; }
    .title-cell { width: 46%; border-left: 1px solid #000; border-right: 1px solid #000; text-align: center; }
    .company { font-size: 8.5pt; font-weight: bold; padding: 6px 4px 5px; line-height: 1.2; }
    .form-title { border-top: 1px solid #000; font-size: 9pt; font-weight: bold; padding: 6px 4px; line-height: 1.2; }
    .meta-cell { width: 32%; vertical-align: top !important; }
    .meta td { font-size: 7.5pt; padding: 2.5px 5px; border-bottom: 1px solid #000; }
    .meta tr:last-child td { border-bottom: 0; }
    .meta .label { width: 38%; border-right: 1px solid #000; }
    .ref { width: 46%; border: 1px solid #000; margin-bottom: 10px; }
    .ref td { font-size: 8pt; padding: 2px 5px; border-bottom: 1px solid #000; }
    .ref tr:last-child td { border-bottom: 0; }
    .ref .label { width: 34%; }
    .ref .colon { width: 4%; text-align: center; }
    .intro { margin: 7px 0 6px; }
    .details { margin-bottom: 7px; }
    .details td { padding: 2px 0; vertical-align: top; }
    .details .label { width: 80px; }
    .details .colon { width: 12px; text-align: center; }
    .details .value { padding: 1px 4px; }
    .condition { margin: 6px 0 8px 24px; width: auto; }
    .condition td { padding: 3px 4px; vertical-align: middle; }
    .box { display: inline-block; width: 12px; height: 12px; border: 1.2px solid #000; vertical-align: middle; margin-right: 8px; text-align: center; line-height: 11px; }
    .box.checked:after { content: 'X'; font-size: 8pt; font-weight: bold; }
    .assets { margin: 6px 0 8px; }
    .assets th, .assets td { border: 1px solid #000; padding: 3px 3px; vertical-align: top; }
    .assets th { background: #f2f2f2; text-align: center; font-size: 7.5pt; }
    .assets th span { display: block; color: #b91c1c; font-size: 6.5pt; font-style: italic; font-weight: normal; line-height: 1.1; }
    .assets td { font-size: 7.5pt; }
    .assets .empty td { height: 18px; padding: 2px; }
    .closing { margin: 6px 0; }
    .signatures { margin-top: 12px; page-break-inside: avoid; }
    .signatures td { text-align: center; vertical-align: top; padding: 4px; font-size: 8pt; }
    .signature-box { height: 48px; line-height: 48px; margin: 2px 0; }
    .signature { max-height: 45px; max-width: 120px; vertical-align: middle; }
    .name { font-weight: bold; }
    .witnesses { margin-top: 8px; page-break-inside: avoid; width: auto; }
    .witnesses td { padding: 2px 4px; vertical-align: top; }
    .footnote { font-size: 6.5pt; color: #555; margin-top: 7px; font-style: italic; }
</style>
</head>
<body>
@php
    $data = $doc->data ?? [];
    $refNumber = $data['nomor_referensi'] ?? $doc->number ?? '-';
    $tanggalObj = \Carbon\Carbon::parse($data['tanggal'] ?? now())->locale('id');
    $tanggal = $tanggalObj->translatedFormat('d F Y');
    $condition = $data['status_kondisi'] ?? null;
    $isDimusnahkan = $condition === 'Dimusnahkan';
    $isTidakLayak = in_array($condition, ['Tidak Layak-Rusak', 'Tidak Layak/Rusak'], true);
    $witnesses = app(\App\Services\DocumentService::class)->parseWitnesses(
        $data['saksi'] ?? null,
        $data['saksi_1'] ?? $data['saksi1'] ?? null,
        $data['saksi_2'] ?? $data['saksi2'] ?? null,
    );
    $get = fn ($row, $key) => is_array($row) ? ($row[$key] ?? null) : ($row->{$key} ?? null);
    $itemCount = is_countable($items) ? count($items) : 0;
@endphp

<table class="header">
    <tr>
        <td class="logo-cell">
            @if($kaiLogo)
                <img src="{{ $kaiLogo }}" class="logo" alt="KAI">
            @else
                <div style="font-size: 14pt; font-weight: bold; color: #0b2046; margin-bottom: 4px;">KAI</div>
            @endif
            <div class="restricted">TERBATAS</div>
        </td>
        <td class="title-cell">
            <div class="company">PT KERETA API INDONESIA (PERSERO)<br>SISTEM INFORMASI</div>
            <div class="form-title">FORMULIR PENGHAPUSAN<br>ASET TEKNOLOGI INFORMASI</div>
        </td>
        <td class="meta-cell">
            <table class="meta">
                <tr><td class="label">Nomor</td><td>FR.SM/TI/015.007/10-2020</td></tr>
                <tr><td class="label">Tanggal Terbit</td><td>12 Oktober 2020</td></tr>
                <tr><td class="label">Versi</td><td>02-2020</td></tr>
                <tr><td class="label">Halaman</td><td>1 dari 1</td></tr>
            </table>
        </td>
    </tr>
</table>

<table class="ref">
    <tr><td class="label">No. Ref</td><td class="colon">:</td><td>{{ $refNumber }}</td></tr>
    <tr><td class="label">Tanggal</td><td class="colon">:</td><td>{{ $tanggal }}</td></tr>
    <tr><td class="label">Business Area</td><td class="colon">:</td><td>{{ $data['lokasi'] ?? '-' }}</td></tr>
</table>

<div class="intro">Pada hari {{ $tanggalObj->translatedFormat('l') }} tanggal {{ $tanggalObj->day }} bulan {{ $tanggalObj->translatedFormat('F') }} tahun {{ $tanggalObj->year }}</div>

<table class="details">
    <tr><td class="label">Nama</td><td class="colon">:</td><td class="value">{{ $data['nama_pelaksana'] ?? '-' }}</td></tr>
    <tr><td class="label">NIPP</td><td class="colon">:</td><td class="value">{{ $data['nipp_pelaksana'] ?? '-' }}</td></tr>
    <tr><td class="label">Jabatan</td><td class="colon">:</td><td class="value">{{ $data['jabatan_pelaksana'] ?? '-' }}</td></tr>
    <tr><td class="label">Lokasi</td><td class="colon">:</td><td class="value">{{ $data['lokasi'] ?? '-' }}</td></tr>
</table>

<div>Menyatakan bahwa Aset Teknologi Informasi dinyatakan :</div>
<table class="condition">
    <tr>
        <td><span class="box {{ $isDimusnahkan ? 'checked' : '' }}"></span>Dimusnahkan</td>
    </tr>
    <tr>
        <td><span class="box {{ $isTidakLayak ? 'checked' : '' }}"></span>Tidak Layak/Rusak</td>
    </tr>
</table>

<table class="assets">
    <thead>
        <tr>
            <th style="width: 5%;">No</th>
            <th style="width: 19%;">Nama Barang<span>(nama aset yang dihapus / dimusnahkan)</span></th>
            <th style="width: 8%;">Jumlah<span>(jumlah aset)</span></th>
            <th style="width: 15%;">Serial Nomor<span>(nomor serial aset)</span></th>
            <th style="width: 15%;">No. Inventaris<span>(nomor ID / inventaris aset)</span></th>
            <th style="width: 17%;">Lokasi Aset<span>(tempat keberadaan aset)</span></th>
            <th style="width: 21%;">Keterangan<span>(keterangan lebih lanjut, jika ada)</span></th>
        </tr>
    </thead>
    <tbody>
        @foreach($items as $index => $item)
            <tr>
                <td style="text-align: center;">{{ $index + 1 }}</td>
                <td>{{ $get($item, 'nama_barang') ?: '-' }}</td>
                <td style="text-align: center;">{{ $get($item, 'jumlah') ?: '-' }}</td>
                <td>{{ $get($item, 'serial_nomor') ?: '-' }}</td>
                <td>{{ $get($item, 'no_inventaris') ?: '-' }}</td>
                <td>{{ $get($item, 'lokasi_aset') ?: '-' }}</td>
                <td>{{ $get($item, 'keterangan') ?: '-' }}</td>
            </tr>
        @endforeach
        @for($index = $itemCount; $index < 3; $index++)
            <tr class="empty">
                <td style="text-align: center;">{{ $index + 1 }}</td><td></td><td></td><td></td><td></td><td></td><td></td>
            </tr>
        @endfor
    </tbody>
</table>

<div class="closing">Dilaksanakan dihadapan para saksi yang nama dan tanda tangannya tercantum dalam form ini.</div>
<div class="closing">Demikian Berita Acara Penghapusan Aset ini dibuat untuk dipergunakan dengan sebagaimana mestinya.</div>

<table class="signatures">
    <tr>
        <td style="width: 50%;">
            <strong>Dilakukan,</strong>
            <div class="signature-box">@if($requesterSig)<img src="{{ $requesterSig }}" class="signature" alt="Tanda tangan pelaksana">@endif</div>
            <div class="name">{{ $data['nama_pelaksana'] ?? $doc->requester?->name ?? '-' }}</div>
            <div>NIPP. {{ $data['nipp_pelaksana'] ?? $doc->requester?->nip ?? '-' }}</div>
        </td>
        <td style="width: 50%;">
            <strong>Disetujui,</strong>
            <div class="signature-box">@if($sigV1)<img src="{{ $sigV1 }}" class="signature" alt="Tanda tangan persetujuan">@endif</div>
            <div class="name">{{ $v1User?->name ?? '-' }}</div>
            <div>NIPP. {{ $v1User?->nip ?? '-' }}</div>
        </td>
    </tr>
    <tr>
        <td colspan="2" style="padding-top: 12px;">
            <strong>Mengetahui,</strong>
            <div class="signature-box">@if($sigV2)<img src="{{ $sigV2 }}" class="signature" alt="Tanda tangan mengetahui">@endif</div>
            <div class="name">{{ $v2User?->name ?? '-' }}</div>
            <div>NIPP. {{ $v2User?->nip ?? '-' }}</div>
        </td>
    </tr>
</table>

<div class="witnesses"><strong>Saksi &ndash; saksi :</strong></div>
<table class="witnesses" style="margin-left: 16px;">
    <tr><td style="width: 20px;"><strong>1.</strong></td><td>{{ $witnesses[0] ?? '-' }}</td></tr>
    <tr><td style="width: 20px;"><strong>2.</strong></td><td>{{ $witnesses[1] ?? '-' }}</td></tr>
</table>

<div class="footnote">Dokumen ini dihasilkan secara elektronik oleh SIPAKAI.</div>
</body>
</html>
