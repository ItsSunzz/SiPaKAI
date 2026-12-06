import React from 'react';
import {
  ClipboardList,
  Archive,
  Layers,
  Sparkles,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';

/**
 * Komponen Tab Seragam untuk seluruh modul SiPaKAI:
 * - Tab 1: Daftar Permohonan – menampilkan data permohonan.
 * - Tab 2: Daftar Arsip Berita Acara – menampilkan berita acara yang sudah dibuat dan diarsipkan.
 * Dilengkapi banner penggabungan beberapa permohonan yang telah disetujui ke dalam satu Berita Acara.
 */
export default function ModuleTabHeader({
  activeTab,
  onTabChange,
  permohonanCount = 0,
  arsipCount = 0,
  approvedPermohonanCount = 0,
  selectedApprovedCount = 0,
  onCreateMergedBa = null,
  onClearSelection = null,
  moduleName = 'Aset TI',
  permohonanLabel = 'Daftar Permohonan',
  arsipLabel = 'Daftar Arsip',
  mergeActionLabel = 'Gabung ke Berita Acara',
  mergeSubmitLabel = 'Buat 1 Berita Acara Gabungan',
}) {
  return (
    <div className="space-y-3">
      {/* Unified Two-Tab Bar */}
      <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
        <div className="flex flex-1 items-center gap-1.5">
          {/* Tab 1: Daftar Permohonan */}
          <button
            type="button"
            id="tab-daftar-permohonan"
            onClick={() => onTabChange('permohonan')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              activeTab === 'permohonan'
                ? 'bg-[#0b2046] text-white shadow-sm'
                : 'text-slate-600 hover:text-[#0b2046] hover:bg-slate-50'
            }`}
          >
            <ClipboardList
              className={`w-4 h-4 ${
                activeTab === 'permohonan' ? 'text-orange-400' : 'text-slate-400'
              }`}
            />
            <span>Tab 1: {permohonanLabel}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                activeTab === 'permohonan'
                  ? 'bg-white/15 text-white'
                  : 'bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              {permohonanCount}
            </span>
          </button>

          {/* Tab 2: Daftar Arsip Berita Acara */}
          <button
            type="button"
            id="tab-daftar-arsip-ba"
            onClick={() => onTabChange('arsip')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              activeTab === 'arsip'
                ? 'bg-[#0b2046] text-white shadow-sm'
                : 'text-slate-600 hover:text-[#0b2046] hover:bg-slate-50'
            }`}
          >
            <Archive
              className={`w-4 h-4 ${
                activeTab === 'arsip' ? 'text-emerald-400' : 'text-slate-400'
              }`}
            />
            <span>Tab 2: {arsipLabel}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                activeTab === 'arsip'
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/30'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              {arsipCount}
            </span>
          </button>
        </div>

        {/* Quick Merge Action Button in Tab Bar */}
        {onCreateMergedBa && (
          <div className="flex items-center justify-end gap-2 px-1">
            <button
              type="button"
              onClick={onCreateMergedBa}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#f05a22] border border-orange-200 text-xs font-extrabold transition-all cursor-pointer shadow-2xs"
              title="Gabungkan satu atau beberapa permohonan yang telah disetujui ke dalam satu Berita Acara"
            >
              <Layers className="w-3.5 h-3.5 text-[#f05a22]" />
              <span>
                {selectedApprovedCount > 0
                  ? `Gabungkan ${selectedApprovedCount} Dokumen Terpilih`
                  : mergeActionLabel}
              </span>
              {approvedPermohonanCount > 0 && selectedApprovedCount === 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#f05a22] text-white text-[10px] font-bold">
                  {approvedPermohonanCount} Siap
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Floating / Active Selection Bar when user checks multiple approved items */}
      {selectedApprovedCount > 0 && onCreateMergedBa && (
        <div className="bg-gradient-to-r from-[#0b2046] to-[#16366f] text-white rounded-xl p-3.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-orange-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold">
                  {selectedApprovedCount} Dokumen Disetujui Dipilih untuk Penggabungan
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-bold">
                  Multi-Dokumen ➔ 1 Dokumen Gabungan
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Seluruh aset/item dari {selectedApprovedCount} dokumen {moduleName} yang dipilih akan digabungkan ke dalam satu berkas terpadu.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onClearSelection && (
              <button
                type="button"
                onClick={onClearSelection}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                Batal Pilih
              </button>
            )}
            <button
              type="button"
              onClick={onCreateMergedBa}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f05a22] hover:bg-[#d94a18] text-white text-xs font-extrabold shadow-sm transition cursor-pointer"
            >
              <span>{mergeSubmitLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
