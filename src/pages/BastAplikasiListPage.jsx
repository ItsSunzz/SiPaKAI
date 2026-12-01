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
  Layers,
} from 'lucide-react';
import { api } from '../services/api';
import DocumentImportActions from '../components/DocumentImportActions';
import ModuleTabHeader from '../components/ModuleTabHeader';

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
  const [businessAreaFilter, setBusinessAreaFilter] = useState('all');
  const [actionNotice, setActionNotice] = useState(null);

  // Multi-select approved permohonan to merge into a single Berita Acara
  const [selectedPermohonanIds, setSelectedPermohonanIds] = useState([]);

  const showToast = (msg) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const loadDocuments = async () => {
    setIsLoading(true);
    try {
      const res = await api.getDocuments({ type: 'ho02' }).catch(() => null);
      if (res && res.data && res.data.length > 0) {
        const mapped = res.data.map((d) => {
          const docData = d.data || {};
          const mergedRefs = Array.isArray(docData.merged_references)
            ? docData.merged_references
            : [];
          const st = String(d.status || '').toLowerCase();
          const isApprovedOrSigned =
            st === 'approved' ||
            st === 'signed' ||
            st === 'selesai' ||
            Boolean(docData.penerima_signed_at);
          const isBeritaAcaraArchived = Boolean(
            isApprovedOrSigned || docData.is_berita_acara || mergedRefs.length > 0
          );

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
            is_berita_acara_archive: isBeritaAcaraArchived,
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
            status: isApprovedOrSigned ? 'approved' : d.status || 'pending',
          };
        });
        setDocuments(mapped);
      } else {
        setDocuments([]);
      }
    } catch (e) {
      console.error('Gagal memuat dokumen BAST Aplikasi HO-02 dari backend:', e);
      setDocuments([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  // Tab datasets:
  // Tab 1 (Daftar Permohonan): di Berita Acara BAST User Aplikasi, Tab Daftar Permohonan HANYA menampilkan permohonan yang sudah berstatus APPROVED
  // Tab 2 (Daftar Arsip Berita Acara): menampilkan seluruh berkas & arsip berita acara user aplikasi
  const permohonanDocs = documents.filter((d) =>
    ['approved', 'signed', 'selesai'].includes((d.status || '').toLowerCase())
  );
  const arsipBaDocs = documents;

  const activeDataset = activeTab === 'permohonan' ? permohonanDocs : arsipBaDocs;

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
      statusFilter === 'all' ||
      (statusFilter === 'approved' &&
        (status === 'approved' || status === 'signed' || status === 'selesai')) ||
      (statusFilter === 'in_review' &&
        (status === 'pending' ||
          status === 'in_review' ||
          status.includes('menunggu'))) ||
      (statusFilter === 'draft' && (status === 'draft' || status === 'draf')) ||
      (statusFilter === 'rejected' &&
        (status === 'rejected' || status === 'ditolak'));

    const matchBa =
      businessAreaFilter === 'all' || doc.business_area === businessAreaFilter;

    return matchSearch && matchStatus && matchBa;
  });

  // Dynamic metrics for current tab
  const totalCount = activeDataset.length;
  const approvedCount = activeDataset.filter((d) =>
    ['approved', 'signed', 'selesai'].includes((d.status || '').toLowerCase())
  ).length;
  const pendingCount = activeDataset.filter((d) =>
    ['pending', 'in_review'].includes((d.status || '').toLowerCase())
  ).length;
  const draftCount = activeDataset.filter((d) =>
    ['draft', 'draf'].includes((d.status || '').toLowerCase())
  ).length;
  const rejectedCount = activeDataset.filter((d) =>
    ['rejected', 'ditolak'].includes((d.status || '').toLowerCase())
  ).length;

  const approvedPermohonanList = permohonanDocs.filter((d) =>
    ['approved', 'signed', 'selesai'].includes((d.status || '').toLowerCase())
  );

  const toggleSelectPermohonan = (docId) => {
    setSelectedPermohonanIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleCreateMergedBeritaAcara = () => {
    if (selectedPermohonanIds.length > 0) {
      const chosenDocs = permohonanDocs.filter((d) =>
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

      {/* Header (Uniform with other modules) */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0b2046] flex items-center gap-3">
            Serah Terima (BAST) User Aplikasi
            <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs font-semibold rounded-md border border-blue-200">
              {activeTab === 'permohonan'
                ? 'HO-02 • PERMOHONAN USER APLIKASI'
                : 'HO-02 • ARSIP BERITA ACARA USER APLIKASI'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {activeTab === 'permohonan'
              ? 'Tab 1: Daftar Permohonan Serah Terima User Aplikasi (FR.SM/TI/011.002/10-2020). Pilih beberapa permohonan yang disetujui untuk digabungkan ke dalam satu Berita Acara.'
              : 'Tab 2: Daftar Arsip Berita Acara Serah Terima User Aplikasi (HO-02) yang telah dibuat, disahkan, dan diarsipkan.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <DocumentImportActions
            type="ho02"
            mode="list"
            onDraftCreated={(doc) => {
              if (doc?.id) {
                navigate(`/bast-aplikasi/${doc.id}/edit`);
              } else {
                loadDocuments();
              }
            }}
          />
          <button
            type="button"
            onClick={loadDocuments}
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
            onClick={() =>
              navigate(
                activeTab === 'arsip'
                  ? '/bast-aplikasi/create?mode=ba'
                  : '/bast-aplikasi/create'
              )
            }
            className="flex items-center gap-2 px-4 py-2 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
          >
            <FilePlus className="w-4 h-4" />
            <span>
              {activeTab === 'permohonan'
                ? 'Buat Permohonan Baru [HO-02]'
                : 'Buat Berita Acara User Aplikasi [HO-02]'}
            </span>
          </button>
        </div>
      </div>

      {/* Unified Two-Tab Navigation Header */}
      <ModuleTabHeader
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setStatusFilter('all');
        }}
        permohonanCount={permohonanDocs.length}
        arsipCount={arsipBaDocs.length}
        approvedPermohonanCount={approvedPermohonanList.length}
        selectedApprovedCount={selectedPermohonanIds.length}
        onCreateMergedBa={handleCreateMergedBeritaAcara}
        onClearSelection={() => setSelectedPermohonanIds([])}
        moduleName="Serah Terima User Aplikasi (HO-02)"
        permohonanLabel="Daftar Permohonan (Disetujui)"
        arsipLabel="Daftar Arsip Berita Acara"
      />

      {/* 4 Summary Cards (Uniform across modules) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div
          onClick={() => setStatusFilter('all')}
          className={`bg-white p-5 rounded-xl border transition-all cursor-pointer shadow-xs ${
            statusFilter === 'all'
              ? 'border-[#0b2046] ring-1 ring-[#0b2046]/30'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {activeTab === 'permohonan'
                ? 'Total Permohonan'
                : 'Total Arsip Berita Acara'}
            </p>
            <FileText className="w-5 h-5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-[#0b2046]">{totalCount}</h3>
            <span className="text-xs text-slate-500 font-medium">
              Berkas HO-02
            </span>
          </div>
        </div>

        <div
          onClick={() => setStatusFilter('in_review')}
          className={`bg-white p-5 rounded-xl border transition-all cursor-pointer shadow-xs ${
            statusFilter === 'in_review'
              ? 'border-orange-500 ring-1 ring-orange-500/30'
              : 'border-orange-200 hover:border-orange-300'
          }`}
        >
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold text-orange-700 uppercase tracking-wider">
              Menunggu Persetujuan / TTD
            </p>
            <div className="w-6 h-6 rounded-full bg-orange-100 flex items-center justify-center">
              <Clock className="w-3.5 h-3.5 text-orange-600" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-orange-600">{pendingCount}</h3>
            <span className="text-xs text-orange-700/80 font-medium">
              Tanda Tangan Penerima
            </span>
          </div>
        </div>

        <div
          onClick={() => setStatusFilter('approved')}
          className={`bg-white p-5 rounded-xl border transition-all cursor-pointer shadow-xs ${
            statusFilter === 'approved'
              ? 'border-emerald-500 ring-1 ring-emerald-500/30'
              : 'border-emerald-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
              {activeTab === 'permohonan'
                ? 'Disetujui (Siap BA)'
                : 'Disahkan & Diarsipkan'}
            </p>
            <CheckCircle className="w-5 h-5 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-emerald-600">
              {approvedCount}
            </h3>
            <span className="text-xs text-emerald-700/80 font-medium">
              Hak Akses Aktif
            </span>
          </div>
        </div>

        <div
          onClick={() => setStatusFilter('rejected')}
          className={`bg-white p-5 rounded-xl border transition-all cursor-pointer shadow-xs ${
            statusFilter === 'rejected'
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
            <span className="text-xs text-rose-700/80 font-medium">
              Perlu Revisi
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap gap-4 items-center">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'permohonan'
                ? 'Cari No. Permohonan, No. Ref, Nama Pegawai, NIPP, atau Aplikasi...'
                : 'Cari No. Berita Acara, Referensi Gabungan, atau Akun Aplikasi...'
            }
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#f05a22]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none focus:border-[#f05a22]"
          >
            <option value="all">Semua Status Verifikasi</option>
            <option value="draft">
              Draf Pengajuan {draftCount > 0 ? `(${draftCount})` : ''}
            </option>
            <option value="in_review">Menunggu TTD Penerima</option>
            <option value="approved">Disahkan Penuh (Sah)</option>
            <option value="rejected">Ditolak / Revisi</option>
          </select>

          <select
            value={businessAreaFilter}
            onChange={(e) => setBusinessAreaFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none focus:border-[#f05a22]"
          >
            <option value="all">Semua Business Area</option>
            <option value="BA-0100">BA-0100 (Kantor Pusat)</option>
            <option value="BA-0200">BA-0200 (Daop 1 Jakarta)</option>
            <option value="BA-0600">BA-0600 (Daop 6 Yogyakarta)</option>
            <option value="BA-0800">BA-0800 (Daop 8 Surabaya)</option>
          </select>
        </div>

        {(searchQuery ||
          statusFilter !== 'all' ||
          businessAreaFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
              setBusinessAreaFilter('all');
            }}
            className="text-xs text-rose-600 hover:text-rose-800 font-bold ml-auto cursor-pointer"
          >
            Reset Filter
          </button>
        )}
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs whitespace-nowrap min-w-[940px]">
          <thead>
            <tr className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[11px] font-bold border-b border-slate-200">
              {activeTab === 'permohonan' && (
                <th
                  className="py-3.5 px-4 w-10 text-center"
                  title="Pilih permohonan disetujui untuk digabung ke Berita Acara"
                >
                  GABUNG BA
                </th>
              )}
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
                  colSpan={activeTab === 'permohonan' ? 9 : 8}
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
                  colSpan={activeTab === 'permohonan' ? 9 : 8}
                  className="py-12 text-center text-slate-400"
                >
                  <AlertCircle className="w-6 h-6 mx-auto text-slate-300 mb-1" />
                  <span>
                    {activeTab === 'permohonan'
                      ? 'Tidak ada data permohonan BAST User Aplikasi yang sesuai filter.'
                      : 'Belum ada arsip berita acara BAST User Aplikasi yang sesuai filter.'}
                  </span>
                </td>
              </tr>
            ) : (
              filteredDocs.map((doc, idx) => {
                const status = (doc.status || '').toLowerCase();
                const isApproved =
                  status === 'approved' ||
                  status === 'signed' ||
                  status === 'selesai';
                const isPending =
                  status === 'pending' || status === 'in_review';
                const isDraft = status === 'draft' || status === 'draf';
                const isRejected =
                  status === 'rejected' || status === 'ditolak';
                const isSelectedForBa = selectedPermohonanIds.includes(doc.id);

                return (
                  <tr
                    key={doc.id}
                    className={`transition-colors ${
                      isSelectedForBa
                        ? 'bg-orange-50/60 hover:bg-orange-50'
                        : 'hover:bg-slate-50/70'
                    }`}
                  >
                    {activeTab === 'permohonan' && (
                      <td className="py-3.5 px-4 text-center">
                        {isApproved ? (
                          <button
                            type="button"
                            onClick={() => toggleSelectPermohonan(doc.id)}
                            className="inline-flex items-center justify-center text-slate-400 hover:text-[#f05a22] transition cursor-pointer"
                            title="Centang untuk menggabungkan permohonan ini ke dalam satu Berita Acara"
                          >
                            {isSelectedForBa ? (
                              <CheckSquare className="w-4 h-4 text-[#f05a22]" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        ) : (
                          <span
                            className="text-[10px] text-slate-300"
                            title="Hanya permohonan yang telah disetujui penuh yang dapat digabung ke Berita Acara"
                          >
                            —
                          </span>
                        )}
                      </td>
                    )}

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
                          ? 'HO-02: Permohonan'
                          : 'HO-02: Arsip Berita Acara'}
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
                            <span>{doc.masa_aktif.mulai}</span>
                            <span className="text-slate-400 block text-[10px]">
                              s/d{' '}
                              {doc.masa_aktif.selesai || doc.masa_aktif.sampai}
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
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          isApproved
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : isPending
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
                              : isPending
                              ? 'bg-orange-500 animate-pulse'
                              : isDraft
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                          }`}
                        ></span>
                        <span>
                          {isApproved
                            ? activeTab === 'arsip'
                              ? 'Diarsipkan & Sah'
                              : 'Disetujui (Siap BA)'
                            : isPending
                            ? 'Menunggu TTD'
                            : isDraft
                            ? 'Draf Pengajuan'
                            : 'Ditolak / Revisi'}
                        </span>
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        {activeTab === 'permohonan' && isApproved && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/bast-aplikasi/create?mode=ba&merge_ids=${doc.id}`,
                                { state: { mergedDocs: [doc] } }
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-all cursor-pointer"
                            title="Buat Berita Acara Gabungan dari permohonan ini"
                          >
                            <Layers className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Buat BA</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            const url = api.getDocumentPdfUrl(doc.id);
                            window.open(url, '_blank');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                          title="Pratinjau / Unduh PDF Resmi"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#0b2046]" />
                          <span>PDF</span>
                        </button>

                        {isDraft ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/bast-aplikasi/${doc.id}/edit`)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Draf</span>
                          </button>
                        ) : isRejected ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/bast-aplikasi/${doc.id}/revisi`)
                            }
                            className="px-3 py-1.5 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Revisi</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigate(`/bast-aplikasi/${doc.id}`)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer ${
                              isPending
                                ? 'bg-[#f05a22] hover:bg-[#d94a18] text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {isPending ? (
                              <>
                                <PenTool className="w-3.5 h-3.5" />
                                <span>Review &amp; TTD</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5 text-slate-500" />
                                <span>Lihat Detail</span>
                              </>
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
