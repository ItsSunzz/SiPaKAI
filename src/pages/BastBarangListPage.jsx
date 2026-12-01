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
  Layers,
} from 'lucide-react';
import { api } from '../services/api';
import DocumentImportActions from '../components/DocumentImportActions';
import ModuleTabHeader from '../components/ModuleTabHeader';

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

          const isApprovedOrSigned =
            doc.status === 'approved' || doc.second_party_signed;
          const mergedRefs = Array.isArray(docData.merged_references)
            ? docData.merged_references
            : [];
          const isBeritaAcaraArchived = Boolean(
            isApprovedOrSigned || docData.is_berita_acara || mergedRefs.length > 0
          );

          let statusText = 'Menunggu Tanda Tangan';
          if (isApprovedOrSigned) {
            statusText = 'Disetujui Penuh (Sah)';
          } else if (doc.status === 'rejected') {
            statusText = 'Ditolak / Batal';
          } else if (doc.status === 'draft') {
            statusText = 'Draf Pengajuan';
          }

          const isUserPenyerah =
            user?.id && Number(doc.penyerah_user_id) === Number(user.id);
          const isUserCreator =
            user?.id && Number(doc.created_by) === Number(user.id);
          const canSign =
            typeof doc.can_verify === 'boolean'
              ? doc.can_verify
              : (doc.status === 'in_review' || !doc.status) &&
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
            is_berita_acara_archive: isBeritaAcaraArchived,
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
            status: isApprovedOrSigned ? 'approved' : doc.status || 'in_review',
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

  // Tab datasets:
  // Tab 1 (Daftar Permohonan): di Berita Acara BAST, Tab Daftar Permohonan HANYA menampilkan permohonan yang sudah berstatus APPROVED
  // Tab 2 (Daftar Arsip Berita Acara): menampilkan seluruh berkas & arsip berita acara serah terima barang
  const permohonanDocs = documents.filter((d) => d.status === 'approved');
  const arsipBaDocs = documents;

  const activeDataset = activeTab === 'permohonan' ? permohonanDocs : arsipBaDocs;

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
      statusFilter === 'all' ||
      doc.status === statusFilter ||
      (statusFilter === 'draft' &&
        (doc.status === 'draft' || doc.status === 'draf'));
    const matchUnit =
      unitFilter === 'all' ||
      doc.penyerah_unit?.toLowerCase().includes(unitFilter.toLowerCase()) ||
      doc.penerima_unit?.toLowerCase().includes(unitFilter.toLowerCase());

    return matchQuery && matchStatus && matchUnit;
  });

  // Dynamic metrics for current tab
  const totalCount = activeDataset.length;
  const pendingCount = activeDataset.filter((d) => d.status === 'in_review').length;
  const approvedCount = activeDataset.filter((d) => d.status === 'approved').length;
  const rejectedCount = activeDataset.filter((d) => d.status === 'rejected').length;
  const draftCount = activeDataset.filter(
    (d) => d.status === 'draft' || d.status === 'draf'
  ).length;

  const approvedPermohonanList = permohonanDocs.filter(
    (d) => d.status === 'approved'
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
            Serah Terima (BAST) Barang
            <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs font-semibold rounded-md border border-blue-200">
              {activeTab === 'permohonan'
                ? 'HO-01 • PERMOHONAN SERAH TERIMA BARANG'
                : 'HO-01 • ARSIP BERITA ACARA SERAH TERIMA BARANG'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {activeTab === 'permohonan'
              ? 'Tab 1: Daftar Permohonan Serah Terima Barang TI (HO-01). Pilih beberapa permohonan yang disetujui untuk digabungkan ke dalam satu Berita Acara.'
              : 'Tab 2: Daftar Arsip Berita Acara Serah Terima Barang (HO-01) yang telah dibuat, disahkan dua pihak, dan diarsipkan.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <DocumentImportActions
            type="ho01"
            mode="list"
            onDraftCreated={(doc) => {
              if (doc?.id) {
                navigate(`/bast-barang/${doc.id}/edit`);
              } else {
                fetchDocs();
              }
            }}
          />
          <button
            type="button"
            onClick={fetchDocs}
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
            id="btn-buat-bast-baru"
            onClick={() =>
              navigate(
                activeTab === 'arsip'
                  ? '/bast-barang/create?mode=ba'
                  : '/bast-barang/create'
              )
            }
            className="flex items-center gap-2 px-4 py-2 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
          >
            <FilePlus className="w-4 h-4" />
            <span>
              {activeTab === 'permohonan'
                ? 'Buat Permohonan Baru [HO-01]'
                : 'Buat Berita Acara BAST [HO-01]'}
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
        moduleName="Serah Terima Barang (HO-01)"
        permohonanLabel="Daftar Permohonan (Disetujui)"
        arsipLabel="Daftar Arsip Berita Acara"
      />

      {/* 4 Summary Cards */}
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
                ? 'TOTAL PERMOHONAN'
                : 'TOTAL ARSIP BERITA ACARA'}
            </p>
            <FileText className="w-5 h-5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-[#0b2046]">{totalCount}</h3>
            <span className="text-xs text-slate-500 font-medium">Berkas Dokumen</span>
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
              MENUNGGU PERSETUJUAN
            </p>
            <div className="w-6 h-6 rounded-full bg-orange-100 flex items-center justify-center">
              <Clock className="w-3.5 h-3.5 text-orange-600" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-orange-600">{pendingCount}</h3>
            <span className="text-xs text-orange-700/80 font-medium">
              Perlu Tanda Tangan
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
                ? 'DISETUJUI (SIAP BA)'
                : 'DISAHKAN & DIARSIPKAN'}
            </p>
            <CheckCircle className="w-5 h-5 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-emerald-600">
              {approvedCount}
            </h3>
            <span className="text-xs text-emerald-700/80 font-medium">
              Disetujui Penuh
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
              DITOLAK / REVISI
            </p>
            <XCircle className="w-5 h-5 text-rose-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <h3 className="text-3xl font-black text-rose-600">{rejectedCount}</h3>
            <span className="text-xs text-rose-700/80 font-medium">
              Dokumen Ditolak
            </span>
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
                ? 'Cari No. Permohonan, Kode Aset, atau Nama Penyerah/Penerima...'
                : 'Cari No. Berita Acara BAST, Referensi Gabungan, atau Perangkat...'
            }
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#f05a22]"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none focus:border-[#f05a22]"
          >
            <option value="all">Semua Status Verifikasi</option>
            <option value="draft">
              Draf Pengajuan {draftCount > 0 ? `(${draftCount})` : ''}
            </option>
            <option value="in_review">Menunggu Persetujuan</option>
            <option value="approved">Disetujui Penuh</option>
            <option value="rejected">Ditolak / Revisi</option>
          </select>

          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none focus:border-[#f05a22]"
          >
            <option value="all">Semua Wilayah / Unit</option>
            <option value="Unit Teknologi Informasi">
              Unit Teknologi Informasi
            </option>
            <option value="Daop 6">Daop 6 Yogyakarta</option>
            <option value="Daop 1">DAOP 1 Jakarta</option>
            <option value="Senen">Unit TI Senen &amp; Gambir</option>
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

      {/* Main Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
        <table className="w-full text-left text-xs whitespace-nowrap min-w-[920px]">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600 font-bold tracking-wider">
            <tr>
              {activeTab === 'permohonan' && (
                <th
                  className="px-4 py-3.5 w-10 text-center"
                  title="Pilih permohonan disetujui untuk digabung ke Berita Acara"
                >
                  GABUNG BA
                </th>
              )}
              <th className="px-4 py-3.5 w-12 text-center">NO</th>
              <th className="px-5 py-3.5">
                {activeTab === 'permohonan'
                  ? 'NOMOR PERMOHONAN'
                  : 'NOMOR BERITA ACARA'}
              </th>
              <th className="px-5 py-3.5">TIPE DOKUMEN</th>
              <th className="px-5 py-3.5">OBJEK &amp; PERANGKAT TI</th>
              <th className="px-5 py-3.5">TANGGAL</th>
              <th className="px-5 py-3.5">PENYERAH &amp; PENERIMA</th>
              <th className="px-5 py-3.5">STATUS</th>
              <th className="px-5 py-3.5 text-center">AKSI</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td
                  colSpan={activeTab === 'permohonan' ? 9 : 8}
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
                  colSpan={activeTab === 'permohonan' ? 9 : 8}
                  className="px-6 py-12 text-center text-slate-400"
                >
                  <AlertCircle className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                  <span>
                    {activeTab === 'permohonan'
                      ? 'Tidak ada data permohonan BAST Barang yang sesuai filter.'
                      : 'Belum ada arsip berita acara BAST Barang yang sesuai filter.'}
                  </span>
                </td>
              </tr>
            ) : (
              filteredDocuments.map((doc, idx) => {
                const isDraft =
                  doc.status === 'draft' || doc.status === 'draf';
                const isPending = doc.status === 'in_review';
                const isApproved = doc.status === 'approved';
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
                    {activeTab === 'permohonan' && (
                      <td className="px-4 py-3.5 text-center">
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
                        {doc.ref_number && doc.ref_number !== '-'
                          ? `Ref: ${doc.ref_number}`
                          : 'Klasifikasi: Aset Operasional'}
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                          activeTab === 'permohonan'
                            ? 'bg-slate-100 text-slate-700 border-slate-200'
                            : 'bg-blue-50 text-[#0b2046] border-blue-200'
                        }`}
                      >
                        {activeTab === 'permohonan'
                          ? 'HO-01: Permohonan'
                          : 'HO-01: Arsip Berita Acara'}
                      </span>
                    </td>

                    <td className="px-5 py-3.5">
                      <div
                        className="font-semibold text-slate-800 max-w-[220px] truncate"
                        title={doc.nama_barang || doc.category_label}
                      >
                        {doc.nama_barang || doc.category_label}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        Tag: {doc.inventory_code || `AST-KAI-${doc.id}`}
                      </div>
                    </td>

                    <td className="px-5 py-3.5 text-slate-600 font-medium">
                      {doc.date}
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-[#0b2046] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                          {(doc.penyerah_name || 'DI')
                            .substring(0, 2)
                            .toUpperCase()}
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
                        <span>
                          {isDraft
                            ? 'Draf Pengajuan'
                            : activeTab === 'arsip' && isApproved
                            ? 'Diarsipkan & Sah'
                            : doc.status_label}
                        </span>
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {activeTab === 'permohonan' && isApproved && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/bast-barang/create?mode=ba&merge_ids=${doc.id}`,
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

                        {isDraft ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/bast-barang/${doc.id}/edit`)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer bg-[#f05a22] hover:bg-[#d94a18] text-white"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit Draf</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(doc)}
                              className="inline-flex items-center p-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-500" />
                            </button>
                          </>
                        ) : isRejected &&
                          (doc.can_revise ||
                            doc.created_by === user?.id ||
                            isAdminOrSuper) ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/bast-barang/${doc.id}/revisi`)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer bg-rose-600 hover:bg-rose-700 text-white"
                            >
                              <FileEdit className="w-3.5 h-3.5" />
                              <span>Revisi</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(doc)}
                              className="inline-flex items-center p-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-500" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(doc)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer ${
                              doc.can_sign && isPending
                                ? 'bg-[#f05a22] hover:bg-[#d94a18] text-white shadow-[#f05a22]/20'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {doc.can_sign && isPending ? (
                              <>
                                <CheckSquare className="w-3.5 h-3.5" />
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
