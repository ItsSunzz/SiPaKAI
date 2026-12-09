<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>{{ $doc->number }}</title>
<style>
    @page {
        margin: 1.2cm 1.6cm 1.2cm 1.6cm;
    }
    body {
        font-family: 'DejaVu Sans', Helvetica, Arial, sans-serif;
        font-size: 9pt;
        color: #111;
        line-height: 1.3;
    }

    /* Tabel Header Dokumen Resmi */
    .hdr-table {
        width: 100%;
        border-collapse: collapse;
        border: 1px solid #000;
        margin-bottom: 14px;
    }
    .hdr-table td {
        vertical-align: middle;
        padding: 0;
    }
    .hdr-logo-cell {
        width: 22%;
        text-align: center;
        padding: 6px 4px !important;
        vertical-align: middle !important;
    }
    .kai-logo {
        max-height: 38px;
        max-width: 105px;
        display: block;
        margin: 0 auto 4px;
    }
    .terbatas-badge {
        display: inline-block;
        border: 1px solid #eab308;
        color: #ca8a04;
        font-size: 7.5pt;
        font-weight: bold;
        letter-spacing: 0.8px;
        padding: 1px 12px;
        border-radius: 2px;
    }

    .hdr-title-cell {
        width: 46%;
        border-left: 1px solid #000;
        border-right: 1px solid #000;
        text-align: center;
        vertical-align: top !important;
    }
    .title-company {
        font-size: 9pt;
        font-weight: bold;
        padding: 6px 4px 5px;
        line-height: 1.2;
    }
    .title-form {
        border-top: 1px solid #000;
        font-size: 9.5pt;
        font-weight: bold;
        padding: 6px 4px 6px;
        line-height: 1.25;
    }

    .hdr-meta-cell {
        width: 32%;
        vertical-align: top !important;
    }
    .meta-subtable {
        width: 100%;
        border-collapse: collapse;
    }
    .meta-subtable td {
        font-size: 8pt;
        padding: 2.5px 5px !important;
        border-bottom: 1px solid #000;
    }
    .meta-subtable tr:last-child td {
        border-bottom: none;
    }
    .meta-subtable td.lbl {
        width: 30%;
        border-right: 1px solid #000;
    }
    .meta-subtable td.val {
        width: 70%;
    }

    /* Kotak No. Ref & Area */
    .ref-box {
        width: 45%;
        border-collapse: collapse;
        border: 1px solid #000;
        margin-bottom: 12px;
    }
    .ref-box td {
        font-size: 8.5pt;
        padding: 2px 6px;
    }
    .ref-box td.k { width: 34%; }
    .ref-box td.c { width: 3%; text-align: center; }

    /* Baris Identitas Pemohon dengan Garis Bawah Penuh */
    .pemohon-table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 8px;
    }
    .pemohon-table td.k {
        width: 110px;
        font-size: 9pt;
        padding: 3px 0;
        vertical-align: bottom;
    }
    .pemohon-table td.c {
        width: 15px;
        font-size: 9pt;
        text-align: center;
        vertical-align: bottom;
    }
    .pemohon-table td.v {
        border-bottom: 1px solid #000;
        font-size: 9pt;
        padding: 2px 4px 1px;
        vertical-align: bottom;
    }

    /* Tabel Daftar Aset yang Diusulkan */
    .asset-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 6px;
        margin-bottom: 10px;
    }
    .asset-table th {
        border: 1px solid #000;
        background-color: #f2f2f2;
        font-size: 8.5pt;
        font-weight: bold;
        text-align: center;
        padding: 5px 4px;
        vertical-align: middle;
    }
    .asset-table th span.sub-hdr {
        color: #b91c1c;
        font-size: 7pt;
        font-weight: normal;
        font-style: italic;
        display: block;
        margin-top: 1px;
        line-height: 1.15;
    }
    .asset-table td {
        border: 1px solid #000;
        font-size: 8.5pt;
        padding: 4px 5px;
        vertical-align: top;
    }
    .asset-table tr.empty-row td {
        height: 20px;
        padding: 2px;
    }

    /* Area Tanda Tangan */
    .sign-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 4px;
        page-break-inside: avoid;
    }
    .sign-table td {
        text-align: center;
        vertical-align: top;
        padding: 2px;
    }
    .sig-box {
        height: 55px;
        line-height: 55px;
        margin: 2px 0 3px;
        text-align: center;
    }
    .sig-img {
        max-height: 52px;
        max-width: 135px;
        vertical-align: middle;
    }
    .sig-name {
        font-size: 8.5pt;
        margin-top: 1px;
    }
    .sig-nip {
        font-size: 7.5pt;
        color: #444;
        margin-top: 1px;
    }

    .footnote {
        font-size: 7pt;
        color: #555;
        margin-top: 8px;
        font-style: italic;
    }
</style>
</head>
<body>

@php
    $refNumber = $doc->data['nomor_referensi'] ?? $doc->number ?? '___ / ___ / ______';
    $unitKerja = $doc->data['unit_kerja'] ?? $doc->requester?->unit_kerja ?? 'Daop 6 Yogyakarta';
    $requesterName = $doc->requester_name ?: ($doc->requester?->name ?? 'Pemohon');
    $requesterNip = $doc->requester_nip ?: ($doc->requester?->nip ?? '-');
@endphp

{{-- 1. KOP HEADER RESMI KAI --}}
<table class="hdr-table">
    <tr>
        {{-- KIRI: LOGO KAI & BADGE TERBATAS --}}
        <td class="hdr-logo-cell">
            @if($kaiLogo)
                <img src="{{ $kaiLogo }}" class="kai-logo" alt="KAI">
            @else
                <div style="font-size: 15pt; font-weight: bold; color: #0b2046; margin-bottom: 4px;">KAI</div>
            @endif
            <div class="terbatas-badge">TERBATAS</div>
        </td>

        {{-- TENGAH: JUDUL RESMI & DIVIDER --}}
        <td class="hdr-title-cell">
            <div class="title-company">
                PT KERETA API INDONESIA (PERSERO)<br>
                <span>SISTEM INFORMASI</span>
            </div>
            <div class="title-form">
                FORMULIR<br>
                PERMOHONAN PEMUSNAHAN ASET
            </div>
        </td>

        {{-- KANAN: METADATA FORMULIR QMS/ISO --}}
        <td class="hdr-meta-cell">
            <table class="meta-subtable">
                <tr>
                    <td class="lbl">Nomor</td>
                    <td class="val">FR.SM/TI/011.004/10-2020</td>
                </tr>
                <tr>
                    <td class="lbl">Tanggal</td>
                    <td class="val">12 Oktober 2020</td>
                </tr>
                <tr>
                    <td class="lbl">Versi</td>
                    <td class="val">002-2020</td>
                </tr>
                <tr>
                    <td class="lbl">Halaman</td>
                    <td class="val">1 dari 1</td>
                </tr>
            </table>
        </td>
    </tr>
</table>

{{-- 2. KOTAK NO. REF & BUSINESS AREA --}}
<table class="ref-box">
    <tr>
        <td class="k">No. Ref</td>
        <td class="c">:</td>
        <td>{{ $refNumber }}</td>
    </tr>
    <tr>
        <td class="k">Tanggal</td>
        <td class="c">:</td>
        <td>{{ $tanggalSurat }}</td>
    </tr>
    <tr>
        <td class="k">Business Area</td>
        <td class="c">:</td>
        <td>{{ $unitKerja }}</td>
    </tr>
</table>

{{-- 3. BARIS DATA PEMOHON DENGAN UNDERLINE PENUH --}}
<table class="pemohon-table">
    <tr>
        <td class="k">Tanggal</td>
        <td class="c">:</td>
        <td class="v">{{ $tanggalSurat }}</td>
    </tr>
    <tr>
        <td class="k">Nama &amp; NIP</td>
        <td class="c">:</td>
        <td class="v">{{ $requesterName }} &nbsp;/&nbsp; {{ $requesterNip }}</td>
    </tr>
    <tr>
        <td class="k">Unit Kerja</td>
        <td class="c">:</td>
        <td class="v">{{ $unitKerja }}</td>
    </tr>
</table>

{{-- 4. INTRODUKSI --}}
<div style="margin: 8px 0 5px; font-size: 8.5pt;">
    dengan ini mengajukan permohonan pemusnahan aset sebagai berikut:
</div>

{{-- 5. TABEL ASET --}}
<table class="asset-table">
    <thead>
        <tr>
            <th style="width: 4%;">No</th>
            <th style="width: 26%;">
                Nama Aset
                <span class="sub-hdr">(berisi nama aset yang akan dimusnahkan)</span>
            </th>
            <th style="width: 20%;">
                Jenis Aset
                <span class="sub-hdr">(aset fisik, jaringan, informasi (HC/SC))</span>
            </th>
            <th style="width: 18%;">
                ID Aset
                <span class="sub-hdr">(berisi nomor ID aset)</span>
            </th>
            <th style="width: 32%;">
                Alasan Pemusnahan
                <span class="sub-hdr">(penjelasan mengenai alasan pemusnahan)</span>
            </th>
        </tr>
    </thead>
    <tbody>
        @php
            $itemCount = is_countable($items) ? count($items) : 0;
        @endphp

        @foreach($items as $idx => $item)
            @php
                // Dukung array maupun model item
                $nama = is_array($item) ? ($item['nama_aset'] ?? $item['nama_barang'] ?? null) : ($item->nama_aset ?? $item->nama_barang);
                $jenis = is_array($item) ? ($item['jenis_aset'] ?? null) : ($item->jenis_aset);
                $idAset = is_array($item) ? ($item['id_aset'] ?? $item['no_inventaris'] ?? null) : ($item->id_aset ?? $item->no_inventaris);
                $alasan = is_array($item) ? ($item['alasan_pemusnahan'] ?? $item['alasan'] ?? null) : ($item->alasan_pemusnahan ?? $item->alasan);
            @endphp
            <tr>
                <td style="text-align: center;">{{ $idx + 1 }}</td>
                <td><strong>{{ $nama ?: '-' }}</strong></td>
                <td style="text-align: center;">{{ $jenis ?: 'Fisik' }}</td>
                <td style="text-align: center; font-family: 'DejaVu Sans Mono', monospace; font-size: 8pt;">
                    {{ $idAset ?: '-' }}
                </td>
                <td>{{ $alasan ?: '-' }}</td>
            </tr>
        @endforeach

        {{-- Baris kosong bergaris agar struktur tabel tetap presisi seperti form aslinya --}}
        @for($k = $itemCount; $k < 5; $k++)
            <tr class="empty-row">
                <td style="text-align: center; color: #888;">{{ $k + 1 }}</td>
                <td>&nbsp;</td>
                <td>&nbsp;</td>
                <td>&nbsp;</td>
                <td>&nbsp;</td>
            </tr>
        @endfor
    </tbody>
</table>

{{-- 6. PENUTUP --}}
<div style="margin: 6px 0 4px; font-size: 8.5pt;">
    Demikian permohonan ini disampaikan.
</div>

{{-- 7. TEMPAT & TANGGAL PENGESAHAN --}}
<table style="width: 100%; margin-bottom: 2px;">
    <tr>
        <td style="width: 50%;"></td>
        <td style="width: 50%; text-align: center; font-size: 8.5pt;">
            {{ $doc->data['lokasi'] ?? 'Yogyakarta' }}, {{ $tanggalSurat }}
        </td>
    </tr>
</table>

{{-- 8. TANDA TANGAN PEJABAT --}}
{{-- Baris 1: Atasan Pengguna Aset & Pengelola Aset --}}
<table class="sign-table">
    <tr>
        <td style="width: 50%;">
            <div style="font-weight: bold; font-size: 8.5pt;">Atasan Pengguna Aset</div>
            <div class="sig-box">
                @if($sigV1)
                    <img src="{{ $sigV1 }}" class="sig-img" alt="e-Sign Tahap 1">
                @else
                    &nbsp;
                @endif
            </div>
            <div class="sig-name">
                ( <u>&nbsp;&nbsp;{{ $v1User?->name ?? '..................................................' }}&nbsp;&nbsp;</u> )
            </div>
            @if($v1User?->nip)
                <div class="sig-nip">NIP. {{ $v1User->nip }}</div>
            @endif
        </td>

        <td style="width: 50%;">
            <div style="font-weight: bold; font-size: 8.5pt;">Pengelola Aset</div>
            <div class="sig-box">
                @if($sigV2)
                    <img src="{{ $sigV2 }}" class="sig-img" alt="e-Sign Tahap 2">
                @else
                    &nbsp;
                @endif
            </div>
            <div class="sig-name">
                ( <u>&nbsp;&nbsp;{{ $v2User?->name ?? '..................................................' }}&nbsp;&nbsp;</u> )
            </div>
            @if($v2User?->nip)
                <div class="sig-nip">NIP. {{ $v2User->nip }}</div>
            @endif
        </td>
    </tr>
</table>

{{-- Baris 2: Menyetujui VP IT Operation --}}
@php
    $finalAction = null;
    if (isset($v3Approval) && $v3Approval?->action === \App\Models\Approval::APPROVED) {
        $finalAction = 'approved';
    } elseif (isset($v3Approval) && $v3Approval?->action === \App\Models\Approval::REJECTED) {
        $finalAction = 'rejected';
    } elseif ($doc->status === \App\Models\Document::APPROVED) {
        $finalAction = 'approved';
    } elseif ($doc->status === \App\Models\Document::REJECTED) {
        $finalAction = 'rejected';
    } elseif (! empty($doc->data['status_persetujuan_akhir'])) {
        $finalAction = $doc->data['status_persetujuan_akhir'];
    } elseif (request()->filled('final_action')) {
        $finalAction = request()->query('final_action');
    }
@endphp
<table class="sign-table" style="margin-top: 10px;">
    <tr>
        <td style="width: 100%; text-align: center;">
            <div style="font-size: 8.5pt;">
                @if($finalAction === 'approved')
                    Menyetujui / <span style="text-decoration: line-through;">Tidak Menyetujui</span> *,
                @elseif($finalAction === 'rejected')
                    <span style="text-decoration: line-through;">Menyetujui</span> / Tidak Menyetujui *,
                @else
                    Menyetujui / Tidak Menyetujui *,
                @endif
            </div>
            <div style="font-weight: bold; font-size: 8.5pt;">VP IT Operation/ Pimpinan Unit Sistem Informasi Daerah</div>
            <div class="sig-box">
                @if($sigV3)
                    <img src="{{ $sigV3 }}" class="sig-img" alt="e-Sign Tahap 3">
                @else
                    &nbsp;
                @endif
            </div>
            <div class="sig-name">
                ( <u>&nbsp;&nbsp;{{ $v3User?->name ?? '..................................................' }}&nbsp;&nbsp;</u> )
            </div>
            @if($v3User?->nip)
                <div class="sig-nip">NIP. {{ $v3User->nip }}</div>
            @endif
        </td>
    </tr>
</table>

<div class="footnote">
    *) Coret yang tidak perlu
</div>

</body>
</html>
