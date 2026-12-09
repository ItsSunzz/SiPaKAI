<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>{{ $doc->number }}</title>
<style>
    @page { margin: 2cm 2cm 2cm 2.2cm; }
    body { font-family: DejaVu Sans, sans-serif; font-size: 10.5pt; color: #111; }
    .kop { text-align: center; border-bottom: 2px solid #111; padding-bottom: 6px; margin-bottom: 14px; }
    .kop h1 { font-size: 15pt; margin: 0; letter-spacing: 1px; }
    .kop p { margin: 2px 0 0; font-size: 9pt; }
    h2 { text-align: center; font-size: 12.5pt; margin: 10px 0 2px; text-transform: uppercase; }
    .nomor { text-align: center; margin-bottom: 14px; font-size: 10pt; }
    table { width: 100%; border-collapse: collapse; }
    .meta td { padding: 3px 4px; vertical-align: top; }
    .meta td.k { width: 34%; }
    .meta td.c { width: 2%; }
    .group { font-weight: bold; padding-top: 8px !important; }
    .items { margin-top: 12px; }
    .items th, .items td { border: 1px solid #111; padding: 4px 5px; font-size: 9.5pt; vertical-align: top; }
    .items th { background: #e8e8e8; }
    .sign { margin-top: 26px; page-break-inside: avoid; }
    .sign td { text-align: center; vertical-align: top; width: 33%; padding: 4px; font-size: 10pt; }
    .sign img { height: 70px; max-width: 160px; }
    .sign .blank { height: 70px; }
    .foot { margin-top: 18px; font-size: 8.5pt; color: #555; }
</style>
</head>
<body>
@php
    $fmt = function ($v) {
        if (is_bool($v)) return $v ? 'Ya' : 'Tidak';
        if (is_array($v)) return implode(', ', $v);
        return $v === null || $v === '' ? '-' : $v;
    };
@endphp

<div class="kop">
    <h1>SIPAKAI</h1>
    <p>Sistem Pengelolaan Administrasi &amp; Dokumen</p>
</div>

<h2>{{ $def['title'] }}</h2>
<div class="nomor">Nomor: {{ $doc->number }}
    @if($doc->parent) &nbsp;|&nbsp; Ref: {{ $doc->parent->number }} @endif
</div>

@if($doc->status !== 'approved')
<div style="background-color: #fef3c7; border: 1px dashed #d97706; color: #92400e; padding: 4px 8px; margin-bottom: 12px; font-size: 8pt; text-align: center; border-radius: 4px; font-weight: bold; letter-spacing: 0.5px;">
    [ PRATINJAU DOKUMEN &mdash; DALAM PROSES VERIFIKASI ]
</div>
@endif

<table class="meta">
    @foreach($def['header'] as $key => [$label, $rule])
        @php $val = data_get($doc->data, $key); @endphp
        @if(is_array($val) && ! array_is_list($val))
            <tr><td colspan="3" class="group">{{ $label }}</td></tr>
        @else
            <tr>
                <td class="k">{{ $label }}</td><td class="c">:</td><td>{{ $fmt($val) }}</td>
            </tr>
        @endif
    @endforeach
</table>

<table class="items">
    <thead>
        <tr>
            <th style="width:4%">No</th>
            @foreach($def['items'] as $col => [$label, $rule])
                <th>{{ $label }}</th>
            @endforeach
        </tr>
    </thead>
    <tbody>
    @foreach($items as $i => $row)
        <tr>
            <td style="text-align:center">{{ $i + 1 }}</td>
            @foreach($def['items'] as $col => [$label, $rule])
                <td>{{ $fmt($row[$col] ?? null) }}</td>
            @endforeach
        </tr>
    @endforeach
    </tbody>
</table>

<table class="sign">
    <tr>
        <td>
            Pemohon / Pembuat<br>
            @if($requesterSig) <img src="{{ $requesterSig }}"> @else <div class="blank"></div> @endif
            <br><strong>{{ $doc->requester->name }}</strong><br>{{ $doc->requester->jabatan }}<br>NIP. {{ $doc->requester->nip }}
        </td>
        @foreach($approved as $a)
            <td>
                Disetujui{{ $a->approver->jabatan ? ' — '.$a->approver->jabatan : '' }}<br>
                @if($sigs[$a->id] ?? null) <img src="{{ $sigs[$a->id] }}"> @else <div class="blank"></div> @endif
                <br><strong>{{ $a->approver->name }}</strong><br>NIP. {{ $a->approver->nip }}<br>
                <small>{{ $a->acted_at?->timezone(config('app.timezone'))->format('d-m-Y H:i') }}</small>
            </td>
            @if($loop->iteration % 2 === 0 && ! $loop->last)
                </tr><tr>
            @endif
        @endforeach
    </tr>
</table>

<div class="foot">
    Dokumen ini dihasilkan secara elektronik oleh SIPAKAI dan sah tanpa tanda tangan basah tambahan.
    Dicetak: {{ now()->timezone(config('app.timezone'))->format('d-m-Y H:i') }}
</div>
</body>
</html>
