import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  KeyRound,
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
  PenTool,
  ShieldCheck,
  Edit3,
  ChevronDown,
} from 'lucide-react';
import { api } from '../services/api';
import { formatIsoToIndoDate } from '../utils/referenceDate';
import ModuleTabHeader from '../components/ModuleTabHeader';
import {
  ModuleListBanner,
  ModuleActionBar,
  ModuleStatCards,
  ModuleStatusNotices,
  downloadBackendPdfTemplate,
} from '../components/ModuleListHeader';

// Cek apakah dokumen sudah selesai disetujui oleh backend
const isFullyApprovedDoc = (doc) => {
  const st = String(doc?.status || '').toLowerCase();
  const docData = doc?.data || {};
  return (
    st === 'approved' ||
    st === 'signed' ||
    st === 'selesai' ||
    st === 'disetujui' ||
    Boolean(docData.penerima_signed_at)
  );
};

export default function BastAplikasiListPage({ user, defaultTab = 'permohonan' }) {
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
  const [businessAreaFilter, setBusinessAreaFilter] = useState('');
  const [actionNotice, setActionNotice] = useState(null);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);

  const handleDownloadTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      await api.downloadDocumentTemplateDocx(
        'ho02',
        'Template-HO02-Berita-Acara-Serah-Terima-User-Aplikasi.doc'
      );
      showToast('Template Berita Acara Serah Terima User Aplikasi (.doc) berhasil diunduh.');
    } catch (err) {
      alert(err?.message || 'Gagal mengunduh template dari backend.');
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  // Multi-select approved permohonan to merge into a single Berita Acara
  const [selectedPermohonanIds, setSelectedPermohonanIds] = useState([]);

  const showToast = (msg) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const loadDocuments = async () => {
    setIsLoading(true);
    try {
      const res = await api.getDocumentsByType('ho02').catch(() => ({ data: [] }));
      if (res && Array.isArray(res.data) && res.data.length > 0) {
        const mapped = res.data.map((d) => {
          const docData = d.data || {};
          const mergedRefs = Array.isArray(docData.merged_references)
            ? docData.merged_references
            : [];
          const st = String(d.status || '').toLowerCase();
          const fullyApproved = isFullyApprovedDoc(d);
          const normalizedStatus = fullyApproved
            ? 'approved'
            : st === 'draft' || st === 'draf'
            ? 'draft'
            : st === 'rejected' || st === 'ditolak'
            ? 'rejected'
            : 'in_review';

          return {
            ...d,
            type: 'ho02',
            number:
              d.number || `FR.SM/TI/011.002/10-2026/00${d.id}`,
            ref_number:
              mergedRefs.length > 0
                ? mergedRefs.join(', ')
                : docData.ref_number || docData.no_ref || `REF/${d.id}`,
            merged_count: mergedRefs.length || 1,
            is_fully_approved: fullyApproved,
            business_area: docData.business_area || 'BA-0100',
            penyerah: docData.penyerah || {},
            penerima: docData.penerima || {},
            accounts:
              (Array.isArray(d.items) && d.items.length > 0
                ? d.items
                : docData.accounts) || [
                {
                  aplikasi: 'User Aplikasi KAI',
                  username: docData.username || 'user',
                },
              ],
            masa_aktif: docData.masa_aktif || {},
            date: new Date(
              d.submitted_at || d.created_at || Date.now()
            ).toLocaleDateString('id-ID', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            }),
            status: normalizedStatus,
            wet_signature_stage: fullyApproved
              ? 'approved'
              : normalizedStatus === 'draft'
              ? 'draft'
              : normalizedStatus === 'rejected'
              ? 'rejected'
              : String(docData.wet_signature_stage || '').toLowerCase() === 'under_verification' || Boolean(docData.scan_path)
              ? 'under_verification'
              : 'awaiting_wet_signature',
            generated_at: docData.generated_at || d.submitted_at || d.created_at,
          };
        });
        setDocuments(mapped);
      } else {
        setDocuments([]);
      }
    } catch (e) {
      console.error('Gagal memuat dokumen BAST Aplikasi dari backend:', e);
      setDocuments([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  // Pemisahan tab seragam di seluruh modul:
  // Tab 1 (Daftar Permohonan): dokumen yang BELUM selesai disetujui semua verifikator
  // Tab 2 (Daftar Arsip Berita Acara): dokumen yang SUDAH disetujui semua verifikator
  const permohonanInProgressDocs = documents.filter((d) => !d.is_fully_approved);
  const arsipApprovedDocs = documents.filter((d) => d.is_fully_approved);

  const activeDataset =
    activeTab === 'permohonan' ? permohonanInProgressDocs : arsipApprovedDocs;

  // Filter documents
  const filteredDocs = activeDataset.filter((doc) => {
    const q = searchQuery.toLowerCase().trim();
    const matchSearch =
      !q ||
      doc.number?.toLowerCase().includes(q) ||
      doc.ref_number?.toLowerCase().includes(q) ||
      doc.business_area?.toLowerCase().includes(q) ||
      doc.penyerah?.nama?.toLowerCase().includes(q) ||
      doc.penerima?.nama?.toLowerCase().includes(q) ||
      doc.penerima?.nipp?.toLowerCase().includes(q) ||
      doc.accounts?.some(
        (a) =>
          (a.aplikasi || a.nama_aplikasi || '').toLowerCase().includes(q) ||
          a.username?.toLowerCase().includes(q)
      );

    const status = (doc.status || '').toLowerCase();
    const matchStatus =
      activeTab === 'arsip'
        ? true
        : statusFilter === 'all' ||
          (statusFilter === 'in_review' &&
            (status === 'pending' ||
              status === 'in_review' ||
              status.includes('menunggu'))) ||
          (statusFilter === 'draft' && (status === 'draft' || status === 'draf')) ||
          (statusFilter === 'rejected' &&
            (status === 'rejected' || status === 'ditolak'));

    const matchBa =
      !businessAreaFilter.trim() ||
      (doc.business_area || '').toLowerCase().includes(businessAreaFilter.trim().toLowerCase()) ||
      (doc.penerima_unit || '').toLowerCase().includes(businessAreaFilter.trim().toLowerCase());

    return matchSearch && matchStatus && matchBa;
  });

  // Overall module metrics
  const totalCount = documents.length;
  const approvedCount = arsipApprovedDocs.length;
  const pendingCount = permohonanInProgressDocs.filter((d) =>
    ['pending', 'in_review'].includes((d.status || '').toLowerCase())
  ).length;
  const draftCount = permohonanInProgressDocs.filter((d) =>
    ['draft', 'draf'].includes((d.status || '').toLowerCase())
  ).length;
  const rejectedCount = permohonanInProgressDocs.filter((d) =>
    ['rejected', 'ditolak'].includes((d.status || '').toLowerCase())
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
        `/bast-aplikasi/create?mode=ba&merge_ids=${selectedPermohonanIds.join(',')}`,
        { state: { mergedDocs: chosenDocs } }
      );
    } else {
      navigate('/bast-aplikasi/create?mode=ba');
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 pb-20 select-none">
      {/* Top Banner / Toast */}
      {actionNotice && (
        <div className="fixed top-5 right-5 z-50 p-4 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl shadow-lg flex items-center gap-3 animate-in fade-in">
          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold">{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header dengan foto kereta */}
      <ModuleListBanner
        title="Berita Acara Serah Terima User Aplikasi"
        description={
          activeTab === 'permohonan'
            ? 'Daftar Berita Acara Serah Terima User Aplikasi yang belum selesai disetujui oleh semua verifikator.'
            : 'Daftar Arsip Berita Acara Serah Terima User Aplikasi yang telah disetujui penuh oleh semua verifikator.'
        }
      />

      {/* Baris tombol aksi (rata kanan) */}
      <ModuleActionBar
        onDownloadTemplate={handleDownloadTemplate}
        isDownloadingTemplate={isDownloadingTemplate}
        downloadTitle="Unduh Template Resmi Word (.doc) Berita Acara Serah Terima User Aplikasi"
        onRefresh={loadDocuments}
        isLoading={isLoading}
        onCreate={() =>
          navigate(
            activeTab === 'arsip'
              ? '/bast-aplikasi/create?mode=ba'
              : '/bast-aplikasi/create'
          )
        }
        createLabel={
          activeTab === 'permohonan'
            ? 'Buat Permohonan Baru'
            : 'Buat Berita Acara User Aplikasi'
        }
      />

      {/* Unified Two-Tab Navigation Header */}
      <ModuleTabHeader
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setStatusFilter('all');
        }}
        permohonanCount={permohonanInProgressDocs.length}
        arsipCount={arsipApprovedDocs.length}
        moduleName="BAST User Aplikasi"
        permohonanLabel="Daftar BAST User Aplikasi"
        arsipLabel="Daftar Arsip BAST User Aplikasi"
      />

      {/* 4 Summary Cards */}
      <ModuleStatCards
        totalCount={totalCount}
        pendingCount={pendingCount}
        approvedCount={approvedCount}
        rejectedCount={rejectedCount}
        activeTab={activeTab}
        statusFilter={statusFilter}
        onSelectCard={(key) => {
          if (key === 'approved') {
            setActiveTab('arsip');
            setStatusFilter('all');
          } else if (key === 'all') {
            setStatusFilter('all');
          } else {
            setActiveTab('permohonan');
            setStatusFilter(key);
          }
        }}
      />

      {/* Notice for Rejected & Draft Documents (Tab 1) */}
      <ModuleStatusNotices
        activeTab={activeTab}
        rejectedCount={rejectedCount}
        draftCount={draftCount}
        statusFilter={statusFilter}
        onToggleFilter={setStatusFilter}
        moduleLabel="BAST User Aplikasi"
      />

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'permohonan'
                ? 'Cari No. Permohonan, No. Ref, Nama Pegawai, NIPP, atau Aplikasi...'
                : 'Cari No. Berita Acara, Referensi, atau Akun Aplikasi...'
            }
            className="w-full h-11 pl-11 pr-4 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#f05a22] focus:ring-2 focus:ring-[#f05a22]/15"
          />
        </div>

        {activeTab === 'permohonan' && (
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="appearance-none h-11 pl-4 pr-10 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-[#f05a22] focus:ring-2 focus:ring-[#f05a22]/15 cursor-pointer min-w-[200px]"
            >
              <option value="all">Semua Status Proses</option>
              <option value="draft">
                Draf Pengajuan {draftCount > 0 ? `(${draftCount})` : ''}
              </option>
              <option value="in_review">Menunggu Persetujuan / TTD</option>
              <option value="rejected">
                Ditolak / Revisi {rejectedCount > 0 ? `(${rejectedCount})` : ''}
              </option>
            </select>
            <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        )}

        <div className="relative">
          <input
            type="text"
            value={businessAreaFilter}
            onChange={(e) => setBusinessAreaFilter(e.target.value)}
            placeholder="Filter Wilayah / Unit..."
            className="h-11 px-4 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 placeholder:text-slate-400 outline-none focus:border-[#f05a22] focus:ring-2 focus:ring-[#f05a22]/15 min-w-[190px]"
          />
        </div>

        {(searchQuery ||
          statusFilter !== 'all' ||
          businessAreaFilter.trim()) && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
              setBusinessAreaFilter('');
            }}
            className="text-xs text-[#f05a22] font-semibold hover:underline cursor-pointer"
          >
            Reset Filter
          </button>
        )}
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-[0_2px_10px_rgba(11,32,70,0.05)] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs whitespace-nowrap min-w-[940px]">
          <thead className="bg-[#eef2f7] border-b border-slate-200 text-[11px] uppercase text-slate-600 font-bold tracking-wide">
            <tr>
              <th className="py-3.5 px-4 w-12 text-center">NO</th>
              <th className="py-3.5 px-4">
                {activeTab === 'permohonan'
                  ? 'NOMOR PERMOHONAN & REF'
                  : 'NOMOR BERITA ACARA & REF'}
              </th>
              <th className="py-3.5 px-4">TIPE DOKUMEN</th>
              <th className="py-3.5 px-4">APLIKASI &amp; USERNAME</th>
              <th className="py-3.5 px-4">MASA AKTIF</th>
              <th className="py-3.5 px-4">PENYERAH &amp; PENERIMA</th>
              <th className="py-3.5 px-4">STATUS</th>
              <th className="py-3.5 px-4 text-center">AKSI</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td
                  colSpan={8}
                  className="py-12 text-center text-slate-400"
                >
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Memuat data BAST User Aplikasi...</span>
                  </div>
                </td>
              </tr>
            ) : filteredDocs.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="py-12 text-center text-slate-400"
                >
                  <AlertCircle className="w-6 h-6 mx-auto text-slate-300 mb-1" />
                  <span>
                    {activeTab === 'permohonan'
                      ? 'Tidak ada permohonan BAST User Aplikasi yang sedang dalam proses verifikasi.'
                      : 'Belum ada dokumen BAST User Aplikasi yang selesai disetujui semua verifikator di Daftar Arsip.'}
                  </span>
                </td>
              </tr>
            ) : (
              filteredDocs.map((doc, idx) => {
                const status = (doc.status || '').toLowerCase();
                const isApproved = Boolean(doc.is_fully_approved);
                const isPending =
                  status === 'pending' || status === 'in_review';
                const isDraft = status === 'draft' || status === 'draf';
                const isRejected =
                  status === 'rejected' || status === 'ditolak';

                return (
                  <tr
                    key={doc.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="py-3.5 px-4 text-center font-medium text-slate-400">
                      {idx + 1}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[#0b2046] leading-tight">
                          {doc.number}
                        </span>
                        {doc.merged_count > 1 && (
                          <span className="px-1.5 py-0.5 bg-orange-50 text-[#f05a22] border border-orange-200 rounded text-[9px] font-extrabold">
                            Gabungan {doc.merged_count} Permohonan
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                        Ref:{' '}
                        <span className="text-blue-700 font-semibold">
                          {doc.ref_number || '-'}
                        </span>{' '}
                        • {doc.business_area || 'BA-0100'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                          activeTab === 'permohonan'
                            ? 'bg-slate-100 text-slate-700 border-slate-200'
                            : 'bg-blue-50 text-[#0b2046] border-blue-200'
                        }`}
                      >
                        {activeTab === 'permohonan'
                          ? 'Permohonan'
                          : 'Arsip Berita Acara'}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        {(doc.accounts || []).slice(0, 2).map((acc, aIdx) => (
                          <div
                            key={aIdx}
                            className="flex items-center gap-1.5 text-[11px]"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#f05a22]"></span>
                            <span className="font-semibold text-slate-800 truncate max-w-[140px]">
                              {acc.aplikasi || acc.nama_aplikasi}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1 rounded">
                              @{acc.username}
                            </span>
                          </div>
                        ))}
                        {(doc.accounts || []).length > 2 && (
                          <span className="text-[10px] font-bold text-blue-600 block">
                            +{(doc.accounts || []).length - 2} aplikasi lainnya
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="text-[11px] font-medium text-slate-700">
                        {doc.masa_aktif?.mulai ? (
                          <>
                            <span>{formatIsoToIndoDate(doc.masa_aktif.mulai)}</span>
                            <span className="text-slate-400 block text-[10px]">
                              s/d{' '}
                              {formatIsoToIndoDate(doc.masa_aktif.selesai || doc.masa_aktif.sampai)}
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-500">{doc.date}</span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 leading-tight">
                        {doc.penyerah?.nama || 'Petugas TI'} ➔{' '}
                        {doc.penerima?.nama || 'Penerima'}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        NIPP Penerima: {doc.penerima?.nipp || '-'} •{' '}
                        {doc.penerima?.tempat_kedudukan || 'Kantor Pusat'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      {(() => {
                        const stage = doc.wet_signature_stage;
                        const isUnderVerif = stage === 'under_verification';
                        const isAwaitingWet = stage === 'awaiting_wet_signature';
                        const daysElapsed = doc.generated_at
                          ? Math.max(0, Math.floor((Date.now() - new Date(doc.generated_at).getTime()) / (1000 * 60 * 60 * 24)))
                          : 0;

                        return (
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                                isApproved
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : isUnderVerif
                                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                                  : isAwaitingWet
                                  ? 'bg-orange-50 text-orange-700 border-orange-200'
                                  : isDraft
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isApproved
                                    ? 'bg-emerald-500'
                                    : isUnderVerif
                                    ? 'bg-sky-500 animate-pulse'
                                    : isAwaitingWet
                                    ? 'bg-orange-500 animate-pulse'
                                    : isDraft
                                    ? 'bg-amber-500'
                                    : 'bg-rose-500'
                                }`}
                              ></span>
                              <span>
                                {isApproved
                                  ? 'Disetujui / Sah'
                                  : isUnderVerif
                                  ? 'Under Verification'
                                  : isAwaitingWet
                                  ? 'Awaiting Wet Signature'
                                  : isDraft
                                  ? 'Draft'
                                  : 'Ditolak / Upload Ulang'}
                              </span>
                            </span>
                            {isAwaitingWet && daysElapsed >= 3 && (
                              <span
                                className={`px-2 py-0.5 rounded text-[9px] font-extrabold border ${
                                  daysElapsed >= 7
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                Pengingat H+{daysElapsed}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const url = api.getDocumentPdfUrl(doc.id);
                            window.open(url, '_blank');
                          }}
                          className="w-8 h-8 inline-flex items-center justify-center bg-white hover:bg-slate-50 border border-slate-200 text-[#0b2046] rounded-lg transition-colors cursor-pointer shadow-2xs"
                          title="Pratinjau / Unduh PDF Resmi"
                          aria-label="Pratinjau / Unduh PDF Resmi"
                        >
                          <FileText className="w-4 h-4" />
                        </button>

                        {isDraft ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/bast-aplikasi/${doc.id}/edit`)
                              }
                              className="w-8 h-8 inline-flex items-center justify-center bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-lg transition-colors cursor-pointer shadow-xs"
                              title="Edit Draf"
                              aria-label="Edit Draf"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/bast-aplikasi/${doc.id}`)}
                              className="w-8 h-8 inline-flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                              title="Lihat Detail"
                              aria-label="Lihat Detail"
                            >
                              <Eye className="w-4 h-4 text-slate-600" />
                            </button>
                          </>
                        ) : isRejected ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/bast-aplikasi/${doc.id}/revisi`)
                              }
                              className="w-8 h-8 inline-flex items-center justify-center bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-2xs transition-colors cursor-pointer"
                              title="Revisi Dokumen"
                              aria-label="Revisi Dokumen"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/bast-aplikasi/${doc.id}`)}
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
                            onClick={() => navigate(`/bast-aplikasi/${doc.id}`)}
                            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg transition-all shadow-xs cursor-pointer ${
                              isPending
                                ? 'bg-[#f05a22] hover:bg-[#d94a18] text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                            }`}
                            title={isPending ? 'Review & TTD' : 'Lihat Detail'}
                            aria-label={isPending ? 'Review & TTD' : 'Lihat Detail'}
                          >
                            {isPending ? (
                              <PenTool className="w-4 h-4" />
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
