import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  FilePlus,
  Search,
  RefreshCw,
  Download,
  FileText,
  CheckCircle,
  XCircle,
  CheckSquare,
  Square,
  Eye,
  Clock,
  AlertCircle,
  X,
  Loader2,
  Edit3,
  RotateCcw,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../services/api';
import DocumentImportActions from '../components/DocumentImportActions';
import ModuleTabHeader from '../components/ModuleTabHeader';

// Cek apakah dokumen sudah selesai disetujui oleh semua verifikator
const isFullyApprovedDoc = (doc) => {
  const st = String(doc?.status || '').toLowerCase();
  if (st !== 'approved' && st !== 'signed' && st !== 'selesai') return false;
  if (Array.isArray(doc?.verification_steps) && doc.verification_steps.length > 0) {
    return doc.verification_steps.every(
      (step) => String(step.status || '').toLowerCase() === 'approved'
    );
  }
  return true;
};

export default function BaPemusnahanListPage({ user }) {
  const navigate = useNavigate();
  const location = useLocation();

  // Tab 1: Daftar Permohonan -> pengajuan DSP-02 yang belum selesai disetujui semua verifikator + antrean DSP-01 Approved siap dibuat BA
  // Tab 2: Daftar Arsip Berita Acara -> hanya DSP-02 yang SUDAH disetujui semua verifikator
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tab') === 'arsip' || params.get('tab') === 'ba') return 'arsip';
    return 'permohonan';
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tab') === 'arsip' || params.get('tab') === 'ba') setActiveTab('arsip');
    else if (params.get('tab') === 'permohonan') setActiveTab('permohonan');
  }, [location.search]);

  const [approvedPermohonanDocs, setApprovedPermohonanDocs] = useState([]);
  const [baDocs, setBaDocs] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [unitFilter, setUnitFilter] = useState('all');
  const [actionNotice, setActionNotice] = useState(null);

  // Multi-select approved DSP-01 to merge into a single Berita Acara Pemusnahan (DSP-02)
  const [selectedPermohonanIds, setSelectedPermohonanIds] = useState([]);

  // PDF Preview Modal State
  const [isPreviewPdfModalOpen, setIsPreviewPdfModalOpen] = useState(false);
  const [previewPdfBlobUrl, setPreviewPdfBlobUrl] = useState(null);
  const [isLoadingPreviewPdf, setIsLoadingPreviewPdf] = useState(false);
  const [previewPdfError, setPreviewPdfError] = useState(null);
  const [previewDocTitle, setPreviewDocTitle] = useState('');

  const isAdminOrSuper = !user || user.role === 'admin' || user.role === 'super_admin';

  const fetchAllData = async () => {
    setIsLoading(true);
    try {
      const [resDsp01, resDsp02] = await Promise.all([
        api.getDocuments({ type: 'dsp01', status: 'approved' }).catch(() => ({ data: [] })),
        api.getDocuments({ type: 'dsp02' }).catch(() => ({ data: [] })),
      ]);

      // 1. Permohonan Pemusnahan (DSP-01) yang sudah berstatus APPROVED (siap ditarik / digabung menjadi BA DSP-02)
      const raw01 = Array.isArray(resDsp01) ? resDsp01 : resDsp01?.data || [];
      const strictlyApproved01 = raw01.filter((doc) => {
        return (
          isFullyApprovedDoc(doc) &&
          (!doc.type || String(doc.type).toLowerCase() === 'dsp01')
        );
      });

      const mapped01 = strictlyApproved01.map((doc) => {
        const rawDoc = doc.data || {};
        const docNum = doc.number || doc.nomor || `PMH/000${doc.id}/X/2026`;
        const itemsArr = doc.items || rawDoc.items || [];
        const firstItem = itemsArr[0];
        const assetSummary = firstItem?.nama_aset
          ? `${firstItem.nama_aset}${
              itemsArr.length > 1 ? ` (+${itemsArr.length - 1} item lainnya)` : ''
            }`
          : 'Permohonan Pemusnahan Aset TI';

        return {
          ...doc,
          ...rawDoc,
          id: doc.id,
          number: docNum,
          inventory_code:
            firstItem?.id_aset ||
            doc.data?.id_aset ||
            doc.data?.no_inventaris ||
            `AST-KAI-${doc.id}`,
          type: 'dsp01',
          category_label: assetSummary,
          total_items: itemsArr.length || 1,
          requester_name:
            doc.requester?.name ||
            doc.requester?.nama ||
            doc.data?.nama_pemohon ||
            'Petugas TI',
          requester_unit:
            (typeof doc.requester?.jabatan === 'object'
              ? doc.requester?.jabatan?.nama
              : doc.requester?.jabatan) ||
            doc.requester?.unit_kerja ||
            doc.data?.unit_kerja ||
            'DAOP 1 Jakarta',
          date: new Date(
            doc.submitted_at || doc.created_at || Date.now()
          ).toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          status: 'approved',
          status_label: 'Approved (Siap Dibuat BA)',
        };
      });
      setApprovedPermohonanDocs(mapped01);

      // 2. Dokumen Berita Acara Pemusnahan (DSP-02)
      const raw02 = Array.isArray(resDsp02) ? resDsp02 : resDsp02?.data || [];
      const onlyDsp02 = raw02.filter(
        (doc) => !doc.type || String(doc.type).toLowerCase() === 'dsp02'
      );

      const mapped02 = onlyDsp02.map((doc) => {
        const chain =
          doc.data?.approval_chain ||
          [
            doc.data?.verifikator_1_id,
            doc.data?.verifikator_2_id,
            doc.data?.verifikator_3_id,
            doc.data?.verifikator_4_id,
          ].filter(Boolean);

        let currentStepNumber = 1;
        if (Array.isArray(chain) && chain.length > 0 && doc.penyetuju_id) {
          const idx = chain.findIndex((id) => Number(id) === Number(doc.penyetuju_id));
          if (idx !== -1) currentStepNumber = idx + 1;
        } else if (Array.isArray(doc.persetujuan) && doc.persetujuan.length > 0) {
          const pendingStep = doc.persetujuan.find(
            (p) => p.aksi === 'pending' || p.action === 'PENDING'
          );
          if (pendingStep) currentStepNumber = pendingStep.step || 1;
        }

        const currentApproverObj = doc.current_approver || doc.currentApprover || doc.penyetuju;
        const approverName = currentApproverObj?.nama || currentApproverObj?.name || '';
        const shortApprover = approverName ? approverName.split(' ')[0] : '';

        let stepLabel = 'Menunggu Verifikasi';
        if (currentStepNumber === 1) {
          stepLabel = `Tahap 1: Tim Pemusnahan${shortApprover ? ` (${shortApprover})` : ''}`;
        } else if (currentStepNumber === 2) {
          stepLabel = `Tahap 2: Pengelola Aset${shortApprover ? ` (${shortApprover})` : ''}`;
        } else if (currentStepNumber === 3) {
          stepLabel = `Tahap 3: Atasan Pengguna${shortApprover ? ` (${shortApprover})` : ''}`;
        } else if (currentStepNumber === 4) {
          stepLabel = `Tahap 4: VP IT Operation${shortApprover ? ` (${shortApprover})` : ''}`;
        }

        const itemsArr = doc.items || doc.data?.items || [];
        const firstItem = itemsArr[0];
        const assetName = firstItem?.nama_aset || doc.data?.nama_aset || 'Aset TI Operasional';
        const totalQty = itemsArr.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0) || 1;
        const mergedRefs = Array.isArray(doc.data?.merged_references)
          ? doc.data.merged_references
          : [];
        const fullyApproved = isFullyApprovedDoc(doc);

        return {
          ...doc,
          id: doc.id,
          number: doc.number || doc.nomor || `BAP/000${doc.id}/X/2026`,
          ref_number:
            mergedRefs.length > 0
              ? mergedRefs.join(', ')
              : doc.data?.nomor_referensi ||
                doc.data?.nomor_dsp01 ||
                `PMH/000${doc.id}/X/2026`,
          merged_count: mergedRefs.length || 1,
          inventory_code:
            firstItem?.id_aset ||
            firstItem?.no_inventaris ||
            doc.data?.id_aset ||
            `AST-KAI-${doc.id}`,
          type: 'dsp02',
          category_label:
            itemsArr.length > 1
              ? `${assetName} (+${itemsArr.length - 1} item lainnya)`
              : assetName,
          total_items: totalQty,
          requester_name:
            doc.requester?.name ||
            doc.requester?.nama ||
            doc.data?.nama_pemohon ||
            doc.data?.pelaksana?.nama ||
            'Petugas TI',
          requester_unit:
            doc.data?.business_area ||
            (typeof doc.requester?.jabatan === 'object'
              ? doc.requester?.jabatan?.nama
              : doc.requester?.jabatan) ||
            doc.requester?.unit_kerja ||
            doc.data?.lokasi ||
            'DAOP 1 Jakarta',
          date: new Date(
            doc.data?.tanggal_pelaksanaan || doc.submitted_at || doc.created_at || Date.now()
          ).toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          status: doc.status || 'in_review',
          is_fully_approved: fullyApproved,
          penyetuju_id: doc.penyetuju_id,
          current_step: currentStepNumber,
          current_approver_name: approverName,
          status_label: fullyApproved
            ? 'Disetujui Semua Verifikator (Diarsipkan)'
            : doc.status === 'rejected'
            ? 'Ditolak / Revisi'
            : doc.status === 'draft'
            ? 'Draf Berita Acara'
            : stepLabel,
        };
      });
      setBaDocs(mapped02);
    } catch {
      setApprovedPermohonanDocs([]);
      setBaDocs([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // Pemisahan alur sesuai status verifikasi semua verifikator:
  // - Belum selesai disetujui semua verifikator -> Tab 1 (Daftar Permohonan)
  // - Sudah disetujui semua verifikator -> Tab 2 (Daftar Arsip Berita Acara)
  const baInProgressDocs = baDocs.filter((d) => !d.is_fully_approved);
  const baArsipApprovedDocs = baDocs.filter((d) => d.is_fully_approved);

  const activeBaDataset =
    activeTab === 'permohonan' ? baInProgressDocs : baArsipApprovedDocs;

  // Filtered DSP-02 documents
  const filteredDocuments = activeBaDataset.filter((doc) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      doc.number?.toLowerCase().includes(q) ||
      doc.ref_number?.toLowerCase().includes(q) ||
      doc.inventory_code?.toLowerCase().includes(q) ||
      doc.requester_name?.toLowerCase().includes(q) ||
      doc.category_label?.toLowerCase().includes(q);

    const matchStatus =
      activeTab === 'arsip'
        ? true
        : statusFilter === 'all' ||
          doc.status === statusFilter ||
          (statusFilter === 'draft' && (doc.status === 'draft' || doc.status === 'draf')) ||
          (statusFilter === 'in_review' &&
            (doc.status === 'in_review' || doc.status === 'pending')) ||
          (statusFilter === 'rejected' &&
            (doc.status === 'rejected' || doc.status === 'ditolak'));

    const matchUnit =
      unitFilter === 'all' ||
      doc.requester_unit?.toLowerCase().includes(unitFilter.toLowerCase());

    return matchQuery && matchStatus && matchUnit;
  });

  // Filtered approved DSP-01 ready to be merged into BA (shown in Tab 1)
  const filteredApprovedDsp01 = approvedPermohonanDocs.filter((doc) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      doc.number?.toLowerCase().includes(q) ||
      doc.inventory_code?.toLowerCase().includes(q) ||
      doc.requester_name?.toLowerCase().includes(q) ||
      doc.category_label?.toLowerCase().includes(q);
    const matchUnit =
      unitFilter === 'all' ||
      doc.requester_unit?.toLowerCase().includes(unitFilter.toLowerCase());
    return matchQuery && matchUnit;
  });

  // Overall module metrics
  const totalCount = baDocs.length;
  const pendingCount = baInProgressDocs.filter(
    (d) => d.status === 'in_review' || d.status === 'pending'
  ).length;
  const approvedCount = baArsipApprovedDocs.length;
  const rejectedOrDraftCount = baInProgressDocs.filter(
    (d) => d.status === 'rejected' || d.status === 'draft' || d.status === 'draf'
  ).length;

  const toggleSelectPermohonan = (docId) => {
    setSelectedPermohonanIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleCreateMergedBeritaAcara = () => {
    if (selectedPermohonanIds.length > 0) {
      const chosenDocs = approvedPermohonanDocs.filter((d) =>
        selectedPermohonanIds.includes(d.id)
      );
      navigate(
        `/berita-acara-pemusnahan/create?merge_ids=${selectedPermohonanIds.join(',')}`,
        { state: { mergedDocs: chosenDocs } }
      );
    } else {
      navigate('/berita-acara-pemusnahan/create');
    }
  };

  const handleOpenReview = (doc) => {
    if (doc.type === 'dsp01') {
      navigate(`/pemusnahan/${doc.id}/review`);
    } else {
      navigate(`/berita-acara-pemusnahan/${doc.id}`);
    }
  };

  // Preview PDF directly from List
  const handleQuickPreviewPdf = async (doc) => {
    setPreviewDocTitle(doc.number || 'Berita Acara');
    setIsPreviewPdfModalOpen(true);
    setIsLoadingPreviewPdf(true);
    setPreviewPdfError(null);

    if (previewPdfBlobUrl) {
      URL.revokeObjectURL(previewPdfBlobUrl);
      setPreviewPdfBlobUrl(null);
    }

    try {
      let blob = null;
      if (doc.id && !isNaN(Number(doc.id))) {
        try {
          blob = await api.getDocumentPdfBlob(doc.id);
        } catch {
          blob = null;
        }
      }
      if (!blob) {
        const payload = {
          type: 'dsp02',
          data: {
            nomor_referensi: doc.ref_number || doc.number,
            business_area: doc.requester_unit || 'B060',
            tanggal_pelaksanaan:
              doc.data?.tanggal_pelaksanaan ||
              new Date().toISOString().split('T')[0],
            waktu_pelaksanaan: doc.data?.waktu_pelaksanaan || '10:00',
            lokasi:
              doc.data?.lokasi ||
              doc.requester_unit ||
              'Workshop TI Balai Yasa Manggarai',
            konfirmasi_backup: true,
          },
          items:
            doc.items && doc.items.length > 0
              ? doc.items.map((it) => ({
                  nama_aset: it.nama_aset || doc.category_label,
                  jenis_aset: it.jenis_aset || it.kategori || 'Fisik',
                  id_aset: it.id_aset || it.no_inventaris || doc.inventory_code,
                  jumlah: Number(it.jumlah) || 1,
                  satuan: it.satuan || 'Unit',
                  metode_pemusnahan: it.metode_pemusnahan || 'Penghancuran fisik',
                  keterangan: it.keterangan || 'Dimusnahkan',
                }))
              : [
                  {
                    nama_aset: doc.category_label || 'Aset TI Operasional',
                    jenis_aset: 'Fisik',
                    id_aset: doc.inventory_code || 'AST-KAI-01',
                    jumlah: doc.total_items || 1,
                    satuan: 'Unit',
                    metode_pemusnahan: 'Penghancuran fisik',
                    keterangan: 'Pemusnahan fisik tuntas',
                  },
                ],
        };
        blob = await api.previewPdf(payload);
      }
      const url = URL.createObjectURL(blob);
      setPreviewPdfBlobUrl(url);
    } catch (err) {
      setPreviewPdfError(
        err.message || 'Gagal menghasilkan pratinjau PDF dari server.'
      );
    } finally {
      setIsLoadingPreviewPdf(false);
    }
  };

  const handleClosePreviewPdf = () => {
    setIsPreviewPdfModalOpen(false);
    if (previewPdfBlobUrl) {
      URL.revokeObjectURL(previewPdfBlobUrl);
      setPreviewPdfBlobUrl(null);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 pb-12">
      {/* Toast Alert */}
      {actionNotice && (
        <div className="fixed top-5 right-5 z-50 p-4 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2.5 shadow-xl animate-in fade-in">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="ml-2 text-emerald-600 hover:text-emerald-900"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0b2046] flex items-center gap-3">
            Berita Acara Pemusnahan Aset TI
            <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs font-semibold rounded-md border border-blue-200">
              DSP-02 &bull; AUDIT &amp; COMPLIANCE TI
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {activeTab === 'permohonan'
              ? 'Tab 1: Daftar Berita Acara Pemusnahan — menampilkan pengajuan Berita Acara Pemusnahan (DSP-02) yang belum selesai disetujui semua verifikator serta daftar Permohonan Pemusnahan (DSP-01 Approved) yang siap dibuat/digabung.'
              : 'Tab 2: Daftar Arsip Berita Acara Pemusnahan — menampilkan Berita Acara Pemusnahan (DSP-02) yang telah disetujui penuh oleh semua verifikator.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <DocumentImportActions
            type="dsp02"
            mode="list"
            onDraftCreated={(doc) => {
              fetchAllData();
              const newId = doc?.id || doc?.document?.id;
              if (newId) navigate(`/berita-acara-pemusnahan/${newId}`);
            }}
          />
          <button
            type="button"
            onClick={fetchAllData}
            disabled={isLoading}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold hover:bg-slate-50 text-slate-700 transition-colors shadow-2xs cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-slate-500 ${
                isLoading ? 'animate-spin text-blue-600' : ''
              }`}
            />
            <span>Segarkan</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/berita-acara-pemusnahan/create')}
            className="flex items-center gap-2 px-4 py-2 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
          >
            <FilePlus className="w-4 h-4" />
            <span>Buat Berita Acara Pemusnahan [DSP-02]</span>
          </button>
        </div>
      </div>

      {/* Two-Tab Navigation Header */}
      <ModuleTabHeader
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setStatusFilter('all');
        }}
        permohonanCount={baInProgressDocs.length}
        arsipCount={baArsipApprovedDocs.length}
        approvedPermohonanCount={approvedPermohonanDocs.length}
        selectedApprovedCount={selectedPermohonanIds.length}
        onCreateMergedBa={handleCreateMergedBeritaAcara}
        onClearSelection={() => setSelectedPermohonanIds([])}
        moduleName="Permohonan Pemusnahan (DSP-01)"
        permohonanLabel="Daftar Berita Acara Pemusnahan"
        arsipLabel="Daftar Arsip Berita Acara Pemusnahan"
        mergeActionLabel="Gabung Permohonan DSP-01 ke BA"
        mergeSubmitLabel="Buat 1 Berita Acara Gabungan"
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div
          onClick={() => setStatusFilter('all')}
          className={`bg-white p-5 rounded-xl border transition-all cursor-pointer shadow-xs ${
            statusFilter === 'all' && activeTab === 'permohonan'
              ? 'border-[#0b2046] ring-1 ring-[#0b2046]/30'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Total Berita Acara
            </p>
            <FileText className="w-5 h-5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-[#0b2046]">{totalCount}</h3>
            <span className="text-xs text-slate-500 font-medium">Berkas DSP-02</span>
          </div>
        </div>

        <div
          onClick={() => {
            setActiveTab('permohonan');
            setStatusFilter('in_review');
          }}
          className={`bg-white p-5 rounded-xl border transition-all cursor-pointer shadow-xs ${
            activeTab === 'permohonan' && statusFilter === 'in_review'
              ? 'border-orange-500 ring-1 ring-orange-500/30'
              : 'border-orange-200 hover:border-orange-300'
          }`}
        >
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold text-orange-700 uppercase tracking-wider">
              Menunggu Persetujuan
            </p>
            <div className="w-6 h-6 rounded-full bg-orange-100 flex items-center justify-center">
              <Clock className="w-3.5 h-3.5 text-orange-600" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-orange-600">{pendingCount}</h3>
            <span className="text-xs text-orange-700/80 font-medium">Tab Permohonan</span>
          </div>
        </div>

        <div
          onClick={() => {
            setActiveTab('arsip');
            setStatusFilter('all');
          }}
          className={`bg-white p-5 rounded-xl border transition-all cursor-pointer shadow-xs ${
            activeTab === 'arsip'
              ? 'border-emerald-500 ring-1 ring-emerald-500/30'
              : 'border-emerald-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
              Disetujui / Arsip
            </p>
            <CheckCircle className="w-5 h-5 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-emerald-600">{approvedCount}</h3>
            <span className="text-xs text-emerald-700/80 font-medium">Tab Arsip (Sah)</span>
          </div>
        </div>

        <div
          onClick={() => {
            setActiveTab('permohonan');
            setStatusFilter('rejected');
          }}
          className={`bg-white p-5 rounded-xl border transition-all cursor-pointer shadow-xs ${
            activeTab === 'permohonan' && statusFilter === 'rejected'
              ? 'border-rose-500 ring-1 ring-rose-500/30'
              : 'border-rose-200 hover:border-rose-300'
          }`}
        >
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold text-rose-700 uppercase tracking-wider">
              Ditolak / Draf
            </p>
            <XCircle className="w-5 h-5 text-rose-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-rose-600">{rejectedOrDraftCount}</h3>
            <span className="text-xs text-rose-700/80 font-medium">Perlu Tindak Lanjut</span>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap gap-4 items-center shadow-xs">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'permohonan'
                ? 'Cari No. Berita Acara DSP-02, Permohonan DSP-01 Approved, atau Aset...'
                : 'Cari Arsip Berita Acara Pemusnahan (DSP-02) yang telah disetujui...'
            }
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#f05a22]"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          {activeTab === 'permohonan' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none focus:border-[#f05a22]"
            >
              <option value="all">Semua Status Dalam Proses</option>
              <option value="draft">Draf Berita Acara</option>
              <option value="in_review">Menunggu Persetujuan</option>
              <option value="rejected">Ditolak / Revisi</option>
            </select>
          )}

          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none focus:border-[#f05a22]"
          >
            <option value="all">Semua Wilayah / Unit</option>
            <option value="Kantor Pusat">Kantor Pusat</option>
            <option value="DAOP 1">DAOP 1 Jakarta</option>
            <option value="DAOP 6">DAOP 6 Yogyakarta</option>
            <option value="Balai Yasa">Balai Yasa Manggarai</option>
          </select>
        </div>
        {(searchQuery || statusFilter !== 'all' || unitFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
              setUnitFilter('all');
            }}
            className="text-xs text-rose-600 font-bold hover:underline ml-auto cursor-pointer"
          >
            Reset Filter
          </button>
        )}
      </div>

      {/* SECTION KHUSUS TAB 1: Permohonan Pemusnahan (DSP-01) Berstatus Approved yang Siap Digabungkan ke Berita Acara */}
      {activeTab === 'permohonan' && (
        <div className="bg-white rounded-xl border border-emerald-200 overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 bg-emerald-50/70 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <h2 className="text-xs font-extrabold text-emerald-950 uppercase tracking-wider">
                  Permohonan Pemusnahan (DSP-01) Berstatus Approved — Siap Dibuat / Digabung ke Berita Acara ({filteredApprovedDsp01.length})
                </h2>
                <p className="text-[11px] text-emerald-800/80">
                  Hanya permohonan DSP-01 yang telah disetujui penuh oleh semua verifikator yang tampil di sini. Centang beberapa untuk digabung ke 1 Berita Acara.
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap min-w-[880px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-600 font-bold tracking-wider">
                <tr>
                  <th className="px-4 py-3 w-12 text-center">GABUNG</th>
                  <th className="px-4 py-3">NOMOR PERMOHONAN (DSP-01)</th>
                  <th className="px-4 py-3">OBJEK &amp; PERANGKAT TI</th>
                  <th className="px-4 py-3">TANGGAL</th>
                  <th className="px-4 py-3">PEMOHON &amp; UNIT</th>
                  <th className="px-4 py-3">STATUS</th>
                  <th className="px-4 py-3 text-center">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                      Memuat daftar Permohonan Pemusnahan (DSP-01 Approved)...
                    </td>
                  </tr>
                ) : filteredApprovedDsp01.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                      Belum ada Permohonan Pemusnahan (DSP-01) yang berstatus Approved.
                    </td>
                  </tr>
                ) : (
                  filteredApprovedDsp01.map((doc) => {
                    const isSelectedForBa = selectedPermohonanIds.includes(doc.id);
                    return (
                      <tr
                        key={`dsp01-${doc.id}`}
                        className={`transition-colors ${
                          isSelectedForBa
                            ? 'bg-orange-50/60 hover:bg-orange-50'
                            : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => toggleSelectPermohonan(doc.id)}
                            className="inline-flex items-center justify-center text-slate-400 hover:text-[#f05a22] transition cursor-pointer"
                            title="Centang untuk menggabungkan ke 1 Berita Acara DSP-02"
                          >
                            {isSelectedForBa ? (
                              <CheckSquare className="w-4 h-4 text-[#f05a22]" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-[#0b2046] font-mono text-xs">
                            {doc.number}
                          </div>
                          <div className="text-[10px] text-slate-400">DSP-01 Approved</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800 max-w-[220px] truncate">
                            {doc.category_label}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            Tag: {doc.inventory_code}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 font-medium">{doc.date}</td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{doc.requester_name}</div>
                          <div className="text-[10px] text-slate-400">{doc.requester_unit}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2.5 py-1 text-[10px] font-bold rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200 inline-flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            <span>{doc.status_label}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/berita-acara-pemusnahan/create?merge_ids=${doc.id}`,
                                  { state: { mergedDocs: [doc] } }
                                )
                              }
                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#f05a22] hover:bg-[#d94a18] text-white transition-all shadow-2xs cursor-pointer"
                              title="Buat Berita Acara dari Permohonan ini"
                              aria-label="Buat Berita Acara"
                            >
                              <Layers className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenReview(doc)}
                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all cursor-pointer"
                              title="Lihat Rincian DSP-01"
                              aria-label="Lihat Rincian DSP-01"
                            >
                              <Eye className="w-4 h-4 text-slate-600" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MAIN TABLE: DSP-02 (Tab 1: Dalam Proses Verifikasi | Tab 2: Arsip Disetujui Semua Verifikator) */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-xs font-extrabold text-[#0b2046] uppercase tracking-wider">
            {activeTab === 'permohonan'
              ? `Pengajuan Berita Acara Pemusnahan (DSP-02) Dalam Proses Verifikasi (${filteredDocuments.length})`
              : `Daftar Arsip Berita Acara Pemusnahan (DSP-02) — Disetujui Semua Verifikator (${filteredDocuments.length})`}
          </h2>
        </div>

        <table className="w-full text-left text-xs whitespace-nowrap min-w-[900px]">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600 font-bold tracking-wider">
            <tr>
              <th className="px-4 py-3.5 w-12 text-center">NO</th>
              <th className="px-5 py-3.5">NOMOR BERITA ACARA (DSP-02)</th>
              <th className="px-5 py-3.5">TIPE FORMULIR</th>
              <th className="px-5 py-3.5">OBJEK &amp; PERANGKAT TI</th>
              <th className="px-5 py-3.5">TANGGAL</th>
              <th className="px-5 py-3.5">PEMOHON &amp; UNIT</th>
              <th className="px-5 py-3.5">STATUS</th>
              <th className="px-5 py-3.5 text-center">AKSI</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin text-[#f05a22]" />
                    <span>Memuat data Berita Acara Pemusnahan (DSP-02)...</span>
                  </div>
                </td>
              </tr>
            ) : filteredDocuments.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                  <AlertCircle className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                  <span>
                    {activeTab === 'permohonan'
                      ? 'Tidak ada pengajuan Berita Acara Pemusnahan (DSP-02) yang sedang dalam proses persetujuan.'
                      : 'Belum ada arsip Berita Acara Pemusnahan (DSP-02) yang selesai disetujui semua verifikator.'}
                  </span>
                </td>
              </tr>
            ) : (
              filteredDocuments.map((doc, idx) => {
                const isPending = doc.status === 'in_review' || doc.status === 'pending';
                const isApproved = doc.is_fully_approved;
                const isRejected = doc.status === 'rejected';
                const isDraft = doc.status === 'draft' || doc.status === 'draf';

                return (
                  <tr
                    key={doc.id || idx}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="px-4 py-3.5 text-center text-slate-400 font-medium">
                      {idx + 1}
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-[#0b2046] font-mono text-xs">
                          {doc.number}
                        </span>
                        {doc.merged_count > 1 && (
                          <span className="px-1.5 py-0.5 bg-orange-50 text-[#f05a22] border border-orange-200 rounded text-[9px] font-extrabold">
                            Gabungan {doc.merged_count} Permohonan
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Ref DSP-01: {doc.ref_number || '-'}
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                          activeTab === 'arsip'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-blue-50 text-[#0b2046] border-blue-200'
                        }`}
                      >
                        {activeTab === 'arsip'
                          ? 'DSP-02: Arsip Berita Acara'
                          : 'DSP-02: Pengajuan BA'}
                      </span>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-800 max-w-[220px] truncate">
                        {doc.category_label || doc.inventory_code}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        Tag: {doc.inventory_code}
                      </div>
                    </td>

                    <td className="px-5 py-3.5 text-slate-600 font-medium">
                      {doc.date}
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-[#0b2046] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                          {(doc.requester_name || 'US').substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {doc.requester_name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {doc.requester_unit}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2.5 py-1 text-[10px] font-bold rounded-full border inline-flex items-center gap-1.5 ${
                          isDraft
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : isPending
                            ? 'bg-orange-50 text-orange-700 border-orange-200'
                            : isApproved
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : isRejected
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isDraft
                              ? 'bg-amber-500'
                              : isPending
                              ? 'bg-orange-500 animate-pulse'
                              : isApproved
                              ? 'bg-emerald-500'
                              : isRejected
                              ? 'bg-rose-500'
                              : 'bg-slate-400'
                          }`}
                        ></span>
                        <span>{doc.status_label}</span>
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleQuickPreviewPdf(doc)}
                          className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-white border border-slate-200 text-[#0b2046] hover:bg-slate-50 shadow-2xs transition-all cursor-pointer"
                          title="Pratinjau PDF Berita Acara"
                          aria-label="Pratinjau PDF Berita Acara"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        {(() => {
                          if (isDraft) {
                            return (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate(`/berita-acara-pemusnahan/${doc.id}/edit`)
                                  }
                                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#f05a22] hover:bg-[#d94a18] text-white transition-all shadow-xs cursor-pointer"
                                  title="Edit Draf"
                                  aria-label="Edit Draf"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenReview(doc)}
                                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all cursor-pointer"
                                  title="Lihat Dokumen"
                                  aria-label="Lihat Dokumen"
                                >
                                  <Eye className="w-4 h-4 text-slate-600" />
                                </button>
                              </>
                            );
                          }
                          const canRevise = Boolean(
                            doc.can_revise !== undefined
                              ? doc.can_revise
                              : isRejected &&
                                  user &&
                                  (String(doc.user_id || doc.requester?.id || '') ===
                                    String(user.id) ||
                                    isAdminOrSuper)
                          );
                          if (canRevise) {
                            return (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate(`/berita-acara-pemusnahan/${doc.id}/revisi`)
                                  }
                                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition-all shadow-xs cursor-pointer"
                                  title="Formulir Revisi"
                                  aria-label="Formulir Revisi"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenReview(doc)}
                                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all cursor-pointer"
                                  title="Lihat Dokumen"
                                  aria-label="Lihat Dokumen"
                                >
                                  <Eye className="w-4 h-4 text-slate-600" />
                                </button>
                              </>
                            );
                          }
                          const canAct = Boolean(
                            doc.can_verify !== undefined
                              ? doc.can_verify
                              : isPending &&
                                  (isAdminOrSuper ||
                                    (user?.id &&
                                      doc.penyetuju_id &&
                                      Number(user.id) === Number(doc.penyetuju_id)))
                          );
                          return (
                            <button
                              type="button"
                              onClick={() => handleOpenReview(doc)}
                              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg transition-all shadow-xs cursor-pointer ${
                                canAct
                                  ? 'bg-[#f05a22] hover:bg-[#d94a18] text-white shadow-[#f05a22]/20'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                              }`}
                              title={canAct ? 'Review & Approval' : 'Lihat Dokumen'}
                              aria-label={canAct ? 'Review & Approval' : 'Lihat Dokumen'}
                            >
                              {canAct ? (
                                <CheckSquare className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4 text-slate-600" />
                              )}
                            </button>
                          );
                        })()}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* MODAL: Pratinjau PDF Berita Acara Backend DomPDF */}
      {isPreviewPdfModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl max-w-5xl w-full overflow-hidden border border-slate-200 flex flex-col h-[90vh]">
            <div className="bg-[#0a192f] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-sky-400" />
                <div>
                  <h3 className="font-bold text-sm">
                    Pratinjau PDF Berita Acara Pemusnahan (DSP-02)
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Format resmi langsung dari template backend SIPAKAI &bull; {previewDocTitle}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {previewPdfBlobUrl && (
                  <a
                    href={previewPdfBlobUrl}
                    download={`BAP-DSP02-${
                      previewDocTitle.replace(/[/\\?%*:|"<>]/g, '-') || 'Dokumen'
                    }.pdf`}
                    className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1 shadow-xs transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh PDF
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleClosePreviewPdf}
                  className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 p-2 sm:p-4 overflow-hidden flex items-center justify-center">
              {isLoadingPreviewPdf ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 text-slate-500">
                  <Loader2 className="w-8 h-8 text-[#f05a22] animate-spin" />
                  <p className="text-xs font-medium">
                    Menghasilkan pratinjau dokumen dari template backend...
                  </p>
                </div>
              ) : previewPdfError ? (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 p-6 rounded-xl max-w-md text-center space-y-2">
                  <p className="text-sm font-semibold">Gagal memuat pratinjau PDF</p>
                  <p className="text-xs text-rose-600">{previewPdfError}</p>
                </div>
              ) : previewPdfBlobUrl ? (
                <iframe
                  src={previewPdfBlobUrl}
                  title="Pratinjau PDF Berita Acara Pemusnahan"
                  className="w-full h-full rounded-lg border border-slate-300 shadow-sm bg-white"
                />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
