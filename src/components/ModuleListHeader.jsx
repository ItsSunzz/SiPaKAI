import React, { useState } from 'react';
import {
  FileText,
  Hourglass,
  Check,
  X,
  ChevronRight,
  Download,
  RefreshCw,
  FilePlus,
  RotateCcw,
} from 'lucide-react';
import { api } from '../services/api';

const TRAIN_BANNER_SRC = '/images/kai-train3.jpg';

export function TrainBanner() {
  const [failed, setFailed] = useState(false);

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden pointer-events-none"
    >
      {!failed && (
        <img
          src={TRAIN_BANNER_SRC}
          alt=""
          onError={() => setFailed(true)}
          className="absolute right-0 top-0 h-full w-[58%] object-cover object-[75%_center]"
          style={{
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.15) 15%, rgba(0,0,0,0.8) 42%, #000 65%)',
            maskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.15) 15%, rgba(0,0,0,0.8) 42%, #000 65%)',
          }}
        />
      )}
    </div>
  );
}

export function ModuleListBanner({ title, description }) {
  return (
    <div className="relative rounded-2xl overflow-hidden bg-white border border-slate-100 min-h-[180px] flex items-center">
      <TrainBanner />
      <div className="relative px-6 py-7 sm:py-8 max-w-[540px]">
        <div className="flex items-stretch gap-3">
          <span className="w-1.5 rounded-full bg-[#f05a22] shrink-0" />
          <h1 className="text-2xl sm:text-[26px] leading-snug font-extrabold text-[#0b2046] tracking-tight">
            {title}
          </h1>
        </div>
        {description && (
          <p className="text-[13px] leading-relaxed text-slate-500 mt-2.5 pl-[18px] max-w-[460px]">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

export function ModuleActionBar({
  onDownloadTemplate,
  isDownloadingTemplate = false,
  downloadTitle = 'Unduh Template Resmi PDF',
  onRefresh,
  isLoading = false,
  onCreate,
  createLabel = 'Buat Permohonan Baru',
  createButtonId,
}) {
  const btnOutline =
    'inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-[#0b2046] hover:bg-slate-50 transition-colors shadow-xs cursor-pointer disabled:opacity-60';

  return (
    <div className="flex flex-wrap items-center justify-end gap-2.5 -mt-2">
      {onDownloadTemplate && (
        <button
          type="button"
          onClick={onDownloadTemplate}
          disabled={isDownloadingTemplate}
          title={downloadTitle}
          className={btnOutline}
        >
          <Download
            className={`w-4 h-4 text-slate-600 ${
              isDownloadingTemplate ? 'animate-bounce' : ''
            }`}
          />
          <span>{isDownloadingTemplate ? 'Mengunduh...' : 'Unduh Template'}</span>
        </button>
      )}
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className={btnOutline}
        >
          <RefreshCw
            className={`w-4 h-4 text-slate-600 ${isLoading ? 'animate-spin' : ''}`}
          />
          <span>Segarkan</span>
        </button>
      )}
      {onCreate && (
        <button
          type="button"
          id={createButtonId}
          onClick={onCreate}
          className="inline-flex items-center justify-center gap-2 h-9 px-4 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-lg text-xs font-bold transition-colors shadow-sm shadow-[#f05a22]/30 cursor-pointer"
        >
          <FilePlus className="w-4 h-4" />
          <span>{createLabel}</span>
        </button>
      )}
    </div>
  );
}

export function ModuleStatCards({
  totalCount = 0,
  pendingCount = 0,
  approvedCount = 0,
  rejectedCount = 0,
  totalLabel = 'Total Dokumen',
  pendingLabel = 'Menunggu Persetujuan',
  approvedLabel = 'Disetujui / Selesai',
  rejectedLabel = 'Ditolak / Revisi',
  activeTab,
  statusFilter,
  onSelectCard,
}) {
  const statCards = [
    {
      key: 'all',
      label: totalLabel,
      count: totalCount,
      hint: 'Berkas Dokumen',
      icon: <FileText className="w-6 h-6" />,
      circle: 'bg-[#0b2046] text-white',
      num: 'text-[#0b2046]',
      chev: 'bg-slate-100 text-[#0b2046]',
      active: 'border-[#0b2046]/40 ring-2 ring-[#0b2046]/10',
    },
    {
      key: 'in_review',
      label: pendingLabel,
      count: pendingCount,
      hint: 'Perlu Disposisi',
      icon: <Hourglass className="w-6 h-6" />,
      circle: 'bg-[#f05a22] text-white',
      num: 'text-[#f05a22]',
      chev: 'bg-orange-50 text-[#f05a22]',
      active: 'border-[#f05a22]/50 ring-2 ring-[#f05a22]/15',
    },
    {
      key: 'approved',
      label: approvedLabel,
      count: approvedCount,
      hint: 'Disetujui Penuh',
      icon: <Check className="w-7 h-7" strokeWidth={3} />,
      circle: 'bg-emerald-600 text-white',
      num: 'text-emerald-700',
      chev: 'bg-emerald-50 text-emerald-600',
      active: 'border-emerald-500/50 ring-2 ring-emerald-500/15',
    },
    {
      key: 'rejected',
      label: rejectedLabel,
      count: rejectedCount,
      hint: 'Dokumen Ditolak',
      icon: <X className="w-7 h-7" strokeWidth={3} />,
      circle: 'bg-rose-600 text-white',
      num: 'text-rose-600',
      chev: 'bg-rose-50 text-rose-500',
      active: 'border-rose-500/50 ring-2 ring-rose-500/15',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {statCards.map((c) => {
        const isCardActive =
          c.key === 'approved'
            ? activeTab === 'arsip'
            : c.key === 'all'
            ? statusFilter === 'all' && activeTab === 'permohonan'
            : activeTab === 'permohonan' && statusFilter === c.key;

        return (
          <div
            key={c.key}
            onClick={() => onSelectCard && onSelectCard(c.key)}
            className={`bg-white px-4 py-4 rounded-2xl border transition-all cursor-pointer shadow-[0_2px_10px_rgba(11,32,70,0.06)] hover:shadow-[0_6px_18px_rgba(11,32,70,0.10)] flex items-center gap-3 ${
              isCardActive ? c.active : 'border-slate-100 hover:border-slate-200'
            }`}
          >
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${c.circle}`}
            >
              {c.icon}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-slate-800 leading-tight">
                {c.label}
              </p>
              <h3 className={`text-[28px] leading-8 font-extrabold ${c.num}`}>
                {c.count}
              </h3>
              <p className="text-[11px] text-slate-500">{c.hint}</p>
            </div>
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${c.chev}`}
            >
              <ChevronRight className="w-4 h-4" />
            </span>
          </div>
        );
      })}
    </div>
  );
}

export async function downloadBackendPdfTemplate(type, filename) {
  const todayIso = new Date().toISOString().split('T')[0];
  const dots = '........................................';
  const payloads = {
    dsp01: {
      type: 'dsp01',
      data: {
        nomor_referensi: 'FR.SM/TI/011.004 (TEMPLATE)',
        tanggal_permohonan: todayIso,
        nama_pemohon: dots,
        nip_pemohon: '....................',
        unit_kerja: dots,
        business_area: 'B060',
      },
      items: [],
    },
    dsp02: {
      type: 'dsp02',
      data: {
        nomor_referensi: 'FR.SM/TI/011.005 (TEMPLATE)',
        business_area: 'B060',
        tanggal_pelaksanaan: todayIso,
        waktu_pelaksanaan: '09:00',
        lokasi: dots,
        konfirmasi_backup: true,
      },
      items: [],
    },
    dsp03: {
      type: 'dsp03',
      data: {
        nomor_referensi: 'FR.SM/TI/015.007 (TEMPLATE)',
        tanggal: todayIso,
        nama_pelaksana: dots,
        nipp_pelaksana: '....................',
        jabatan_pelaksana: dots,
        lokasi: dots,
        status_kondisi: 'Dimusnahkan',
      },
      items: [],
    },
    ho02: {
      type: 'ho02',
      data: {
        nomor_referensi: 'FR.SM/TI/011.002 (TEMPLATE)',
        business_area: 'B060',
        tanggal_serah_terima: todayIso,
        penyerah: { nama: dots, nipp: '....................', jabatan: dots },
        penerima: { nama: dots, nipp: '....................', jabatan: dots, unit_kerja: dots },
      },
      items: [],
    },
  };

  const blob = await api.previewPdf(payloads[type] || { type, data: {}, items: [] });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `Template-${String(type).toUpperCase()}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Banner notifikasi seragam untuk dokumen Ditolak (perlu revisi) & Draf tersimpan
 * pada Tab 1 (Daftar Permohonan) di seluruh modul.
 */
export function ModuleStatusNotices({
  activeTab,
  rejectedCount = 0,
  draftCount = 0,
  statusFilter,
  onToggleFilter,
  moduleLabel = 'Dokumen',
}) {
  if (activeTab !== 'permohonan') return null;

  return (
    <>
      {rejectedCount > 0 && (
        <div className="bg-rose-50/90 border border-rose-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-rose-900">
                Terdapat {rejectedCount} Dokumen {moduleLabel} yang Ditolak &amp; Memerlukan Revisi
              </h4>
              <p className="text-[11px] text-rose-700 mt-0.5">
                Buka dokumen yang ditolak untuk melihat catatan verifikator dan mengajukan ulang revisi.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleFilter(statusFilter === 'rejected' ? 'all' : 'rejected')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 cursor-pointer ${
              statusFilter === 'rejected'
                ? 'bg-rose-600 text-white'
                : 'bg-white border border-rose-300 text-rose-800 hover:bg-rose-100'
            }`}
          >
            {statusFilter === 'rejected'
              ? 'Tampilkan Semua'
              : `Lihat Dokumen Ditolak (${rejectedCount})`}
          </button>
        </div>
      )}

      {draftCount > 0 && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-amber-900">
                Tersimpan {draftCount} Dokumen Draf {moduleLabel}
              </h4>
              <p className="text-[11px] text-amber-700 mt-0.5">
                Dokumen draf belum diajukan ke Verifikator. Anda dapat membuka dan melanjutkan penyuntingan kapan saja.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleFilter(statusFilter === 'draft' ? 'all' : 'draft')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 cursor-pointer ${
              statusFilter === 'draft'
                ? 'bg-amber-600 text-white'
                : 'bg-white border border-amber-300 text-amber-800 hover:bg-amber-100'
            }`}
          >
            {statusFilter === 'draft' ? 'Tampilkan Semua' : `Filter Draf (${draftCount})`}
          </button>
        </div>
      )}
    </>
  );
}
