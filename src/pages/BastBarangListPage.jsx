import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  FilePlus, 
  Search, 
  RefreshCw, 
  Download, 
  FileText, 
  CheckCircle, 
  XCircle, 
  CheckSquare, 
  Eye, 
  Clock, 
  AlertCircle,
  PenTool,
  ShieldCheck,
  ArrowRight,
  Edit3,
  FileEdit,
  Hourglass,
  Check,
  X,
  ChevronRight,
  ChevronDown,
  Filter
} from 'lucide-react';
import { api, fallbackDocuments } from '../services/api';
import DocumentImportActions from '../components/DocumentImportActions';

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


export default function BastBarangListPage({ user }) {
  const navigate = useNavigate();
  const [documents, setDocuments] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [unitFilter, setUnitFilter] = useState('all');
  const [actionNotice, setActionNotice] = useState(null);

  const isAdminOrSuper = !user || user.role === 'admin' || user.role === 'super_admin';

  const showToast = (msg) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  // Sample default data matching screenshot structure when backend has few/no records
  const sampleBastDocuments = [
    {
      id: 5,
      number: 'BAST/0005/X/2026',
      type: 'ho01',
      category_label: 'Serah Terima Laptop & Monitor Kantor',
      inventory_code: 'AST-KAI-10',
      nama_barang: 'Laptop Dell Latitude 5440 & Monitor Dell 24"',
      date: '18 Okt 2026',
      penyerah_name: 'Dimas Arya Pratama',
      penyerah_unit: 'Unit Teknologi Informasi',
      penerima_name: 'Budi Santoso',
      penerima_unit: 'Daop 6 Yogyakarta',
      status: 'approved',
      status_label: 'Disetujui Penuh (Sah)',
      can_sign: false,
    },
    {
      id: 4,
      number: 'BAST/0004/X/2026',
      type: 'ho01',
      category_label: 'Serah Terima PC Workstation',
      inventory_code: 'AST-KAI-9',
      nama_barang: 'HP Z2 Mini Workstation G9',
      date: '18 Okt 2026',
      penyerah_name: 'Dimas Arya Pratama',
      penyerah_unit: 'Unit Teknologi Informasi',
      penerima_name: 'Ahmad Fauzi',
      penerima_unit: 'Daop 1 Jakarta',
      status: 'in_review',
      status_label: 'Menunggu Tanda Tangan (Penerima)',
      can_sign: true,
    },
    {
      id: 3,
      number: 'BAST/0003/X/2026',
      type: 'ho01',
      category_label: 'Serah Terima Switch Cisco Catalyst',
      inventory_code: 'AST-KAI-8',
      nama_barang: 'Cisco Catalyst 2960X-48TD-L',
      date: '18 Okt 2026',
      penyerah_name: 'Dimas Arya Pratama',
      penyerah_unit: 'Unit Jaringan TI Pusat',
      penerima_name: 'Ezar Athilla',
      penerima_unit: 'Unit TI Gambir & Senen',
      status: 'in_review',
      status_label: 'Menunggu Tanda Tangan (Penerima)',
      can_sign: true,
    },
    {
      id: 2,
      number: 'BAST/0002/X/2026',
      type: 'ho01',
      category_label: 'Serah Terima Printer Barcode Zebra',
      inventory_code: 'AST-KAI-7',
      nama_barang: 'Zebra ZD230 Thermal Transfer',
      date: '17 Okt 2026',
      penyerah_name: 'Rian Hidayat',
      penyerah_unit: 'Unit TI Senen & Jatinegara',
      penerima_name: 'Dimas Arya Pratama',
      penerima_unit: 'Unit TI Stasiun Senen',
      status: 'in_review',
      status_label: 'Menunggu Tanda Tangan (Penerima)',
      can_sign: true,
    },
    {
      id: 1,
      number: 'BAST/0001/X/2026',
      type: 'ho01',
      category_label: 'Serah Terima Scanner Dokumen Fujitsu',
      inventory_code: 'AST-KAI-6',
      nama_barang: 'Fujitsu fi-7160 High Speed Scanner',
      date: '16 Okt 2026',
      penyerah_name: 'Dimas Arya Pratama',
      penyerah_unit: 'Unit TI Kantor Pusat',
      penerima_name: 'Siti Rahmawati',
      penerima_unit: 'Unit Keuangan DAOP 1',
      status: 'in_review',
      status_label: 'Menunggu Tanda Tangan (Penerima)',
      can_sign: false,
    },
  ];

  const fetchDocs = async () => {
    setIsLoading(true);
    try {
      // 1. Try to fetch documents filtered by type ho01
      let fetchedList = [];
      const res = await api.getDocuments({ type: 'ho01' }).catch(() => null);
      if (res?.data && Array.isArray(res.data) && res.data.length > 0) {
        fetchedList = res.data;
      } else {
        // Fallback: check general documents list for ho01
        const allRes = await api.getDocuments().catch(() => null);
        if (allRes?.data && Array.isArray(allRes.data)) {
          fetchedList = allRes.data.filter(d => d.type === 'ho01' || d.category_type === 'bast');
        }
      }

      if (fetchedList.length > 0) {
        const mapped = fetchedList.map((doc, idx) => {
          const rawDoc = doc;
          const docData = doc.data || {};
          const penyerah = docData.penyerah || {};
          const penerima = docData.penerima || {};

          // Items summary
          let itemsLabel = '';
          if (Array.isArray(doc.items) && doc.items.length > 0) {
            const first = doc.items[0];
            const name = first.nama_barang || first.name || 'Perangkat TI';
            const brand = first.brand_series ? ` ${first.brand_series}` : '';
            itemsLabel = `${name}${brand}${doc.items.length > 1 ? ` (+${doc.items.length - 1} item lainnya)` : ''}`;
          } else if (doc.items && typeof doc.items === 'object') {
            itemsLabel = 'Perangkat TI / Inventaris BAST';
          } else {
            itemsLabel = doc.category_label || doc.inventory_code || 'Serah Terima Aset TI';
          }

          // Status label
          let statusText = 'Menunggu Tanda Tangan';
          if (doc.status === 'approved' || doc.second_party_signed) {
            statusText = 'Disetujui Penuh (Sah)';
          } else if (doc.status === 'rejected') {
            statusText = 'Ditolak / Batal';
          } else if (doc.status === 'draft') {
            statusText = 'Draf Pengajuan';
          }

          // Check if user is the pending signer (second party)
          const isUserPenyerah = user?.id && Number(doc.penyerah_user_id) === Number(user.id);
          const isUserCreator = user?.id && Number(doc.created_by) === Number(user.id);
          const canSign = typeof doc.can_verify === 'boolean'
            ? doc.can_verify
            : ((doc.status === 'in_review' || !doc.status) && (isAdminOrSuper || isUserPenyerah || !isUserCreator));

          return {
            ...rawDoc,
            id: doc.id,
            number: doc.number || doc.nomor || `BAST/000${doc.id || idx + 1}/X/2026`,
            inventory_code: doc.items?.[0]?.no_inventaris || docData.no_inventaris || doc.inventory_code || `AST-KAI-${doc.id}`,
            type: 'ho01',
            category_label: itemsLabel,
            nama_barang: itemsLabel,
            date: docData.tanggal_serah_terima 
              ? new Date(docData.tanggal_serah_terima).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
              : new Date(doc.submitted_at || doc.created_at || Date.now()).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }),
            penyerah_name: penyerah.nama || doc.requester_name || doc.requester?.name || 'Petugas TI',
            penyerah_unit: penyerah.nama_unit || docData.nama_unit || docData.wilayah || doc.requester_unit || 'Unit TI',
            penerima_name: penerima.nama || 'Penerima Barang',
            penerima_unit: penerima.nama_unit || docData.wilayah || 'Daop 6 Yogyakarta',
            status: doc.second_party_signed ? 'approved' : (doc.status || 'in_review'),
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

  // Filtered documents
  const filteredDocuments = documents.filter((doc) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery = !q ||
      doc.number?.toLowerCase().includes(q) ||
      doc.inventory_code?.toLowerCase().includes(q) ||
      doc.penyerah_name?.toLowerCase().includes(q) ||
      doc.penerima_name?.toLowerCase().includes(q) ||
      doc.nama_barang?.toLowerCase().includes(q) ||
      doc.category_label?.toLowerCase().includes(q);

    const matchStatus = statusFilter === 'all' || 
      doc.status === statusFilter || 
      (statusFilter === 'draft' && (doc.status === 'draft' || doc.status === 'draf'));
    const matchUnit = unitFilter === 'all' || 
      doc.penyerah_unit?.toLowerCase().includes(unitFilter.toLowerCase()) ||
      doc.penerima_unit?.toLowerCase().includes(unitFilter.toLowerCase());

    return matchQuery && matchStatus && matchUnit;
  });

  // Calculate dynamic metrics
  const totalCount = documents.length;
  const pendingCount = documents.filter(d => d.status === 'in_review').length;
  const approvedCount = documents.filter(d => d.status === 'approved').length;
  const rejectedCount = documents.filter(d => d.status === 'rejected').length;
  const draftCount = documents.filter(d => d.status === 'draft' || d.status === 'draf').length;

  const handleOpenDetail = (doc) => {
    navigate(`/bast-barang/${doc.id}`);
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
      <div className="relative rounded-2xl overflow-hidden bg-brown border border-slate-100 min-h-[180px]">
        <TrainBanner />
        <div className="relative px-6 py-7 sm:py-9 max-w-[600px]">
          <div className="flex items-center gap-3">
            <span className="w-1.5 h-9 rounded-full bg-[#f05a22] shrink-0" />
            <h1 className="text-[28px] leading-tight font-extrabold text-[#0b2046] tracking-tight">
              HO-01: BAST Barang
            </h1>
          </div>
          <p className="text-[13px] leading-relaxed text-slate-500 mt-2.5 pl-[18px]">
            Berita Acara Serah Terima Barang, validasi tanda tangan dua belah pihak secara digital, dan pantau status mutasi aset TI PT Kereta Api Indonesia (Persero).
          </p>
        </div>
      </div>

      {/* Baris tombol aksi (rata kanan) */}
      <div className="flex flex-wrap items-center justify-end gap-2.5 -mt-2">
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
          onClick={() => alert('Fitur Ekspor XLS/PDF Berita Acara Serah Terima sedang disiapkan.')}
          className={btnOutline}
        >
          <Download className="w-4 h-4 text-slate-600" />
          <span>Ekspor Data</span>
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
          onClick={() => navigate('/bast-barang/create')}
          className="inline-flex items-center justify-center gap-2 h-9 px-4 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-lg text-xs font-bold transition-colors shadow-sm shadow-[#f05a22]/30 cursor-pointer"
        >
          <FilePlus className="w-4 h-4" />
          <span>Buat Pengajuan Baru</span>
        </button>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((c) => (
          <div
            key={c.key}
            onClick={() => setStatusFilter(c.key)}
            className={`bg-white px-4 py-4 rounded-2xl border transition-all cursor-pointer shadow-[0_2px_10px_rgba(11,32,70,0.06)] hover:shadow-[0_6px_18px_rgba(11,32,70,0.10)] flex items-center gap-3 ${
              statusFilter === c.key ? c.active : 'border-slate-100 hover:border-slate-200'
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
        ))}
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
            placeholder="Cari No. Dokumen, Kode Aset, atau Nama Pemohon..." 
            className="w-full h-11 pl-11 pr-4 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#f05a22] focus:ring-2 focus:ring-[#f05a22]/15"
          />
        </div>
        <div className="relative">
          <select 
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${selectBase} min-w-[200px]`}
          >
            <option value="all">Semua Status Verifikasi</option>
            <option value="draft">Draf Pengajuan {draftCount > 0 ? `(${draftCount})` : ''}</option>
            <option value="in_review">Menunggu Persetujuan</option>
            <option value="approved">Disetujui Penuh</option>
            <option value="rejected">Ditolak / Revisi</option>
          </select>
          <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
        <div className="relative">
          <select 
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className={`${selectBase} min-w-[190px]`}
          >
            <option value="all">Semua Wilayah / Unit</option>
            <option value="Unit Teknologi Informasi">Unit Teknologi Informasi</option>
            <option value="Daop 6">Daop 6 Yogyakarta</option>
            <option value="Daop 1">DAOP 1 Jakarta</option>
            <option value="Senen">Unit TI Senen & Gambir</option>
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
            className="text-xs text-[#f05a22] font-semibold hover:underline"
          >
            Reset Filter
          </button>
        )}
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-[0_2px_10px_rgba(11,32,70,0.05)]">
        <table className="w-full text-left text-xs whitespace-nowrap min-w-[900px]">
          <thead className="bg-[#eef2f7] border-b border-slate-200 text-[11px] uppercase text-slate-600 font-bold tracking-wide">
            <tr>
              <th className="px-4 py-3.5 w-12 text-center">NO</th>
              <th className="px-4 py-3.5">NO. DOKUMEN DISPOSISI</th>
              <th className="px-4 py-3.5">TIPE FORMULIR</th>
              <th className="px-4 py-3.5">OBJEK & PERANGKAT TI</th>
              <th className="px-4 py-3.5">TANGGAL</th>
              <th className="px-4 py-3.5">PEMOHON & UNIT</th>
              <th className="px-4 py-3.5 text-center">STATUS</th>
              <th className="px-4 py-3.5 text-center">AKSI</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan="8" className="px-6 py-12 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin text-[#f05a22]" />
                    <span>Memuat daftar berkas BAST barang...</span>
                  </div>
                </td>
              </tr>
            ) : filteredDocuments.length === 0 ? (
              <tr>
                <td colSpan="8" className="px-6 py-12 text-center text-slate-400">
                  <AlertCircle className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                  <span>Tidak ada dokumen yang sesuai dengan filter pencarian.</span>
                </td>
              </tr>
            ) : (
              filteredDocuments.map((doc, idx) => {
                const isDraft = doc.status === 'draft' || doc.status === 'draf';
                const isPending = doc.status === 'in_review';
                const isApproved = doc.status === 'approved';
                const isRejected = doc.status === 'rejected';

                return (
                  <tr key={doc.id || idx} className="hover:bg-slate-50/70 transition-colors">
                    {/* NO */}
                    <td className="px-4 py-4 text-center text-slate-500 font-medium">
                      {idx + 1}
                    </td>

                    {/* NO. DOKUMEN DISPOSISI */}
                    <td className="px-4 py-4">
                      <div className="font-extrabold text-[#0b2046] text-[13px]">{doc.number}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">Klasifikasi: Aset Operasional</div>
                    </td>

                    {/* TIPE FORMULIR */}
                    <td className="px-4 py-4">
                      <span className="px-2.5 py-1 bg-slate-100 text-[#0b2046] text-[10px] font-bold rounded-md border border-slate-300">
                        HO-01: Serah Terima
                      </span>
                    </td>

                    {/* OBJEK & PERANGKAT TI */}
                    <td className="px-4 py-4">
                      <div className="font-medium text-slate-700 max-w-[180px] truncate" title={doc.nama_barang || doc.category_label}>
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
                          <div className="font-bold text-slate-900 truncate">{doc.penyerah_name}</div>
                          <div className="text-[10px] text-slate-400 truncate">{doc.penyerah_unit || 'Staff / Pegawai'}</div>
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
                        <span className="truncate" title={doc.status_label}>{isDraft ? 'Draf Pengajuan' : (doc.status_label || (isApproved ? 'Disetujui Penuh (Sah)' : 'Tahap 1: Verifikasi Atasan'))}</span>
                      </span>
                    </td>

                    {/* AKSI */}
                    <td className="px-4 py-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {isDraft ? (
                          <>
                            <button
                              type="button"
                              id={`btn-edit-${doc.id || idx}`}
                              onClick={() => navigate(`/bast-barang/${doc.id}/edit`)}
                              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-bold transition-colors shadow-xs cursor-pointer bg-orange-500 hover:bg-orange-600 text-white"
                              title="Edit dan Lanjutkan Pengisian Draf"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit Draf</span>
                            </button>
                            <button
                              type="button"
                              id={`btn-view-${doc.id || idx}`}
                              onClick={() => handleOpenDetail(doc)}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 cursor-pointer"
                              title="Lihat Pratinjau Draf"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-600" />
                            </button>
                          </>
                        ) : isRejected && (doc.can_revise || doc.created_by === user?.id || isAdminOrSuper) ? (
                          <>
                            <button
                              type="button"
                              onClick={() => navigate(`/bast-barang/${doc.id}/revisi`)}
                              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-bold transition-colors shadow-xs cursor-pointer bg-rose-600 hover:bg-rose-700 text-white"
                              title="Revisi Dokumen Ditolak"
                            >
                              <FileEdit className="w-3.5 h-3.5" />
                              <span>Revisi Dokumen</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(doc)}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 cursor-pointer"
                              title="Lihat Rincian"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-600" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            id={`btn-view-${doc.id || idx}`}
                            onClick={() => handleOpenDetail(doc)}
                            className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                              doc.can_sign && isPending
                                ? 'bg-[#f05a22] hover:bg-[#d94a18] text-white shadow-xs shadow-[#f05a22]/25'
                                : 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-300'
                            }`}
                            title={doc.can_sign && isPending ? 'Buka Telaah & Tanda Tangan Dokumen' : 'Buka Rincian Dokumen BAST'}
                          >
                            {doc.can_sign && isPending ? (
                              <>
                                <CheckSquare className="w-3.5 h-3.5" />
                                <span>Review & Tanda Tangan</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5 text-slate-600" />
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
