import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Download,
  X,
  CheckCircle2,
  Layers,
  CheckSquare,
  Square,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { api } from '../services/api';

export function extractInventoryCode(item, fallback = '') {
  if (!item || typeof item !== 'object') return fallback;

  const candidates = [
    item.no_inventaris,
    item.nomor_inventaris,
    item.id_aset,
    item.kode_aset,
    item.inventory_code,
    item.code,
    item.ci_id,
    item.asset?.no_inventaris,
    item.asset?.id_aset,
    item.asset?.inventory_code,
    item.asset?.code,
    item.snapshot_aset?.no_inventaris,
    item.snapshot_aset?.id_aset,
    item.snapshot_aset?.inventory_code,
    item.snapshot_aset?.code,
    item.asset_snapshot?.no_inventaris,
    item.asset_snapshot?.id_aset,
    item.asset_snapshot?.inventory_code,
    item.asset_snapshot?.code,
    item.sn,
    item.serial_number,
    item.serial_nomor,
  ];

  for (const val of candidates) {
    if (val !== undefined && val !== null) {
      const str = String(val).trim();
      if (str !== '' && str !== '-') {
        return str;
      }
    }
  }

  return fallback;
}

export function pickNonEmptyItems(...candidates) {
  for (const arr of candidates) {
    if (Array.isArray(arr) && arr.length > 0) {
      return arr;
    }
  }
  return [];
}

export function normalizeJenisAset(val) {
  if (!val) return 'Fisik';
  const str = String(val).toLowerCase();
  if (str.includes('jaringan') || str.includes('network')) return 'Jaringan';
  if (str.includes('hc') || str.includes('hardcopy')) return 'Informasi HC';
  if (str.includes('sc') || str.includes('softcopy')) return 'Informasi SC';
  if (
    str.includes('informasi') ||
    str.includes('software') ||
    str.includes('lisensi') ||
    str.includes('aplikasi')
  ) {
    return 'Informasi';
  }
  return 'Fisik';
}

export function mapPulledItemToBaItem(it, idx = 0) {
  const realCode = extractInventoryCode(it, '');
  return {
    id: Date.now() + idx,
    nama_aset:
      it.nama_aset ||
      it.nama_barang ||
      it.nama ||
      it.asset?.name ||
      it.snapshot_aset?.name ||
      it.asset_snapshot?.name ||
      'Aset TI Terkait',
    jenis_aset: normalizeJenisAset(
      it.jenis_aset ||
      it.kategori ||
      it.jenis ||
      it.asset?.type ||
      it.snapshot_aset?.type ||
      it.asset_snapshot?.type
    ),
    id_aset: realCode,
    jumlah: Number(it.jumlah) || 1,
    satuan: it.satuan || 'Unit',
    metode_pemusnahan: it.metode_pemusnahan || 'Penghancuran fisik',
    keterangan:
      it.keterangan ||
      it.alasan_pemusnahan ||
      it.alasan ||
      (it.source_doc_number
        ? `Dimusnahkan sesuai Permohonan ${it.source_doc_number}`
        : 'Dimusnahkan sesuai persetujuan DSP-01'),
  };
}

// Aturan Urutan Proses Resmi (Tidak Boleh Melompati Tahapan):
// 1. Berita Acara Pemusnahan (dsp02) HANYA menarik dari Permohonan Pemusnahan (dsp01) yang sudah Approved.
// 2. Penghapusan Aset (dsp03) HANYA menarik dari Berita Acara Pemusnahan (dsp02) yang sudah Approved (TIDAK BOLEH menarik langsung dari dsp01).
// 3. BAST Barang (ho01) menarik dari Permohonan BAST Barang (ho01) yang sudah Approved.
// 4. BAST User Aplikasi (ho02) menarik dari Permohonan BAST User Aplikasi (ho02) yang sudah Approved.
const STRICT_SOURCE_MAP = {
  dsp02: 'dsp01',
  dsp03: 'dsp02',
  ho01: 'ho01',
  ho02: 'ho02',
};

const SOURCE_MODULE_LABELS = {
  dsp01: 'Permohonan Pemusnahan Aset (DSP-01) [Approved]',
  dsp02: 'Berita Acara Pemusnahan Aset (DSP-02) [Approved]',
  dsp03: 'Formulir Penghapusan Aset (DSP-03) [Approved]',
  ho01: 'Permohonan Serah Terima Barang (HO-01) [Approved]',
  ho02: 'Permohonan Serah Terima User Aplikasi (HO-02) [Approved]',
};

const TARGET_MODULE_LABELS = {
  dsp02: 'Berita Acara Pemusnahan (DSP-02)',
  dsp03: 'Penghapusan Aset TI (DSP-03)',
  ho01: 'Berita Acara Serah Terima Barang (HO-01)',
  ho02: 'Berita Acara Serah Terima User Aplikasi (HO-02)',
};

export default function Dsp01PullModal({
  isOpen,
  onClose,
  targetType = 'dsp02', // 'dsp02' | 'dsp03' | 'ho01' | 'ho02'
  sourceType = null,
  allowMultiple = true,
  onSelectPrefill,
  customTitle = null,
  customSubtitle = null,
}) {
  // Enforce sequential stage without skipping
  const enforcedSourceType = STRICT_SOURCE_MAP[targetType] || sourceType || 'dsp01';

  const [searchQuery, setSearchQuery] = useState('');
  const [docList, setDocList] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [pullingId, setPullingId] = useState(null);
  const [isMergingBatch, setIsMergingBatch] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isDocApproved = (d) => {
    const st = String(d?.status || '').toLowerCase();
    return (
      st === 'approved' ||
      st === 'signed' ||
      st === 'selesai' ||
      Boolean(d?.second_party_signed) ||
      Boolean(d?.data?.penerima_signed_at)
    );
  };

  const fetchApprovedDocs = useCallback(
    async (q = '') => {
      setIsLoading(true);
      setErrorMsg('');
      try {
        let list = [];
        if (enforcedSourceType === 'dsp01') {
          try {
            const res = await api.getApprovedDsp01({
              target_type: 'dsp02',
              ...(q ? { q } : {}),
            });
            const raw = Array.isArray(res) ? res : res?.data || res?.documents || [];
            list = raw.filter(isDocApproved);
          } catch {
            const fallbackRes = await api.getDocuments({
              type: 'dsp01',
              status: 'approved',
              ...(q ? { q } : {}),
            });
            list = (fallbackRes?.data || []).filter(isDocApproved);
          }
        } else {
          // Hanya ambil dokumen dari tahap tepat sebelumnya yang sudah berstatus APPROVED
          const res = await api.getDocuments({
            type: enforcedSourceType,
            status: 'approved',
            ...(q ? { q } : {}),
          });
          const rawList = Array.isArray(res) ? res : res?.data || [];
          list = rawList.filter(isDocApproved);
        }

        if (q.trim()) {
          const lowerQ = q.toLowerCase().trim();
          list = list.filter((d) => {
            const num = String(d.number || d.no_dokumen || '').toLowerCase();
            const req = String(
              d.nama_pemohon ||
              d.requester_name ||
              d.requester?.name ||
              d.data?.nama_pemohon ||
              d.data?.nama_pelaksana ||
              d.data?.penyerah?.nama ||
              d.data?.penerima?.nama ||
              ''
            ).toLowerCase();
            const unit = String(
              d.unit_kerja ||
              d.requester_unit ||
              d.requester?.unit_kerja ||
              d.data?.unit_kerja ||
              d.data?.lokasi ||
              d.data?.business_area ||
              ''
            ).toLowerCase();
            return num.includes(lowerQ) || req.includes(lowerQ) || unit.includes(lowerQ);
          });
        }

        setDocList(list);
      } catch (err) {
        setErrorMsg(
          err.message ||
          `Gagal memuat daftar dokumen ${enforcedSourceType.toUpperCase()} yang telah disetujui.`
        );
        setDocList([]);
      } finally {
        setIsLoading(false);
      }
    },
    [enforcedSourceType]
  );

  useEffect(() => {
    if (isOpen) {
      setSelectedIds([]);
      fetchApprovedDocs('');
    }
  }, [isOpen, fetchApprovedDocs]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchApprovedDocs(searchQuery.trim());
  };

  const toggleSelectDoc = (docId) => {
    setSelectedIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === docList.length && docList.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(docList.map((d) => d.id));
    }
  };

  // Helper to resolve full details & items for a single document
  const resolveSingleDocPrefill = async (doc) => {
    let prefill = null;
    let pulledDoc = doc;

    if (enforcedSourceType === 'dsp01' && targetType === 'dsp02') {
      prefill = doc.dsp02_prefill || null;
      if (!prefill) {
        try {
          const pullRes = await api.pullDocumentFromDsp01(doc.id, 'dsp02');
          prefill = pullRes?.dsp02_prefill || pullRes?.prefill || pullRes?.data || pullRes;
          pulledDoc = pullRes?.parent_document || pullRes?.document || doc;
        } catch {
          try {
            const fullRes = await api.getDocument(doc.id);
            pulledDoc = fullRes?.document || fullRes?.data || fullRes || doc;
          } catch {
            pulledDoc = doc;
          }
          prefill = pulledDoc.dsp02_prefill || {
            parent_id: pulledDoc.id,
            data: pulledDoc.data || {},
            items: pulledDoc.items || pulledDoc.data?.items || [],
          };
        }
      }
    } else {
      try {
        const fullRes = await api.getDocument(doc.id);
        pulledDoc = fullRes?.document || fullRes?.data || fullRes || doc;
      } catch {
        pulledDoc = doc;
      }
      prefill = {
        parent_id: pulledDoc.id,
        data: pulledDoc.data || {},
        items:
          pulledDoc.items ||
          pulledDoc.data?.items ||
          pulledDoc.data?.accounts ||
          [],
      };
    }

    const headerData = prefill?.data || prefill?.header || pulledDoc?.data || {};
    const rawItems = pickNonEmptyItems(
      prefill?.items,
      prefill?.data?.items,
      headerData?.items,
      headerData?.accounts,
      pulledDoc?.items,
      pulledDoc?.data?.items,
      pulledDoc?.data?.accounts,
      doc?.items,
      doc?.data?.items
    );

    const docNumber =
      doc.number ||
      doc.no_dokumen ||
      headerData.nomor_referensi ||
      `${enforcedSourceType.toUpperCase()}-${doc.id}`;

    const parentDocObj = {
      id: doc.id,
      number: docNumber,
      type: enforcedSourceType,
      nama_pemohon:
        doc.nama_pemohon ||
        doc.requester_name ||
        doc.requester?.name ||
        headerData.nama_pemohon ||
        headerData.nama_pelaksana ||
        headerData.penyerah?.nama ||
        '-',
      unit_kerja:
        doc.unit_kerja ||
        doc.requester_unit ||
        doc.requester?.unit_kerja ||
        headerData.unit_kerja ||
        headerData.lokasi ||
        headerData.business_area ||
        '-',
      tanggal_permohonan:
        doc.tanggal_permohonan ||
        headerData.tanggal_permohonan ||
        headerData.tanggal_pelaksanaan ||
        headerData.tanggal ||
        headerData.tanggal_serah_terima ||
        doc.date ||
        '',
    };

    const taggedItems = (Array.isArray(rawItems) ? rawItems : []).map((it) => ({
      ...it,
      source_doc_id: doc.id,
      source_doc_number: docNumber,
    }));

    return {
      parentId: doc.id,
      parentDoc: parentDocObj,
      headerData,
      items: taggedItems,
      rawPrefill: prefill,
    };
  };

  // Single document pull
  const handleChooseDocument = async (doc) => {
    setPullingId(doc.id);
    setErrorMsg('');
    try {
      const resolved = await resolveSingleDocPrefill(doc);
      onSelectPrefill({
        ...resolved,
        parentIds: [resolved.parentId],
        parentDocs: [resolved.parentDoc],
        mergedReferenceNumbers: resolved.parentDoc.number,
        isBatchMerge: false,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menarik data dari dokumen.');
    } finally {
      setPullingId(null);
    }
  };

  // Multi-document batch merge
  const handleMergeSelectedDocuments = async () => {
    if (selectedIds.length === 0) return;
    setIsMergingBatch(true);
    setErrorMsg('');
    try {
      const selectedDocs = docList.filter((d) => selectedIds.includes(d.id));
      const resolvedList = await Promise.all(selectedDocs.map((d) => resolveSingleDocPrefill(d)));

      const first = resolvedList[0];
      const allParentIds = resolvedList.map((r) => r.parentId);
      const allParentDocs = resolvedList.map((r) => r.parentDoc);
      const combinedRefNumbers = allParentDocs.map((p) => p.number).filter(Boolean).join(', ');
      const combinedPemohon = Array.from(
        new Set(allParentDocs.map((p) => p.nama_pemohon).filter((n) => n && n !== '-'))
      ).join(', ');
      const combinedUnits = Array.from(
        new Set(allParentDocs.map((p) => p.unit_kerja).filter((u) => u && u !== '-'))
      ).join(', ');

      const combinedItems = resolvedList.flatMap((r) => r.items);

      onSelectPrefill({
        parentId: first.parentId,
        parentIds: allParentIds,
        parentDoc: {
          ...first.parentDoc,
          number: combinedRefNumbers,
          nama_pemohon: combinedPemohon || first.parentDoc.nama_pemohon,
          unit_kerja: combinedUnits || first.parentDoc.unit_kerja,
        },
        parentDocs: allParentDocs,
        mergedReferenceNumbers: combinedRefNumbers,
        isBatchMerge: resolvedList.length > 1,
        headerData: {
          ...(first.headerData || {}),
          nomor_referensi: combinedRefNumbers,
          merged_parent_ids: allParentIds,
          merged_references: allParentDocs.map((p) => p.number),
        },
        items: combinedItems,
        rawPrefill: first.rawPrefill,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menggabungkan dokumen terpilih.');
    } finally {
      setIsMergingBatch(false);
    }
  };

  if (!isOpen) return null;

  const sourceLabel = SOURCE_MODULE_LABELS[enforcedSourceType] || enforcedSourceType.toUpperCase();
  const targetLabel = TARGET_MODULE_LABELS[targetType] || targetType.toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0b2046] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
              <Layers className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold tracking-wide">
                {customTitle || `Tarik & Gabungkan dari ${sourceLabel}`}
              </h3>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {customSubtitle ||
                  `Sesuai urutan proses berjenjang, ${targetLabel} hanya dapat menarik dokumen dari ${sourceLabel} yang telah disetujui penuh.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sequential Process Indicator Bar */}
        <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 font-bold text-slate-700">
            <span className="px-2 py-0.5 rounded bg-blue-100 text-[#0b2046]">
              Alur Berurutan Wajib
            </span>
            {targetType === 'dsp02' && (
              <span className="flex items-center gap-1.5 text-slate-700">
                <strong className="text-emerald-700">1. Permohonan Pemusnahan (DSP-01 Approved)</strong>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <strong className="text-[#f05a22]">2. Berita Acara Pemusnahan (DSP-02)</strong>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-slate-400">3. Penghapusan Aset (DSP-03)</span>
              </span>
            )}
            {targetType === 'dsp03' && (
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="text-slate-400">1. Permohonan Pemusnahan (DSP-01)</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <strong className="text-emerald-700">2. Berita Acara Pemusnahan (DSP-02 Approved)</strong>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <strong className="text-[#f05a22]">3. Penghapusan Aset (DSP-03)</strong>
              </span>
            )}
            {(targetType === 'ho01' || targetType === 'ho02') && (
              <span className="flex items-center gap-1.5 text-slate-700">
                <strong className="text-emerald-700">1. Permohonan Disetujui ({enforcedSourceType.toUpperCase()})</strong>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <strong className="text-[#f05a22]">2. Berita Acara ({targetType.toUpperCase()})</strong>
              </span>
            )}
          </div>
          <span className="text-slate-500 font-medium">
            Tidak melompati tahapan proses
          </span>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Cari nomor dokumen ${enforcedSourceType.toUpperCase()} yang telah Approved...`}
                  className="w-full pl-10 pr-4 py-2.5 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#0b2046]"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="px-4 py-2.5 rounded-xl bg-[#0b2046] hover:bg-[#163368] text-white text-xs font-bold transition cursor-pointer"
              >
                Cari
              </button>
            </form>

            {allowMultiple && docList.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer shrink-0"
              >
                {selectedIds.length === docList.length && docList.length > 0 ? (
                  <CheckSquare className="w-4 h-4 text-[#f05a22]" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                <span>
                  {selectedIds.length === docList.length ? 'Batal Pilih Semua' : 'Pilih Semua'}
                </span>
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

          {/* Selection info bar */}
          {allowMultiple && selectedIds.length > 0 && (
            <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
              <div className="flex items-center gap-2.5 text-xs text-orange-950">
                <span className="px-2.5 py-0.5 rounded-full bg-[#f05a22] text-white font-extrabold text-[11px]">
                  {selectedIds.length} Dokumen Dipilih
                </span>
                <span className="font-medium">
                  Seluruh rincian aset/item dari {selectedIds.length} dokumen {enforcedSourceType.toUpperCase()} terpilih akan digabung ke dalam 1 {targetLabel}.
                </span>
              </div>
              <button
                type="button"
                onClick={handleMergeSelectedDocuments}
                disabled={isMergingBatch}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#f05a22] hover:bg-[#d94a18] text-white text-xs font-extrabold shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {isMergingBatch
                    ? 'Menggabungkan Data...'
                    : `Gabungkan ${selectedIds.length} Dokumen`}
                </span>
              </button>
            </div>
          )}

          <div className="max-h-96 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
            {isLoading ? (
              <div className="py-12 text-center text-xs text-slate-500 font-medium">
                Memuat daftar dokumen {sourceLabel}...
              </div>
            ) : docList.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Tidak ada dokumen <strong>{sourceLabel}</strong> berstatus <strong>Approved</strong> yang ditemukan.
              </div>
            ) : (
              docList.map((doc) => {
                const isSelected = selectedIds.includes(doc.id);
                const docNumber =
                  doc.number || doc.no_dokumen || `${enforcedSourceType.toUpperCase()}-#${doc.id}`;
                const pemohon =
                  doc.nama_pemohon ||
                  doc.requester_name ||
                  doc.requester?.name ||
                  doc.data?.nama_pemohon ||
                  doc.data?.nama_pelaksana ||
                  doc.data?.penyerah?.nama ||
                  'Pemohon TI';
                const unitKerja =
                  doc.unit_kerja ||
                  doc.requester_unit ||
                  doc.requester?.unit_kerja ||
                  doc.data?.unit_kerja ||
                  doc.data?.lokasi ||
                  doc.data?.business_area ||
                  'DAOP 1 Jakarta';
                const itemsCount =
                  doc.items_count ??
                  (Array.isArray(doc.items)
                    ? doc.items.length
                    : Array.isArray(doc.data?.items)
                      ? doc.data.items.length
                      : Array.isArray(doc.data?.accounts)
                        ? doc.data.accounts.length
                        : 1);

                return (
                  <div
                    key={doc.id}
                    onClick={() => allowMultiple && toggleSelectDoc(doc.id)}
                    className={`p-4 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${allowMultiple ? 'cursor-pointer' : ''
                      } ${isSelected ? 'bg-orange-50/70 hover:bg-orange-50' : 'hover:bg-blue-50/40'}`}
                  >
                    <div className="flex items-start gap-3">
                      {allowMultiple && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectDoc(doc.id);
                          }}
                          className="mt-0.5 text-slate-400 hover:text-[#f05a22] transition"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-5 h-5 text-[#f05a22]" />
                          ) : (
                            <Square className="w-5 h-5" />
                          )}
                        </button>
                      )}
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase">
                            <CheckCircle2 className="w-3 h-3" /> Approved
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                            {enforcedSourceType.toUpperCase()}
                          </span>
                          <span className="text-xs font-extrabold text-[#0b2046] font-mono">
                            {docNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">
                            {itemsCount} Aset TI
                          </span>
                        </div>
                        <p className="text-xs text-slate-700">
                          Pemohon / Pelaksana: <strong>{pemohon}</strong> • Unit Kerja: <strong>{unitKerja}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleChooseDocument(doc)}
                        disabled={pullingId === doc.id || isMergingBatch}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-[#0b2046] border border-slate-300 text-xs font-bold shadow-2xs transition shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#f05a22]" />
                        <span>{pullingId === doc.id ? 'Menarik Data...' : 'Tarik Dokumen Ini'}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500 shrink-0">
          <span>
            Hanya menampilkan dokumen <strong>{enforcedSourceType.toUpperCase()}</strong> yang telah berstatus <strong>Approved</strong> sesuai urutan tahapan proses.
          </span>
          <div className="flex items-center gap-2">
            {allowMultiple && selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleMergeSelectedDocuments}
                disabled={isMergingBatch}
                className="px-4 py-1.5 rounded-lg bg-[#f05a22] hover:bg-[#d94a18] text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                {isMergingBatch
                  ? 'Menggabungkan...'
                  : `Gabungkan (${selectedIds.length}) Dokumen`}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
