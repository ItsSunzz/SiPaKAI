import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  FilePlus,
  Search,
  RefreshCw,
  FileText,
  CheckCircle,
  CheckCircle2,
  XCircle,
  CheckSquare,
  Square,
  Eye,
  Clock,
  AlertCircle,
  FileDown,
  X,
  Loader2,
  Trash2,
  Edit3,
  Layers,
  RotateCcw,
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

export default function PenghapusanListPage({ user, defaultTab = 'permohonan' }) {
  const navigate = useNavigate();
  const location = useLocation();

  // Sesuai urutan tahapan proses (DSP-01 -> DSP-02 -> DSP-03) & alur tab:
  // - Tab 1: Daftar Permohonan -> pengajuan DSP-03 yang BELUM selesai disetujui semua verifikator + antrean DSP-02 Approved siap dibuat DSP-03
  // - Tab 2: Daftar Arsip Berita Acara -> hanya DSP-03 yang SUDAH disetujui semua verifikator
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tab') === 'arsip' || params.get('tab') === 'ba') return 'arsip';
    if (params.get('tab') === 'permohonan') return 'permohonan';
    return defaultTab;
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tab') === 'arsip' || params.get('tab') === 'ba') setActiveTab('arsip');
    else if (params.get('tab') === 'permohonan') setActiveTab('permohonan');
  }, [location.search]);

  const [approvedDsp02Docs, setApprovedDsp02Docs] = useState([]);
  const [dsp03Docs, setDsp03Docs] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [unitFilter, setUnitFilter] = useState('all');
  const [actionNotice, setActionNotice] = useState(null);

  // Multi-select approved DSP-02 to merge into a single DSP-03 Penghapusan Aset
  const [selectedPermohonanIds, setSelectedPermohonanIds] = useState([]);

  // PDF Preview Modal State
  const [isPreviewPdfModalOpen, setIsPreviewPdfModalOpen] = useState(false);
  const [previewPdfBlobUrl, setPreviewPdfBlobUrl] = useState(null);
  const [isLoadingPreviewPdf, setIsLoadingPreviewPdf] = useState(false);
  const [previewPdfError, setPreviewPdfError] = useState(null);
  const [previewDocTitle, setPreviewDocTitle] = useState('');

  const showToast = (msg) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const fetchAllData = async () => {
    setIsLoading(true);
    try {
      const [resDsp02, resDsp03] = await Promise.all([
        api.getDocuments({ type: 'dsp02', status: 'approved' }).catch(() => ({ data: [] })),
        api.getDocuments({ type: 'dsp03' }).catch(() => ({ data: [] })),
      ]);

      // 1. Berita Acara Pemusnahan (DSP-02) yang sudah berstatus APPROVED (strictly sequential, tidak melompat ke DSP-01)
      const raw02 = Array.isArray(resDsp02) ? resDsp02 : resDsp02?.data || [];
      const strictlyApproved02 = raw02.filter((doc) => {
        return (
          isFullyApprovedDoc(doc) &&
          (!doc.type || String(doc.type).toLowerCase() === 'dsp02')
        );
      });

      const mapped02 = strictlyApproved02.map((doc) => {
        const itemsArr = doc.items || doc.data?.items || [];
        const firstItem = itemsArr[0];
        const assetName =
          firstItem?.nama_aset ||
          firstItem?.nama_barang ||
          doc.data?.nama_aset ||
          'Aset TI Operasional';
        const totalQty =
          itemsArr.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0) ||
          itemsArr.length ||
          1;

        return {
          ...doc,
          id: doc.id,
          number: doc.number || doc.nomor || `BAP/000${doc.id}/X/2026`,
          ref_number: doc.data?.nomor_referensi || doc.data?.nomor_dsp01 || '-',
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
          nama_pelaksana:
            doc.requester?.name ||
            doc.requester?.nama ||
            doc.data?.nama_pemohon ||
            doc.data?.pelaksana?.nama ||
            'Petugas Pelaksana TI',
          lokasi:
            doc.data?.lokasi ||
            doc.data?.business_area ||
            doc.requester?.unit_kerja ||
            'DAOP 1 Jakarta',
          status_kondisi: 'Dimusnahkan',
          date: new Date(
            doc.data?.tanggal_pelaksanaan || doc.submitted_at || doc.created_at || Date.now()
          ).toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          status: 'approved',
          status_label: 'BA Pemusnahan Approved (Siap Dihapuskan)',
        };
      });
      setApprovedDsp02Docs(mapped02);

      // 2. Dokumen Penghapusan Aset (DSP-03)
      const raw03 = Array.isArray(resDsp03) ? resDsp03 : resDsp03?.data || [];
      const onlyDsp03 = raw03.filter(
        (doc) => !doc.type || String(doc.type).toLowerCase() === 'dsp03'
      );

      const mapped03 = onlyDsp03.map((doc) => {
        const chain =
          doc.data?.approval_chain ||
          [doc.data?.verifikator_1_id, doc.data?.verifikator_2_id].filter(Boolean);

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

        const currentApproverObj =
          doc.current_approver || doc.currentApprover || doc.penyetuju;
        const approverName =
          currentApproverObj?.nama || currentApproverObj?.name || '';
        const shortApprover = approverName ? approverName.split(' ')[0] : '';

        let stepLabel = 'Menunggu Verifikasi';
        if (currentStepNumber === 1) {
          stepLabel = `Tahap 1: Disetujui${shortApprover ? ` (${shortApprover})` : ''}`;
        } else if (currentStepNumber === 2) {
          stepLabel = `Tahap 2: Mengetahui${shortApprover ? ` (${shortApprover})` : ''}`;
        }

        const itemsArr = doc.items || doc.data?.items || [];
        const firstItem = itemsArr[0];
        const assetName =
          firstItem?.nama_barang ||
          firstItem?.nama_aset ||
          doc.data?.nama_barang ||
          'Aset TI Terkait';
        const totalQty =
          itemsArr.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0) ||
          itemsArr.length ||
          1;

        const saksiDisplay = doc.data?.saksi
          ? Array.isArray(doc.data.saksi)
            ? doc.data.saksi.join(', ')
            : String(doc.data.saksi)
          : '-';

        const mergedRefs = Array.isArray(doc.data?.merged_references)
          ? doc.data.merged_references
          : [];
        const fullyApproved = isFullyApprovedDoc(doc);

        return {
          ...doc,
          id: doc.id,
          number:
            doc.number ||
            doc.nomor ||
            (doc.status === 'draft'
              ? `DRAF-000${doc.id}`
              : `FR-PH/TI/000${doc.id}/2026`),
          ref_number:
            mergedRefs.length > 0
              ? mergedRefs.join(', ')
              : doc.data?.nomor_referensi || doc.data?.ref_ba || '-',
          merged_count: mergedRefs.length || 1,
          inventory_code: firstItem?.no_inventaris || firstItem?.id_aset || '-',
          type: 'dsp03',
          category_label:
            itemsArr.length > 1
              ? `${assetName} (+${itemsArr.length - 1} item lainnya)`
              : assetName,
          total_items: totalQty,
          nama_pelaksana:
            doc.data?.nama_pelaksana ||
            doc.requester?.name ||
            doc.requester?.nama ||
            'Petugas Pelaksana TI',
          nipp_pelaksana: doc.data?.nipp_pelaksana || doc.requester?.nip || '-',
          jabatan_pelaksana:
            doc.data?.jabatan_pelaksana ||
            (typeof doc.requester?.jabatan === 'object'
              ? doc.requester?.jabatan?.nama
              : doc.requester?.jabatan) ||
            'Pelaksana TI',
          lokasi:
            doc.data?.lokasi ||
            doc.requester?.unit_kerja ||
            'Kantor Pusat Bandung',
          status_kondisi: doc.data?.status_kondisi || 'Dimusnahkan',
          saksi: saksiDisplay,
          date: new Date(
            doc.data?.tanggal || doc.submitted_at || doc.created_at || Date.now()
          ).toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          raw_date: doc.data?.tanggal || doc.submitted_at || doc.created_at,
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
            ? 'Draf Penghapusan'
            : stepLabel,
        };
      });
      setDsp03Docs(mapped03);
    } catch {
      setApprovedDsp02Docs([]);
      setDsp03Docs([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  const handleDeleteDraft = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm('Apakah Anda yakin ingin menghapus draf formulir penghapusan ini?'))
      return;
    try {
      await api.deleteDocument(id);
      showToast('Draf formulir berhasil dihapus.');
      fetchAllData();
    } catch (err) {
      alert(err.message || 'Gagal menghapus draf.');
    }
  };

  // Pemisahan alur sesuai status verifikasi semua verifikator:
  // - Belum selesai disetujui semua verifikator -> Tab 1 (Daftar Permohonan)
  // - Sudah disetujui semua verifikator -> Tab 2 (Daftar Arsip Berita Acara)
  const dsp03InProgressDocs = dsp03Docs.filter((d) => !d.is_fully_approved);
  const dsp03ArsipApprovedDocs = dsp03Docs.filter((d) => d.is_fully_approved);

  const activeDsp03Dataset =
    activeTab === 'permohonan' ? dsp03InProgressDocs : dsp03ArsipApprovedDocs;

  // Filtered DSP-03 documents
  const filteredDocuments = activeDsp03Dataset.filter((doc) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      doc.number?.toLowerCase().includes(q) ||
      doc.ref_number?.toLowerCase().includes(q) ||
      doc.inventory_code?.toLowerCase().includes(q) ||
      doc.nama_pelaksana?.toLowerCase().includes(q) ||
      doc.category_label?.toLowerCase().includes(q) ||
      doc.lokasi?.toLowerCase().includes(q);

    const matchStatus =
      activeTab === 'arsip'
        ? true
        : statusFilter === 'all' ||
          (statusFilter === 'in_review' &&
            (doc.status === 'in_review' || doc.status === 'pending')) ||
          (statusFilter === 'draft' &&
            (doc.status === 'draft' || doc.status === 'draf')) ||
          (statusFilter === 'rejected' &&
            (doc.status === 'rejected' || doc.status === 'ditolak')) ||
          doc.status === statusFilter;

    const matchUnit =
      unitFilter === 'all' ||
      doc.lokasi?.toLowerCase().includes(unitFilter.toLowerCase());

    return matchQuery && matchStatus && matchUnit;
  });

  // Filtered approved DSP-02 ready to be pulled into DSP-03 (shown in Tab 1)
  const filteredApprovedDsp02 = approvedDsp02Docs.filter((doc) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      doc.number?.toLowerCase().includes(q) ||
      doc.ref_number?.toLowerCase().includes(q) ||
      doc.inventory_code?.toLowerCase().includes(q) ||
      doc.nama_pelaksana?.toLowerCase().includes(q) ||
      doc.category_label?.toLowerCase().includes(q) ||
      doc.lokasi?.toLowerCase().includes(q);
    const matchUnit =
      unitFilter === 'all' ||
      doc.lokasi?.toLowerCase().includes(unitFilter.toLowerCase());
    return matchQuery && matchUnit;
  });

  // Overall module metrics
  const totalCount = dsp03Docs.length;
  const pendingCount = dsp03InProgressDocs.filter(
    (d) => d.status === 'in_review' || d.status === 'pending'
  ).length;
  const approvedCount = dsp03ArsipApprovedDocs.length;
  const rejectedCount = dsp03InProgressDocs.filter(
    (d) => d.status === 'rejected' || d.status === 'ditolak'
  ).length;
  const draftCount = dsp03InProgressDocs.filter(
    (d) => d.status === 'draft' || d.status === 'draf'
  ).length;

  const toggleSelectPermohonan = (docId) => {
    setSelectedPermohonanIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleCreateMergedPenghapusan = () => {
    if (selectedPermohonanIds.length > 0) {
      const chosenDocs = approvedDsp02Docs.filter((d) =>
        selectedPermohonanIds.includes(d.id)
      );
      navigate(
        `/penghapusan/create?mode=ba&merge_ids=${selectedPermohonanIds.join(',')}`,
        { state: { mergedDocs: chosenDocs } }
      );
    } else {
      navigate('/penghapusan/create?mode=ba');
    }
  };

  const handleOpenReview = (doc) => {
    if (doc.type === 'dsp02') {
      navigate(`/berita-acara-pemusnahan/${doc.id}`);
    } else {
      navigate(`/penghapusan/${doc.id}`);
    }
  };

  // Preview PDF directly from List
  const handleQuickPreviewPdf = async (doc) => {
    setPreviewDocTitle(doc.number || 'Formulir Penghapusan Aset TI');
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
          type: 'dsp03',
          data: {
            nomor_referensi: doc.ref_number || doc.number,
            tanggal: doc.raw_date
              ? new Date(doc.raw_date).toISOString().split('T')[0]
              : new Date().toISOString().split('T')[0],
            nama_pelaksana: doc.nama_pelaksana || 'Petugas TI',
            nipp_pelaksana: doc.nipp_pelaksana || '-',
            jabatan_pelaksana: doc.jabatan_pelaksana || 'Pelaksana TI',
            lokasi: doc.lokasi || 'Kantor Pusat Bandung',
            status_kondisi: doc.status_kondisi || 'Dimusnahkan',
            saksi: doc.saksi || '',
            verifikator_1_id: doc.data?.verifikator_1_id || null,
            verifikator_2_id: doc.data?.verifikator_2_id || null,
          },
          items:
            doc.items && doc.items.length > 0
              ? doc.items.map((it) => ({
                  nama_barang:
                    it.nama_barang || it.nama_aset || doc.category_label,
                  jumlah: Number(it.jumlah) || 1,
                  serial_nomor: it.serial_nomor || it.serialNumber || '-',
                  no_inventaris: it.no_inventaris || it.id_aset || '-',
                  lokasi_aset: it.lokasi_aset || doc.lokasi,
                  keterangan: it.keterangan || '-',
                }))
              : [
                  {
                    nama_barang: doc.category_label || 'Aset TI Operasional',
                    jumlah: doc.total_items || 1,
                    serial_nomor: '-',
                    no_inventaris: doc.inventory_code || '-',
                    lokasi_aset: doc.lokasi,
                    keterangan: 'Penghapusan inventaris aktiva',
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
            Penghapusan Aset Teknologi Informasi
            <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs font-semibold rounded-md border border-blue-200">
              DSP-03 &bull; FR.SM/TI/015.007/10-2020
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {activeTab === 'permohonan'
              ? 'Tab 1: Daftar Penghapusan Aset TI — menampilkan pengajuan Penghapusan Aset TI (DSP-03) yang belum selesai disetujui semua verifikator serta daftar Berita Acara Pemusnahan (DSP-02 Approved) siap ditarik.'
              : 'Tab 2: Daftar Arsip Penghapusan Aset TI — menampilkan dokumen Penghapusan Aset TI (DSP-03) yang telah disetujui penuh oleh semua verifikator.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <DocumentImportActions
            type="dsp03"
            mode="list"
            onDraftCreated={(doc) => {
              fetchAllData();
              const newId = doc?.id || doc?.document?.id;
              if (newId) navigate(`/penghapusan/${newId}`);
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
            onClick={() => navigate('/penghapusan/create')}
            className="flex items-center gap-2 px-4 py-2 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
          >
            <FilePlus className="w-4 h-4" />
            <span>Buat Formulir Penghapusan [DSP-03]</span>
          </button>
        </div>
      </div>

      {/* Unified Two-Tab Header */}
      <ModuleTabHeader
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setStatusFilter('all');
        }}
        permohonanCount={dsp03InProgressDocs.length}
        arsipCount={dsp03ArsipApprovedDocs.length}
        approvedPermohonanCount={approvedDsp02Docs.length}
        selectedApprovedCount={selectedPermohonanIds.length}
        onCreateMergedBa={handleCreateMergedPenghapusan}
        onClearSelection={() => setSelectedPermohonanIds([])}
        moduleName="Berita Acara Pemusnahan (DSP-02)"
        permohonanLabel="Daftar Penghapusan Aset TI"
        arsipLabel="Daftar Arsip Penghapusan Aset TI"
        mergeActionLabel="Gabung BA DSP-02 ke Penghapusan"
        mergeSubmitLabel="Buat 1 Penghapusan Aset Gabungan"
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
              Total Penghapusan
            </p>
            <FileText className="w-5 h-5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-[#0b2046]">{totalCount}</h3>
            <span className="text-xs text-slate-500 font-medium">Berkas DSP-03</span>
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
              Ditolak / Revisi
            </p>
            <XCircle className="w-5 h-5 text-rose-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-rose-600">{rejectedCount}</h3>
            <span className="text-xs text-rose-700/80 font-medium">Perlu Revisi</span>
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
                ? 'Cari No. Penghapusan DSP-03, Berita Acara DSP-02 Approved, atau Aset...'
                : 'Cari Arsip Penghapusan Aset (DSP-03) yang telah disetujui...'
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
              <option value="draft">
                Draf Pengajuan {draftCount > 0 ? `(${draftCount})` : ''}
              </option>
              <option value="in_review">Menunggu Persetujuan</option>
              <option value="rejected">
                Ditolak / Revisi {rejectedCount > 0 ? `(${rejectedCount})` : ''}
              </option>
            </select>
          )}

          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none focus:border-[#f05a22]"
          >
            <option value="all">Semua Wilayah / Lokasi</option>
            <option value="Bandung">Kantor Pusat Bandung</option>
            <option value="DAOP 1">DAOP 1 Jakarta</option>
            <option value="DAOP 2">DAOP 2 Bandung</option>
            <option value="DAOP 6">DAOP 6 Yogyakarta</option>
            <option value="DAOP 8">DAOP 8 Surabaya</option>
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
            className="text-xs text-rose-600 hover:text-rose-800 font-bold ml-auto cursor-pointer"
          >
            Reset Filter
          </button>
        )}
      </div>

      {/* SECTION KHUSUS TAB 1: Berita Acara Pemusnahan (DSP-02) Approved — Dasar Berurutan untuk Penghapusan Aset */}
      {activeTab === 'permohonan' && (
        <div className="bg-white rounded-xl border border-emerald-200 overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 bg-emerald-50/70 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <h2 className="text-xs font-extrabold text-emerald-950 uppercase tracking-wider">
                  Berita Acara Pemusnahan (DSP-02) Berstatus Approved — Siap Dibuat / Digabung ke Penghapusan Aset ({filteredApprovedDsp02.length})
                </h2>
                <p className="text-[11px] text-emerald-800/80">
                  Sesuai urutan tahapan proses, Penghapusan Aset (DSP-03) hanya menarik data dari Berita Acara Pemusnahan (DSP-02) yang sudah disetujui semua verifikator (tidak melompati proses dari DSP-01).
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap min-w-[880px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-600 font-bold tracking-wider">
                <tr>
                  <th className="px-4 py-3 w-12 text-center">GABUNG</th>
                  <th className="px-4 py-3">NOMOR BA PEMUSNAHAN (DSP-02)</th>
                  <th className="px-4 py-3">RINCIAN ASET TI</th>
                  <th className="px-4 py-3">TANGGAL</th>
                  <th className="px-4 py-3">PELAKSANA &amp; LOKASI</th>
                  <th className="px-4 py-3">STATUS</th>
                  <th className="px-4 py-3 text-center">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                      Memuat daftar Berita Acara Pemusnahan (DSP-02 Approved)...
                    </td>
                  </tr>
                ) : filteredApprovedDsp02.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                      Belum ada Berita Acara Pemusnahan (DSP-02) yang berstatus Approved.
                    </td>
                  </tr>
                ) : (
                  filteredApprovedDsp02.map((doc) => {
                    const isSelectedForBa = selectedPermohonanIds.includes(doc.id);
                    return (
                      <tr
                        key={`dsp02-${doc.id}`}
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
                            title="Centang untuk menggabungkan ke 1 Formulir Penghapusan DSP-03"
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
                          <div className="text-[10px] text-slate-400">
                            Ref DSP-01: {doc.ref_number || '-'}
                          </div>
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
                          <div className="font-bold text-slate-900">{doc.nama_pelaksana}</div>
                          <div className="text-[10px] text-slate-400">{doc.lokasi}</div>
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
                                  `/penghapusan/create?mode=ba&merge_ids=${doc.id}`,
                                  { state: { mergedDocs: [doc] } }
                                )
                              }
                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#f05a22] hover:bg-[#d94a18] text-white transition-all shadow-2xs cursor-pointer"
                              title="Buat Formulir Penghapusan dari BA ini"
                              aria-label="Buat Penghapusan"
                            >
                              <Layers className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenReview(doc)}
                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all cursor-pointer"
                              title="Lihat Berita Acara Pemusnahan (DSP-02)"
                              aria-label="Lihat Berita Acara Pemusnahan"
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

      {/* MAIN TABLE: DSP-03 (Tab 1: Dalam Proses Verifikasi | Tab 2: Arsip Disetujui Semua Verifikator) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-xs font-extrabold text-[#0b2046] uppercase tracking-wider">
            {activeTab === 'permohonan'
              ? `Pengajuan Penghapusan Aset (DSP-03) Dalam Proses Verifikasi (${filteredDocuments.length})`
              : `Daftar Arsip Berita Acara Penghapusan Aset (DSP-03) — Disetujui Semua Verifikator (${filteredDocuments.length})`}
          </h2>
        </div>

        <table className="w-full text-left border-collapse text-xs whitespace-nowrap min-w-[900px]">
          <thead>
            <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <th className="px-4 py-3.5 w-12 text-center">NO</th>
              <th className="px-5 py-3.5">NOMOR PENGHAPUSAN ASET (DSP-03)</th>
              <th className="px-5 py-3.5">TIPE DOKUMEN</th>
              <th className="px-5 py-3.5">RINCIAN ASET &amp; KONDISI</th>
              <th className="px-5 py-3.5">TANGGAL</th>
              <th className="px-5 py-3.5">PELAKSANA &amp; LOKASI</th>
              <th className="px-5 py-3.5">STATUS</th>
              <th className="px-5 py-3.5 text-center">AKSI</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Memuat data dokumen penghapusan aset TI...</span>
                  </div>
                </td>
              </tr>
            ) : filteredDocuments.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                  <AlertCircle className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                  <span>
                    {activeTab === 'permohonan'
                      ? 'Tidak ada pengajuan Penghapusan Aset (DSP-03) yang sedang dalam proses persetujuan.'
                      : 'Belum ada arsip Penghapusan Aset (DSP-03) yang selesai disetujui semua verifikator.'}
                  </span>
                </td>
              </tr>
            ) : (
              filteredDocuments.map((doc, idx) => {
                const isApproved = doc.is_fully_approved;
                const isPending =
                  doc.status === 'in_review' || doc.status === 'pending';
                const isDraft = doc.status === 'draft' || doc.status === 'draf';
                const isRejected =
                  doc.status === 'rejected' || doc.status === 'ditolak';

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
                            Gabungan {doc.merged_count} BA Pemusnahan
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Ref DSP-02: {doc.ref_number || '-'}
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
                          ? 'DSP-03: Arsip Penghapusan'
                          : 'DSP-03: Pengajuan Penghapusan'}
                      </span>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-800 max-w-[230px] truncate">
                        {doc.category_label}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        Tag: {doc.inventory_code} • Kondisi:{' '}
                        <span className="font-bold text-rose-700">
                          {doc.status_kondisi}
                        </span>
                      </div>
                    </td>

                    <td className="px-5 py-3.5 text-slate-600 font-medium">
                      {doc.date}
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-[#0b2046] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                          {(doc.nama_pelaksana || 'US').substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {doc.nama_pelaksana}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {doc.lokasi}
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
                          onClick={(e) => {
                            e.stopPropagation();
                            handleQuickPreviewPdf(doc);
                          }}
                          className="w-8 h-8 inline-flex items-center justify-center bg-white hover:bg-slate-50 border border-slate-200 text-[#0b2046] rounded-lg transition-colors cursor-pointer shadow-2xs"
                          title="Pratinjau PDF Resmi"
                          aria-label="Pratinjau PDF Resmi"
                        >
                          <FileText className="w-4 h-4" />
                        </button>

                        {isDraft ? (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/penghapusan/${doc.id}/edit`);
                              }}
                              className="w-8 h-8 inline-flex items-center justify-center bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-lg transition-colors cursor-pointer shadow-xs"
                              title="Edit Draf"
                              aria-label="Edit Draf"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenReview(doc)}
                              className="w-8 h-8 inline-flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                              title="Lihat Detail"
                              aria-label="Lihat Detail"
                            >
                              <Eye className="w-4 h-4 text-slate-600" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteDraft(doc.id, e)}
                              className="w-8 h-8 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg transition-colors cursor-pointer"
                              title="Hapus Draf"
                              aria-label="Hapus Draf"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        ) : doc.can_revise ||
                          (isRejected &&
                            user &&
                            (String(doc.user_id || doc.requester?.id || '') ===
                              String(user.id) ||
                              user.role === 'super_admin')) ? (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/penghapusan/${doc.id}/revisi`);
                              }}
                              className="w-8 h-8 inline-flex items-center justify-center bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-colors shadow-2xs cursor-pointer"
                              title="Formulir Revisi"
                              aria-label="Formulir Revisi"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenReview(doc)}
                              className="w-8 h-8 inline-flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                              title="Lihat Detail"
                              aria-label="Lihat Detail"
                            >
                              <Eye className="w-4 h-4 text-slate-600" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenReview(doc)}
                            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors shadow-2xs cursor-pointer ${
                              doc.can_verify
                                ? 'bg-[#f05a22] hover:bg-[#d94a18] text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                            }`}
                            title={doc.can_verify ? 'Verifikasi & TTE' : 'Lihat Detail'}
                            aria-label={doc.can_verify ? 'Verifikasi & TTE' : 'Lihat Detail'}
                          >
                            {doc.can_verify ? (
                              <CheckSquare className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4 text-slate-600" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Quick PDF Preview Modal */}
      {isPreviewPdfModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white w-full max-w-5xl h-[88vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-[#0b2046] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-400" />
                  <span>Pratinjau Dokumen Resmi PDF (DSP-03)</span>
                </h3>
                <p className="text-xs text-slate-300 font-mono mt-0.5">
                  {previewDocTitle}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {previewPdfBlobUrl && (
                  <a
                    href={previewPdfBlobUrl}
                    download={`Berita_Acara_Penghapusan_Aset_${
                      previewDocTitle || 'DSP-03'
                    }.pdf`}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>Unduh PDF</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleClosePreviewPdf}
                  className="p-1.5 hover:bg-white/10 rounded-lg text-slate-300 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 relative">
              {isLoadingPreviewPdf && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/90 z-10">
                  <Loader2 className="w-8 h-8 text-[#0b2046] animate-spin mb-3" />
                  <p className="text-sm font-bold text-slate-800">
                    Menghasilkan Dokumen PDF dari Server...
                  </p>
                </div>
              )}

              {previewPdfError ? (
                <div className="p-8 text-center max-w-md mx-auto my-12 bg-white rounded-xl border border-rose-200 shadow-sm">
                  <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
                  <h4 className="font-bold text-sm text-slate-800">
                    Gagal Memuat PDF
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">{previewPdfError}</p>
                </div>
              ) : previewPdfBlobUrl ? (
                <iframe
                  src={previewPdfBlobUrl}
                  title="PDF Preview"
                  className="w-full h-full border-none"
                />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
