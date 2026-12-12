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
  Edit3,
  FileEdit,
  Hourglass,
  Check,
  X,
  ChevronRight,
  ChevronDown,
  Filter,
  Layers,
} from 'lucide-react';
import { api } from '../services/api';
import ModuleTabHeader from '../components/ModuleTabHeader';

// Foto lokomotif untuk banner header (letakkan file di folder public/images/)
// Jika file belum ada, banner otomatis memakai ilustrasi cadangan.
const TRAIN_BANNER_SRC = '/images/kai-train3.jpg';


function TrainBanner() {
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
          className="
            absolute
            right-0
            top-0
            h-full
            w-[58%]
            object-cover
            object-[75%_center]
          "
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

// Cek apakah dokumen sudah selesai disetujui oleh semua verifikator
const isFullyApprovedDoc = (doc) => {
  const st = String(doc?.status || '').toLowerCase();
  const statusApproved =
    st === 'approved' ||
    st === 'signed' ||
    st === 'selesai' ||
    Boolean(doc?.second_party_signed);
  if (!statusApproved) return false;
  if (Array.isArray(doc?.verification_steps) && doc.verification_steps.length > 0) {
    return doc.verification_steps.every(
      (step) => String(step.status || '').toLowerCase() === 'approved'
    );
  }
  return true;
};

export default function BastBarangListPage({ user, defaultTab = 'permohonan' }) {
  const navigate = useNavigate();
  const location = useLocation();

  // Tab State: 'permohonan' (Tab 1: Daftar Permohonan) | 'arsip' (Tab 2: Daftar Arsip Berita Acara)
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

  const [documents, setDocuments] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [unitFilter, setUnitFilter] = useState('all');
  const [actionNotice, setActionNotice] = useState(null);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);

  // Multi-select approved permohonan to merge into a single Berita Acara
  const [selectedPermohonanIds, setSelectedPermohonanIds] = useState([]);

  const isAdminOrSuper = !user || user.role === 'admin' || user.role === 'super_admin';

  const showToast = (msg) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const fetchDocs = async () => {
    setIsLoading(true);
    try {
      let fetchedList = [];
      const res = await api.getDocuments({ type: 'ho01' }).catch(() => null);
      if (res?.data && Array.isArray(res.data) && res.data.length > 0) {
        fetchedList = res.data;
      } else {
        const allRes = await api.getDocuments().catch(() => null);
        if (allRes?.data && Array.isArray(allRes.data)) {
          fetchedList = allRes.data.filter(
            (d) => d.type === 'ho01' || d.category_type === 'bast'
          );
        }
      }

      if (fetchedList.length > 0) {
        const mapped = fetchedList.map((doc, idx) => {
          const rawDoc = doc;
          const docData = doc.data || {};
          const penyerah = docData.penyerah || {};
          const penerima = docData.penerima || {};

          let itemsLabel = '';
          if (Array.isArray(doc.items) && doc.items.length > 0) {
            const first = doc.items[0];
            const name = first.nama_barang || first.name || 'Perangkat TI';
            const brand = first.brand_series ? ` ${first.brand_series}` : '';
            itemsLabel = `${name}${brand}${
              doc.items.length > 1 ? ` (+${doc.items.length - 1} item lainnya)` : ''
            }`;
          } else if (doc.items && typeof doc.items === 'object') {
            itemsLabel = 'Perangkat TI / Inventaris BAST';
          } else {
            itemsLabel =
              doc.category_label || doc.inventory_code || 'Serah Terima Aset TI';
          }

          const fullyApproved = isFullyApprovedDoc(doc);
          const mergedRefs = Array.isArray(docData.merged_references)
            ? docData.merged_references
            : [];
          const rawStatus = String(doc.status || '').toLowerCase();
          const normalizedStatus = fullyApproved
            ? 'approved'
            : rawStatus === 'draft' || rawStatus === 'draf'
            ? 'draft'
            : rawStatus === 'rejected' || rawStatus === 'ditolak'
            ? 'rejected'
            : 'in_review';

          let statusText = 'Menunggu Persetujuan / TTD';
          if (fullyApproved) {
            statusText = 'Disetujui Semua Verifikator (Diarsipkan)';
          } else if (normalizedStatus === 'rejected') {
            statusText = 'Ditolak / Revisi';
          } else if (normalizedStatus === 'draft') {
            statusText = 'Draf Pengajuan';
          }

          const isUserPenyerah =
            user?.id && Number(doc.penyerah_user_id) === Number(user.id);
          const isUserCreator =
            user?.id && Number(doc.created_by) === Number(user.id);
          const canSign =
            typeof doc.can_verify === 'boolean'
              ? doc.can_verify
              : normalizedStatus === 'in_review' &&
                (isAdminOrSuper || isUserPenyerah || !isUserCreator);

          return {
            ...rawDoc,
            id: doc.id,
            number:
              doc.number || doc.nomor || `BAST/000${doc.id || idx + 1}/X/2026`,
            ref_number:
              mergedRefs.length > 0
                ? mergedRefs.join(', ')
                : docData.nomor_referensi || '-',
            merged_count: mergedRefs.length || 1,
            is_fully_approved: fullyApproved,
            inventory_code:
              doc.items?.[0]?.no_inventaris ||
              docData.no_inventaris ||
              doc.inventory_code ||
              `AST-KAI-${doc.id}`,
            type: 'ho01',
            category_label: itemsLabel,
            nama_barang: itemsLabel,
            date: docData.tanggal_serah_terima
              ? new Date(docData.tanggal_serah_terima).toLocaleDateString(
                  'id-ID',
                  { day: '2-digit', month: 'short', year: 'numeric' }
                )
              : new Date(
                  doc.submitted_at || doc.created_at || Date.now()
                ).toLocaleDateString('id-ID', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                }),
            penyerah_name:
              penyerah.nama ||
              doc.requester_name ||
              doc.requester?.name ||
              'Petugas TI',
            penyerah_unit:
              penyerah.nama_unit ||
              docData.nama_unit ||
              docData.wilayah ||
              doc.requester_unit ||
              'Unit TI',
            penerima_name: penerima.nama || 'Penerima Barang',
            penerima_unit:
              penerima.nama_unit || docData.wilayah || 'Daop 6 Yogyakarta',
            status: normalizedStatus,
            status_label: statusText,
            can_sign: canSign,
            can_verify: doc.can_verify,
            can_revise: doc.can_revise,
          };
        });

        setDocuments(mapped);
      } else {
        setDocuments([]);
      }
    } catch (err) {
      console.error('Gagal memuat dokumen BAST HO-01 dari backend:', err);
      setDocuments([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDocs();
  }, []);

  // Pemisahan tab seragam di seluruh modul:
  // Tab 1 (Daftar Permohonan): dokumen yang BELUM selesai disetujui semua verifikator
  // Tab 2 (Daftar Arsip Berita Acara): dokumen yang SUDAH disetujui semua verifikator
  const permohonanInProgressDocs = documents.filter((d) => !d.is_fully_approved);
  const arsipApprovedDocs = documents.filter((d) => d.is_fully_approved);

  const activeDataset =
    activeTab === 'permohonan' ? permohonanInProgressDocs : arsipApprovedDocs;

  // Filtered documents
  const filteredDocuments = activeDataset.filter((doc) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      doc.number?.toLowerCase().includes(q) ||
      doc.ref_number?.toLowerCase().includes(q) ||
      doc.inventory_code?.toLowerCase().includes(q) ||
      doc.penyerah_name?.toLowerCase().includes(q) ||
      doc.penerima_name?.toLowerCase().includes(q) ||
      doc.nama_barang?.toLowerCase().includes(q) ||
      doc.category_label?.toLowerCase().includes(q);

    const matchStatus =
      activeTab === 'arsip'
        ? true
        : statusFilter === 'all' ||
          doc.status === statusFilter ||
          (statusFilter === 'draft' &&
            (doc.status === 'draft' || doc.status === 'draf')) ||
          (statusFilter === 'in_review' &&
            (doc.status === 'in_review' || doc.status === 'pending'));
    const matchUnit =
      unitFilter === 'all' ||
      doc.penyerah_unit?.toLowerCase().includes(unitFilter.toLowerCase()) ||
      doc.penerima_unit?.toLowerCase().includes(unitFilter.toLowerCase());

    return matchQuery && matchStatus && matchUnit;
  });

  // Overall module metrics
  const totalCount = documents.length;
  const pendingCount = permohonanInProgressDocs.filter(
    (d) => d.status === 'in_review' || d.status === 'pending'
  ).length;
  const approvedCount = arsipApprovedDocs.length;
  const rejectedCount = permohonanInProgressDocs.filter(
    (d) => d.status === 'rejected'
  ).length;
  const draftCount = permohonanInProgressDocs.filter(
    (d) => d.status === 'draft' || d.status === 'draf'
  ).length;

  const toggleSelectPermohonan = (docId) => {
    setSelectedPermohonanIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleCreateMergedBeritaAcara = () => {
    if (selectedPermohonanIds.length > 0) {
      const chosenDocs = arsipApprovedDocs.filter((d) =>
        selectedPermohonanIds.includes(d.id)
      );
      navigate(
        `/bast-barang/create?mode=ba&merge_ids=${selectedPermohonanIds.join(',')}`,
        { state: { mergedDocs: chosenDocs } }
      );
    } else {
      navigate('/bast-barang/create?mode=ba');
    }
  };

  const handleOpenDetail = (doc) => {
    navigate(`/bast-barang/${doc.id}`);
  };

  const handleDownloadBackendTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      await api.downloadDocumentTemplateDocx(
        'ho01',
        'Template-HO01-Berita-Acara-Serah-Terima-Barang.docx'
      );
      showToast('Template Berita Acara Serah Terima Barang (HO-01) (.docx) berhasil diunduh.');
    } catch (err) {
      alert(err?.message || 'Gagal mengunduh template HO-01 dari backend.');
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  // ---- Kelas bersama (tampilan) ----
  const btnOutline =
    'inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-[#0b2046] hover:bg-slate-50 transition-colors shadow-xs cursor-pointer disabled:opacity-60';
  const selectBase =
    'appearance-none h-11 pl-4 pr-10 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-[#f05a22] focus:ring-2 focus:ring-[#f05a22]/15 cursor-pointer';

  const statCards = [
    { key: 'all', label: 'Total Dokumen', count: totalCount, hint: 'Berkas Dokumen', icon: <FileText className="w-6 h-6" />, circle: 'bg-[#0b2046] text-white', num: 'text-[#0b2046]', chev: 'bg-slate-100 text-[#0b2046]', active: 'border-[#0b2046]/40 ring-2 ring-[#0b2046]/10' },
    { key: 'in_review', label: 'Menunggu Persetujuan', count: pendingCount, hint: 'Perlu Disposisi', icon: <Hourglass className="w-6 h-6" />, circle: 'bg-[#f05a22] text-white', num: 'text-[#f05a22]', chev: 'bg-orange-50 text-[#f05a22]', active: 'border-[#f05a22]/50 ring-2 ring-[#f05a22]/15' },
    { key: 'approved', label: 'Disetujui / Selesai', count: approvedCount, hint: 'Disetujui Penuh', icon: <Check className="w-7 h-7" strokeWidth={3} />, circle: 'bg-emerald-600 text-white', num: 'text-emerald-700', chev: 'bg-emerald-50 text-emerald-600', active: 'border-emerald-500/50 ring-2 ring-emerald-500/15' },
    { key: 'rejected', label: 'Ditolak / Revisi', count: rejectedCount, hint: 'Dokumen Ditolak', icon: <X className="w-7 h-7" strokeWidth={3} />, circle: 'bg-rose-600 text-white', num: 'text-rose-600', chev: 'bg-rose-50 text-rose-500', active: 'border-rose-500/50 ring-2 ring-rose-500/15' },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto space-y-5 pb-12">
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

      {/* Header dengan foto kereta */}
      <div className="relative rounded-2xl overflow-hidden bg-white border border-slate-100 min-h-[180px] flex items-center">
        <TrainBanner />
        <div className="relative px-6 py-7 sm:py-8 max-w-[540px]">
          <div className="flex items-stretch gap-3">
            <span className="w-1.5 rounded-full bg-[#f05a22] shrink-0" />
            <h1 className="text-2xl sm:text-[26px] leading-snug font-extrabold text-[#0b2046] tracking-tight">
              Berita Acara Serah Terima Barang
            </h1>
          </div>
          <p className="text-[13px] leading-relaxed text-slate-500 mt-2.5 pl-[18px] max-w-[460px]">
            {activeTab === 'permohonan'
              ? 'Daftar Berita Acara Serah Terima Barang (HO-01) yang belum selesai disetujui oleh semua verifikator.'
              : 'Daftar Arsip Berita Acara Serah Terima Barang (HO-01) yang telah disetujui penuh oleh semua verifikator. Centang beberapa dokumen untuk digabung ke satu Berita Acara.'}
          </p>
        </div>
      </div>

      {/* Baris tombol aksi (rata kanan) */}
      <div className="flex flex-wrap items-center justify-end gap-2.5 -mt-2">
        <button
          type="button"
          onClick={handleDownloadBackendTemplate}
          disabled={isDownloadingTemplate}
          title="Unduh Template Resmi Word (.docx) Berita Acara Serah Terima Barang (HO-01)"
          className={btnOutline}
        >
          <Download className={`w-4 h-4 text-slate-600 ${isDownloadingTemplate ? 'animate-bounce' : ''}`} />
          <span>{isDownloadingTemplate ? 'Mengunduh...' : 'Unduh Template'}</span>
        </button>
        <button
          type="button"
          onClick={fetchDocs}
          disabled={isLoading}
          className={btnOutline}
        >
          <RefreshCw className={`w-4 h-4 text-slate-600 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Segarkan</span>
        </button>
        <button
          type="button"
          id="btn-buat-bast-baru"
          onClick={() =>
            navigate(
              activeTab === 'arsip'
                ? '/bast-barang/create?mode=ba'
                : '/bast-barang/create'
            )
          }
          className="inline-flex items-center justify-center gap-2 h-9 px-4 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-lg text-xs font-bold transition-colors shadow-sm shadow-[#f05a22]/30 cursor-pointer"
        >
          <FilePlus className="w-4 h-4" />
          <span>
            {activeTab === 'permohonan'
              ? 'Buat Permohonan Baru'
              : 'Buat Berita Acara BAST'}
          </span>
        </button>
      </div>

      {/* Unified Two-Tab Navigation Header */}
      <ModuleTabHeader
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setStatusFilter('all');
        }}
        permohonanCount={permohonanInProgressDocs.length}
        arsipCount={arsipApprovedDocs.length}
        approvedPermohonanCount={arsipApprovedDocs.length}
        selectedApprovedCount={selectedPermohonanIds.length}
        onCreateMergedBa={handleCreateMergedBeritaAcara}
        onClearSelection={() => setSelectedPermohonanIds([])}
        moduleName="BAST Barang (HO-01)"
        permohonanLabel="Daftar BAST Barang"
        arsipLabel="Daftar Arsip BAST Barang"
      />

      {/* 4 Summary Cards */}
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
              onClick={() => {
                if (c.key === 'approved') {
                  setActiveTab('arsip');
                  setStatusFilter('all');
                } else if (c.key === 'all') {
                  setStatusFilter('all');
                } else {
                  setActiveTab('permohonan');
                  setStatusFilter(c.key);
                }
              }}
              className={`bg-white px-4 py-4 rounded-2xl border transition-all cursor-pointer shadow-[0_2px_10px_rgba(11,32,70,0.06)] hover:shadow-[0_6px_18px_rgba(11,32,70,0.10)] flex items-center gap-3 ${
                isCardActive ? c.active : 'border-slate-100 hover:border-slate-200'
              }`}
            >
              <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${c.circle}`}>
                {c.icon}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-slate-800 leading-tight">{c.label}</p>
                <h3 className={`text-[28px] leading-8 font-extrabold ${c.num}`}>{c.count}</h3>
                <p className="text-[11px] text-slate-500">{c.hint}</p>
              </div>
              <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${c.chev}`}>
                <ChevronRight className="w-4 h-4" />
              </span>
            </div>
          );
        })}
      </div>

      {/* Role Notice for Pending Action */}
      {pendingCount > 0 && (
        <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border border-amber-200 rounded-xl px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
              <CheckCircle className="w-5 h-5 text-amber-700" />
            </div>
            <div className="min-w-0">
              <h4 className="text-[13px] font-bold text-amber-950">
                Akses Otorisator Aktif: Terdapat {pendingCount} Berkas Menunggu Disposisi / Tanda Tangan Anda
              </h4>
              <p className="text-[11.5px] text-amber-900/70 mt-0.5">
                Sebagai {user?.roleLabel || user?.role || 'Pejabat Penandatangan'}, Anda dapat meninjau rincian dokumen dan memberikan pengesahan e-Sign dengan PIN resmi.
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-amber-100 border border-amber-200 text-amber-900 shrink-0">
            Disposisi e-Sign
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
      )}

      {/* Notice for Drafts */}
      {draftCount > 0 && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
              <FileEdit className="w-5 h-5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h4 className="text-[13px] font-bold text-[#0b2046]">
                Tersimpan {draftCount} Dokumen Draf BAST
              </h4>
              <p className="text-[11.5px] text-slate-500 mt-0.5">
                Draf belum ditandatangani. Pihak penyerah dapat mengedit atau melanjutkan pengesahan kapan saja.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'draft' ? 'all' : 'draft')}
            className={`inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer shrink-0 ${
              statusFilter === 'draft'
                ? 'bg-[#0b2046] text-white border-[#0b2046]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            {statusFilter === 'draft' ? 'Tampilkan Semua' : 'Filter Draf'}
          </button>
        </div>
      )}
      {/* Filters Bar */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'permohonan'
                ? 'Cari No. Permohonan, Kode Aset, atau Nama Penyerah/Penerima...'
                : 'Cari No. Berita Acara BAST, Referensi Gabungan, atau Perangkat...'
            }
            className="w-full h-11 pl-11 pr-4 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#f05a22] focus:ring-2 focus:ring-[#f05a22]/15"
          />
        </div>
        {activeTab === 'permohonan' && (
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`${selectBase} min-w-[200px]`}
            >
              <option value="all">Semua Status Proses</option>
              <option value="draft">
                Draf Pengajuan {draftCount > 0 ? `(${draftCount})` : ''}
              </option>
              <option value="in_review">Menunggu Persetujuan</option>
              <option value="rejected">Ditolak / Revisi</option>
            </select>
            <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        )}
        <div className="relative">
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className={`${selectBase} min-w-[190px]`}
          >
            <option value="all">Semua Wilayah / Unit</option>
            <option value="Unit Teknologi Informasi">
              Unit Teknologi Informasi
            </option>
            <option value="Daop 6">Daop 6 Yogyakarta</option>
            <option value="Daop 1">DAOP 1 Jakarta</option>
            <option value="Senen">Unit TI Senen &amp; Gambir</option>
          </select>
          <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
        {(searchQuery || statusFilter !== 'all' || unitFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
              setUnitFilter('all');
            }}
            className="text-xs text-[#f05a22] font-semibold hover:underline cursor-pointer"
          >
            Reset Filter
          </button>
        )}
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-[0_2px_10px_rgba(11,32,70,0.05)]">
        <table className="w-full text-left text-xs whitespace-nowrap min-w-[920px]">
          <thead className="bg-[#eef2f7] border-b border-slate-200 text-[11px] uppercase text-slate-600 font-bold tracking-wide">
            <tr>
              {activeTab === 'arsip' && (
                <th
                  className="px-4 py-3.5 w-10 text-center"
                  title="Pilih dokumen arsip yang telah disetujui untuk digabung ke Berita Acara"
                >
                  GABUNG BA
                </th>
              )}
              <th className="px-4 py-3.5 w-12 text-center">NO</th>
              <th className="px-4 py-3.5">
                {activeTab === 'permohonan'
                  ? 'NOMOR PERMOHONAN'
                  : 'NOMOR BERITA ACARA'}
              </th>
              <th className="px-4 py-3.5">TIPE DOKUMEN</th>
              <th className="px-4 py-3.5">OBJEK &amp; PERANGKAT TI</th>
              <th className="px-4 py-3.5">TANGGAL</th>
              <th className="px-4 py-3.5">PENYERAH &amp; PENERIMA</th>
              <th className="px-4 py-3.5 text-center">STATUS</th>
              <th className="px-4 py-3.5 text-center">AKSI</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td
                  colSpan={activeTab === 'arsip' ? 9 : 8}
                  className="px-6 py-12 text-center text-slate-400"
                >
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Memuat daftar berkas BAST barang...</span>
                  </div>
                </td>
              </tr>
            ) : filteredDocuments.length === 0 ? (
              <tr>
                <td
                  colSpan={activeTab === 'arsip' ? 9 : 8}
                  className="px-6 py-12 text-center text-slate-400"
                >
                  <AlertCircle className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                  <span>
                    {activeTab === 'permohonan'
                      ? 'Tidak ada permohonan BAST Barang yang sedang dalam proses verifikasi.'
                      : 'Belum ada dokumen BAST Barang yang selesai disetujui semua verifikator di Daftar Arsip.'}
                  </span>
                </td>
              </tr>
            ) : (
              filteredDocuments.map((doc, idx) => {
                const isDraft =
                  doc.status === 'draft' || doc.status === 'draf';
                const isPending =
                  doc.status === 'in_review' || doc.status === 'pending';
                const isApproved = Boolean(doc.is_fully_approved);
                const isRejected = doc.status === 'rejected';
                const isSelectedForBa = selectedPermohonanIds.includes(doc.id);

                return (
                  <tr
                    key={doc.id || idx}
                    className={`transition-colors ${
                      isSelectedForBa
                        ? 'bg-orange-50/60 hover:bg-orange-50'
                        : 'hover:bg-slate-50/70'
                    }`}
                  >
                    {activeTab === 'arsip' && (
                      <td className="px-4 py-4 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelectPermohonan(doc.id)}
                          className="inline-flex items-center justify-center text-slate-400 hover:text-[#f05a22] transition cursor-pointer"
                          title="Centang untuk menggabungkan dokumen ini ke dalam satu Berita Acara"
                        >
                          {isSelectedForBa ? (
                            <CheckSquare className="w-4 h-4 text-[#f05a22]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                    )}

                    <td className="px-4 py-4 text-center text-slate-500 font-medium">
                      {idx + 1}
                    </td>

                    <td className="px-4 py-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-[#0b2046] text-[13px]">
                          {doc.number}
                        </span>
                        {doc.merged_count > 1 && (
                          <span className="px-1.5 py-0.5 bg-orange-50 text-[#f05a22] border border-orange-200 rounded text-[9px] font-extrabold">
                            Gabungan {doc.merged_count} Permohonan
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {doc.ref_number && doc.ref_number !== '-'
                          ? `Ref: ${doc.ref_number}`
                          : 'Klasifikasi: Aset Operasional'}
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`px-2.5 py-1 text-[10px] font-bold rounded-md border ${
                          activeTab === 'permohonan'
                            ? 'bg-slate-100 text-[#0b2046] border-slate-300'
                            : 'bg-blue-50 text-[#0b2046] border-blue-200'
                        }`}
                      >
                        {activeTab === 'permohonan'
                          ? 'HO-01: Permohonan'
                          : 'HO-01: Arsip Berita Acara'}
                      </span>
                    </td>

                    <td className="px-4 py-4">
                      <div
                        className="font-medium text-slate-700 max-w-[200px] truncate"
                        title={doc.nama_barang || doc.category_label}
                      >
                        {doc.nama_barang || doc.category_label}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Tag: {doc.inventory_code || `AST-KAI-${doc.id}`}
                      </div>
                    </td>

                    {/* TANGGAL */}
                    <td className="px-4 py-4 text-slate-600 font-medium">
                      {doc.date}
                    </td>

                    {/* PEMOHON & UNIT */}
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#0b2046] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                          {(doc.penyerah_name || 'DI').substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {doc.penyerah_name} ➔ {doc.penerima_name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {doc.penyerah_unit || 'Unit TI'}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* STATUS */}
                    <td className="px-4 py-4 text-center">
                      <span className={`px-3 py-1 text-[10px] font-bold rounded-full border inline-flex items-center gap-1.5 max-w-[190px] bg-white
                        ${isDraft ? 'text-blue-700 border-blue-200' :
                          isPending ? 'text-orange-700 border-orange-200 bg-orange-50/60' :
                          isApproved ? 'text-emerald-700 border-emerald-200 bg-emerald-50/60' :
                          isRejected ? 'text-rose-700 border-rose-200 bg-rose-50/60' :
                          'text-slate-700 border-slate-200'}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          isDraft ? 'bg-blue-500' :
                          isPending ? 'bg-orange-500 animate-pulse' :
                          isApproved ? 'bg-emerald-500' :
                          isRejected ? 'bg-rose-500' : 'bg-slate-400'
                        }`}></span>
                        <span className="truncate" title={doc.status_label}>
                          {isDraft
                            ? 'Draf Pengajuan'
                            : activeTab === 'arsip' && isApproved
                            ? 'Diarsipkan & Sah'
                            : doc.status_label || (isApproved ? 'Disetujui Penuh (Sah)' : 'Tahap 1: Verifikasi Atasan')}
                        </span>
                      </span>
                    </td>

                    {/* AKSI */}
                    <td className="px-4 py-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {activeTab === 'arsip' && isApproved && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/bast-barang/create?mode=ba&merge_ids=${doc.id}`,
                                { state: { mergedDocs: [doc] } }
                              )
                            }
                            className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-all cursor-pointer"
                            title="Gabung ke Berita Acara"
                            aria-label="Gabung ke Berita Acara"
                          >
                            <Layers className="w-4 h-4" />
                          </button>
                        )}

                        {isDraft ? (
                          <>
                            <button
                              type="button"
                              id={`btn-edit-${doc.id || idx}`}
                              onClick={() => navigate(`/bast-barang/${doc.id}/edit`)}
                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors shadow-xs cursor-pointer bg-[#f05a22] hover:bg-[#d94a18] text-white"
                              title="Edit Draf"
                              aria-label="Edit Draf"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(doc)}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 cursor-pointer"
                              title="Lihat Detail"
                              aria-label="Lihat Detail"
                            >
                              <Eye className="w-4 h-4 text-slate-600" />
                            </button>
                          </>
                        ) : isRejected &&
                          (doc.can_revise ||
                            doc.created_by === user?.id ||
                            isAdminOrSuper) ? (
                          <>
                            <button
                              type="button"
                              onClick={() => navigate(`/bast-barang/${doc.id}/revisi`)}
                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors shadow-xs cursor-pointer bg-rose-600 hover:bg-rose-700 text-white"
                              title="Revisi Dokumen"
                              aria-label="Revisi Dokumen"
                            >
                              <FileEdit className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(doc)}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 cursor-pointer"
                              title="Lihat Detail"
                              aria-label="Lihat Detail"
                            >
                              <Eye className="w-4 h-4 text-slate-600" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(doc)}
                            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                              doc.can_sign && isPending
                                ? 'bg-[#f05a22] hover:bg-[#d94a18] text-white shadow-xs shadow-[#f05a22]/25'
                                : 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-300'
                            }`}
                            title={doc.can_sign && isPending ? 'Review & TTD' : 'Lihat Detail'}
                            aria-label={doc.can_sign && isPending ? 'Review & TTD' : 'Lihat Detail'}
                          >
                            {doc.can_sign && isPending ? (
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
    </div>
  );
}
