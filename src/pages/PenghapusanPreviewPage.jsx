import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  FileText,
  ArrowLeft,
  CheckCircle,
  CheckCircle2,
  CheckSquare,
  Clock,
  Download,
  PenTool,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  Calendar,
  Building,
  Building2,
  UserCheck,
  Eraser,
  Loader2,
  Check,
  Printer,
  Edit3,
  Lock,
  ExternalLink,
  Maximize2,
  HardDrive,
  RotateCcw,
  Shield,
  Layers,
  X,
  RefreshCw,
  XCircle,
  FileDown
} from 'lucide-react';
import { api } from '../services/api';
import SignatureSelector from '../components/SignatureSelector';
import DocumentRevisionSection from '../components/DocumentRevisionSection';
import DocumentDetailTabs from '../components/DocumentDetailTabs';

export default function PenghapusanPreviewPage({ user, onDocumentUpdated }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [doc, setDoc] = useState(null);
  const [apiUsers, setApiUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  // Active Tab seragam: 'rincian' | 'pratinjau' | 'alur'
  const [activeTab, setActiveTab] = useState('rincian');
  const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);

  // Backend Preview PDF Blob State
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfError, setPdfError] = useState(null);
  const iframeRef = useRef(null);

  // Modal Signing States
  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [notesInput, setNotesInput] = useState('');
  const [pinInput, setPinInput] = useState('123456');
  const [isSigning, setIsSigning] = useState(false);
  const [signError, setSignError] = useState(null);

  // Modal Reject States
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  // Canvas TTD & Signature Mode (3 Pilihan: draw | upload | saved)
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const [hasDrawnSignature, setHasDrawnSignature] = useState(false);
  const [selectedSignatureFile, setSelectedSignatureFile] = useState(null);
  const [signatureMode, setSignatureMode] = useState('draw'); // 'draw' | 'upload' | 'saved'
  const [hasServerSignature, setHasServerSignature] = useState(false);
  const [serverSignatureUrl, setServerSignatureUrl] = useState('');

  // Sinkronisasi status tanda tangan profil user saat ini
  useEffect(() => {
    if (user?.has_signature || user?.signature_path) {
      setHasServerSignature(true);
      setServerSignatureUrl(api.getSignatureUrl(true));
      setSignatureMode('saved');
    } else {
      setSignatureMode('draw');
    }
  }, [user]);

  // Generate on-the-fly PDF Preview via backend API
  const generateBackendPdfPreview = async (documentData) => {
    setIsGeneratingPdf(true);
    setPdfError(null);

    const d = documentData.data || {};
    const payload = {
      type: 'dsp03',
      data: {
        nomor_referensi: d.nomor_referensi || d.ref_ba || documentData.ref_number || 'BA-PMS/TI/DAOP1/10-2026/0014',
        tanggal: d.tanggal || documentData.tanggal || new Date().toISOString().split('T')[0],
        lokasi: d.lokasi || documentData.lokasi || 'Kantor Pusat Bandung',
        nama_pelaksana: d.nama_pelaksana || documentData.nama_pelaksana || 'Petugas TI',
        nipp_pelaksana: d.nipp_pelaksana || documentData.nipp_pelaksana || '-',
        jabatan_pelaksana: d.jabatan_pelaksana || documentData.jabatan_pelaksana || 'Pelaksana TI',
        status_kondisi: d.status_kondisi || documentData.status_kondisi || 'Dimusnahkan',
        saksi: Array.isArray(d.saksi) ? d.saksi.join(', ') : (d.saksi || documentData.saksi || ''),
        verifikator_1_id: d.verifikator_1_id ? Number(d.verifikator_1_id) : null,
        verifikator_2_id: d.verifikator_2_id ? Number(d.verifikator_2_id) : null,
      },
      items: (documentData.items && documentData.items.length > 0) ? documentData.items.map(it => ({
        nama_barang: it.nama_barang || it.nama_aset || 'Aset TI',
        jumlah: Number(it.jumlah) || 1,
        serial_nomor: it.serial_nomor || '-',
        no_inventaris: it.no_inventaris || '-',
        lokasi_aset: it.lokasi_aset || d.lokasi || '-',
        keterangan: it.keterangan || '-',
      })) : (d.items || []).map(it => ({
        nama_barang: it.nama_barang || it.nama_aset || 'Aset TI',
        jumlah: Number(it.jumlah) || 1,
        serial_nomor: it.serial_nomor || '-',
        no_inventaris: it.no_inventaris || '-',
        lokasi_aset: it.lokasi_aset || d.lokasi || '-',
        keterangan: it.keterangan || '-',
      })),
    };

    try {
      if (pdfBlobUrl) {
        URL.revokeObjectURL(pdfBlobUrl);
        setPdfBlobUrl(null);
      }

      let blob = null;
      // Jika dokumen sudah ada di database, ambil PDF resmi langsung dari endpoint GET /documents/{id}/pdf
      // agar seluruh stempel TTE yang sudah disetujui otomatis tertempel di file PDF
      if (documentData?.id && !isNaN(Number(documentData.id))) {
        try {
          blob = await api.getDocumentPdfBlob(documentData.id);
        } catch (fetchErr) {
          console.warn('Gagal memuat PDF dokumen tersimpan, mencoba endpoint draf preview-pdf:', fetchErr);
        }
      }

      if (!blob) {
        blob = await api.previewPdf(payload);
      }

      const url = URL.createObjectURL(blob);
      setPdfBlobUrl(url);
    } catch (err) {
      console.error('Gagal menghasilkan pratinjau PDF dari backend:', err);
      setPdfError(err.message || 'Gagal menghasilkan pratinjau PDF dari backend.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const loadData = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      // 1. Load users for resolving approvers
      let usersList = [];
      try {
        const uRes = await api.getApprovers('all=1').catch(() => null);
        usersList = Array.isArray(uRes) ? uRes : (uRes?.data || []);
        setApiUsers(usersList);
      } catch (err) {
        console.warn('Failed to load users list:', err);
      }

      // 2. Fetch document from backend
      let foundDoc = null;
      try {
        const res = await api.getDocument(id);
        const apiData = res?.document || res;
        if (apiData && (apiData.id || apiData.number)) {
          foundDoc = apiData;
        }
      } catch (err) {
        console.warn('API getDocument failed:', err);
      }

      if (foundDoc) {
        setDoc(foundDoc);
        await generateBackendPdfPreview(foundDoc);
      } else {
        setErrorMessage('Dokumen Penghapusan Aset TI tidak ditemukan di sistem.');
      }
    } catch (err) {
      setErrorMessage(err.message || 'Gagal memuat data dokumen');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    return () => {
      if (pdfBlobUrl) {
        URL.revokeObjectURL(pdfBlobUrl);
      }
    };
  }, [id]);

  // Clean print handler
  const handlePrintDocument = () => {
    if (iframeRef.current) {
      try {
        iframeRef.current.contentWindow.print();
      } catch {
        window.print();
      }
    } else {
      window.print();
    }
  };

  // Sign / Approve Action
  const handleApproveAction = async (e) => {
    e.preventDefault();
    setSignError(null);

    // Strict validation
    if (signatureMode === 'draw' && !hasDrawnSignature) {
      setSignError('Harap bubuhkan goresan tanda tangan Anda pada kanvas terlebih dahulu.');
      return;
    }
    if (signatureMode === 'upload' && !selectedSignatureFile) {
      setSignError('Harap pilih berkas gambar tanda tangan (PNG/JPG) Anda.');
      return;
    }
    if (signatureMode === 'saved' && !hasServerSignature) {
      setSignError('Akun Anda belum memiliki tanda tangan tersimpan. Pilih tab Goresan atau Unggah.');
      return;
    }

    if (!pinInput || pinInput.length < 4) {
      setSignError('PIN KAI Pass minimal 4 digit.');
      return;
    }

    setIsSigning(true);
    try {
      // 1. Simpan tanda tangan baru jika user memilih goresan kanvas atau upload berkas
      if (signatureMode === 'draw' && canvasRef.current) {
        const dataUrl = canvasRef.current.toDataURL('image/png');
        const resBlob = await fetch(dataUrl);
        const blob = await resBlob.blob();
        const formData = new FormData();
        formData.append('signature', blob, 'signature.png');
        await api.uploadSignature(formData);
      } else if (signatureMode === 'upload' && selectedSignatureFile) {
        const formData = new FormData();
        formData.append('signature', selectedSignatureFile);
        await api.uploadSignature(formData);
      }

      // 2. Eksekusi pengesahan: jika masih draft, submit dokumen; jika sedang in_review, approve persetujuan
      if (isDraft) {
        const v1Id = d.verifikator_1_id || doc?.data?.verifikator_1_id;
        await api.submitDocument(id, {
          approver_id: Number(v1Id),
          note: notesInput || 'Mengajukan formulir penghapusan aset TI.',
        });
        setSuccessMessage('Formulir berhasil disahkan oleh pelaksana dan diajukan ke Verifikator I!');
      } else {
        const res = await api.actionDocument(id, {
          action: 'approve',
          notes: notesInput || 'Disetujui dan disahkan secara digital via TTE KAI Pass.',
          pin: pinInput,
        });
        setSuccessMessage(res.message || 'Persetujuan dan tanda tangan elektronik berhasil dibubuhkan!');
      }

      setIsSignModalOpen(false);

      if (onDocumentUpdated) onDocumentUpdated();
      await loadData();
    } catch (err) {
      console.error('Sign error:', err);
      setSignError(err.message || 'Gagal memproses pengesahan tanda tangan.');
    } finally {
      setIsSigning(false);
    }
  };

  // Reject Action
  const handleRejectAction = async (e) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      alert('Alasan penolakan / revisi wajib diisi.');
      return;
    }

    setIsRejecting(true);
    try {
      const res = await api.actionDocument(id, {
        action: 'reject',
        notes: rejectReason,
      });
      setSuccessMessage(res.message || 'Dokumen berhasil ditolak / dikembalikan untuk revisi.');
      setIsRejectModalOpen(false);

      if (onDocumentUpdated) onDocumentUpdated();
      await loadData();
    } catch (err) {
      alert(err.message || 'Gagal menolak dokumen.');
    } finally {
      setIsRejecting(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full max-w-6xl mx-auto py-20 text-center">
        <Loader2 className="w-10 h-10 text-[#0b2046] animate-spin mx-auto mb-4" />
        <h3 className="text-base font-bold text-slate-800">Memuat Formulir Penghapusan Aset TI...</h3>
        <p className="text-xs text-slate-500 mt-1">Mengambil dokumen resmi dan memverifikasi sertifikat TTE</p>
      </div>
    );
  }

  if (errorMessage && !doc) {
    return (
      <div className="w-full max-w-3xl mx-auto py-16 px-4">
        <div className="bg-white p-8 rounded-2xl border border-rose-200 text-center shadow-sm">
          <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-800">Gagal Membuka Dokumen</h2>
          <p className="text-sm text-slate-600 mt-2">{errorMessage}</p>
          <button
            type="button"
            onClick={() => navigate('/penghapusan')}
            className="mt-6 px-5 py-2.5 bg-[#0b2046] text-white text-xs font-bold rounded-xl"
          >
            Kembali ke Daftar Formulir
          </button>
        </div>
      </div>
    );
  }

  const d = doc?.data || {};
  const docNumber = doc?.number || doc?.nomor || `FR-PH/TI/000${doc?.id}/2026`;
  const refNumber = d.nomor_referensi || d.ref_ba || '-';
  const docDate = d.tanggal || doc?.submitted_at || doc?.created_at;
  const formattedDate = docDate
    ? new Date(docDate).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })
    : '-';

  const isApproved = doc?.status === 'approved' || doc?.status === 'signed';
  const isDraft = doc?.status === 'draft';
  const isRejected = doc?.status === 'rejected';

  // Check if current user is the pending approver
  const document = doc;
  const currentUser = user;
  const currentPendingApproverId = doc?.current_approver_id || doc?.penyetuju_id;
  const isCurrentApprover = Boolean(
    user && currentPendingApproverId && Number(user.id) === Number(currentPendingApproverId)
  );
  const hasUserApproved = Boolean(
    document?.hasUserApproved ??
    document?.has_user_approved ??
    document?.verification_steps?.some(
      (step) =>
        Number(step.approver_id) === Number(currentUser?.id) &&
        step.status === 'approved'
    )
  );
  const canVerify = Boolean(
    document?.can_verify ??
    (document?.status === 'in_review' &&
      Number(document?.current_approver_id || document?.penyetuju_id) === Number(currentUser?.id) &&
      !hasUserApproved)
  );
  const canRevise = Boolean(
    document?.can_revise ??
    (document?.status === 'rejected' &&
      Number(document?.requester_id || document?.pemohon_id || document?.created_by) === Number(currentUser?.id))
  );
  const canApprove = canVerify;

  // Status Approver Steps
  const v1User = apiUsers.find(u => Number(u.id) === Number(d.verifikator_1_id));
  const v2User = apiUsers.find(u => Number(u.id) === Number(d.verifikator_2_id));

  // Determine current step index
  const approvalChain = [d.verifikator_1_id, d.verifikator_2_id].filter(Boolean);
  let currentStepIdx = 0;
  if (currentPendingApproverId && approvalChain.length > 0) {
    const idx = approvalChain.findIndex(aid => Number(aid) === Number(currentPendingApproverId));
    if (idx !== -1) currentStepIdx = idx;
  }

  const formatJabatan = (jab) => {
    if (!jab) return '';
    if (typeof jab === 'string') return jab;
    return jab.nama || jab.name || '';
  };

  const isPending = !isApproved && !isDraft && !isRejected;
  const phItems = (doc?.items && doc.items.length > 0) ? doc.items : (d.items || []);
  const mergedRefs = Array.isArray(d.merged_references) ? d.merged_references : [];
  const phRefLabel = mergedRefs.length > 0 ? mergedRefs.join(', ') : refNumber;
  const saksiText = Array.isArray(d.saksi) ? d.saksi.join(', ') : (d.saksi || '');
  const currentStepNumber = currentStepIdx + 1;

  const rawApprovalsList = [...(doc?.approvals || doc?.persetujuan || [])].sort((a, b) => Number(a.step) - Number(b.step));
  const lastRejectIdx = rawApprovalsList.reduce(
    (acc, a, idx) => (String(a?.aksi || a?.action || '').toLowerCase() === 'rejected' ? idx : acc),
    -1
  );
  const approvalsList = !isRejected && lastRejectIdx !== -1 ? rawApprovalsList.slice(lastRejectIdx + 1) : rawApprovalsList;
  const rejectedRecord = rawApprovalsList.find(
    (a) => String(a?.aksi || a?.action || '').toLowerCase() === 'rejected'
  );
  const rejectionReasonText =
    rejectedRecord?.catatan || rejectedRecord?.note || d.catatan_penolakan || doc?.rejection_note || '';

  const userApprovalRecord =
    doc?.verification_steps?.find(
      (step) => Number(step.approver_id) === Number(currentUser?.id) && step.status === 'approved'
    ) ||
    approvalsList.find(
      (a) =>
        Number(a.approver_id || a.user_id || a.approver?.id) === Number(currentUser?.id) &&
        (a.aksi === 'approved' || a.action === 'APPROVED' || a.action === 'approved')
    );

  const phSteps = [
    {
      step: 0,
      badgeLabel: 'Pelaksana',
      title: 'Dilakukan: Pelaksana Penghapusan Aset',
      name: d.nama_pelaksana || doc?.requester?.nama || doc?.requester?.name || 'Petugas Pelaksana TI',
      nip: d.nipp_pelaksana || doc?.requester?.nip || '-',
      jabatan: d.jabatan_pelaksana || 'Pelaksana TI',
      desc: `Pelaksanaan pencatatan penghapusan aset TI di lokasi ${d.lokasi || '-'}.`,
      isApproved: !isDraft,
      isRejected: false,
      isCurrent: isDraft,
    },
    {
      step: 1,
      badgeLabel: 'Tahap 1',
      title: 'Tahap 1: Disetujui (Verifikator I)',
      name: v1User ? (v1User.nama || v1User.name) : 'Pejabat Penyetuju (Verifikator I)',
      nip: v1User?.nip || '',
      jabatan: formatJabatan(v1User?.jabatan) || 'Verifikator I (Penyetuju)',
      desc: 'Verifikasi kelengkapan daftar aset & kesesuaian Berita Acara Pemusnahan (DSP-02).',
      isApproved:
        isApproved ||
        (Array.isArray(doc?.verification_steps)
          ? doc.verification_steps.find((s) => Number(s.step) === 1)?.status === 'approved'
          : currentStepIdx > 0),
      isRejected:
        Array.isArray(doc?.verification_steps)
          ? doc.verification_steps.find((s) => Number(s.step) === 1)?.status === 'rejected'
          : isRejected && currentStepIdx === 0,
      isCurrent: isPending && currentStepIdx === 0,
    },
    {
      step: 2,
      badgeLabel: 'Tahap 2',
      title: 'Tahap 2: Mengetahui (Verifikator II)',
      name: v2User ? (v2User.nama || v2User.name) : 'Pejabat Mengetahui (Verifikator II)',
      nip: v2User?.nip || '',
      jabatan: formatJabatan(v2User?.jabatan) || 'Verifikator II (Mengetahui)',
      desc: 'Pengesahan akhir penghapusan aktiva TI untuk pencatatan arsip resmi.',
      isApproved:
        isApproved ||
        (Array.isArray(doc?.verification_steps)
          ? doc.verification_steps.find((s) => Number(s.step) === 2)?.status === 'approved'
          : false),
      isRejected:
        Array.isArray(doc?.verification_steps)
          ? doc.verification_steps.find((s) => Number(s.step) === 2)?.status === 'rejected'
          : isRejected && currentStepIdx === 1,
      isCurrent: isPending && currentStepIdx === 1,
    },
  ];

  const activeApproverStep = phSteps.find((s) => s.step === currentStepNumber) || phSteps[1];
  const currentApproverDisplayName = activeApproverStep?.name || 'Pejabat Verifikator';

  const handleDownloadPdf = () => {
    if (!pdfBlobUrl) return;
    const a = document.createElement('a');
    a.href = pdfBlobUrl;
    a.download = `Formulir_Penghapusan_Aset_TI_${docNumber.replace(/[/\\?%*:|"<>]/g, '-')}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleQuickRejectFromPanel = () => {
    if (notesInput.trim()) {
      setRejectReason(notesInput.trim());
    }
    setIsRejectModalOpen(true);
  };

  return (
    <div className="w-full max-w-7xl mx-auto pb-16 space-y-6">
      {/* 1. Header Navigation & Breadcrumbs (Seragam dengan Permohonan Pemusnahan) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link to="/" className="hover:text-blue-600 transition-colors">Beranda</Link>
            <span>/</span>
            <Link to="/penghapusan" className="hover:text-blue-600 transition-colors">
              Penghapusan Aset TI
            </Link>
            <span>/</span>
            <span className="text-slate-800 font-semibold font-mono">{docNumber}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#0b2046] tracking-tight">
            Telaah &amp; Disposisi Penghapusan Aset TI
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Formulir Penghapusan Aset Teknologi Informasi [DSP - 03 • FR.SM/TI/015.007/10-2020] PT Kereta Api Indonesia (Persero)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <button
            type="button"
            onClick={() => navigate('/penghapusan')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-xl text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar</span>
          </button>

          {isDraft && (
            <button
              type="button"
              onClick={() => navigate(`/penghapusan/${doc.id}/edit`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Draf</span>
            </button>
          )}

          {canRevise && (
            <button
              type="button"
              onClick={() => navigate(`/penghapusan/${doc.id}/revisi`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Formulir Revisi</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={!pdfBlobUrl}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>{isApproved ? 'Unduh Formulir Penghapusan PDF' : 'Unduh Draft PDF'}</span>
          </button>
        </div>
      </div>

      {/* 2. Notifications Banner */}
      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-3 text-xs font-medium animate-in fade-in">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage(null)} className="ml-auto font-bold text-rose-600">✕</button>
        </div>
      )}

      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-3 text-xs font-semibold animate-in fade-in">
          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
          <button type="button" onClick={() => setSuccessMessage(null)} className="ml-auto font-bold text-emerald-600">✕</button>
        </div>
      )}

      {/* 3. Status Bar Banner (Seragam dengan Permohonan Pemusnahan) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4.5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-[#f05a22] shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-sm font-extrabold text-[#0b2046]">{docNumber}</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                DSP-03: Penghapusan Aset TI
              </span>
              {(d.is_revised || d.catatan_revisi) && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  Revisi #{d.revisi_ke || 1}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
              <span>Tanggal: <strong>{formattedDate}</strong></span>
              <span>•</span>
              <span>Pelaksana: <strong>{d.nama_pelaksana || doc?.requester?.name || 'Petugas TI'}</strong></span>
              <span>•</span>
              <span>Lokasi: <strong>{d.lokasi || '-'}</strong></span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Status Dokumen Saat Ini</span>
            <span className="text-xs font-bold text-slate-800">
              {isDraft
                ? 'Dokumen Berstatus Draf (Belum Diajukan)'
                : isApproved
                ? 'Telah Disetujui Penuh & Sah'
                : isRejected
                ? 'Ditolak / Perlu Revisi'
                : `Tahap ${currentStepNumber}: ${currentApproverDisplayName}`}
            </span>
          </div>

          <span
            className={`px-3 py-1.5 rounded-full text-xs font-bold border inline-flex items-center gap-2 ${
              isDraft
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : isPending
                ? 'bg-orange-50 text-orange-700 border-orange-200'
                : isApproved
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isDraft
                  ? 'bg-amber-500'
                  : isPending
                  ? 'bg-orange-500 animate-pulse'
                  : isApproved
                  ? 'bg-emerald-500'
                  : 'bg-rose-500'
              }`}
            ></span>
            <span>
              {isDraft
                ? 'Draf Pengajuan'
                : isPending
                ? `Tahap ${currentStepNumber}: ${currentApproverDisplayName}`
                : isApproved
                ? 'Selesai Disetujui'
                : 'Ditolak / Perlu Revisi'}
            </span>
          </span>
        </div>
      </div>

      {/* Referensi DSP-02 & Banner Revisi Dokumen (Tanpa Duplikasi Stepper di Atas Tab) */}
      <DocumentRevisionSection
        doc={doc}
        user={user}
        editRevisiPath={`/penghapusan/${doc.id}/revisi`}
        onRevised={loadData}
        hideSteps
        fullWidth
      />

      {/* 4. Navigasi 3 Tab Seragam: Rincian, Pratinjau, dan Alur (Ukuran Sama) */}
      <DocumentDetailTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
        alurBadge={canApprove || isDraft ? 'Perlu Aksi' : null}
      />

      {/* === TAB 1: RINCIAN FORMULIR PENGHAPUSAN & DAFTAR ASET (SERAGAM DENGAN DSP-01) === */}
      {activeTab === 'rincian' && (
        <div className="space-y-6">
          {/* Bagian 1: Informasi Pelaksana & Referensi Penghapusan */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-[#0b2046] px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-2">
                <Building className="w-4 h-4 text-[#f05a22]" />
                <span>Informasi Pelaksana &amp; Formulir Penghapusan Aset</span>
              </h3>
              <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 text-[10px] font-bold rounded border border-blue-100 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> FR.SM/TI/015.007/10-2020
              </span>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Pelaksana Penghapusan Aset
                  </label>
                  <div className="font-extrabold text-slate-900 text-sm mt-0.5">
                    {d.nama_pelaksana || doc?.requester?.nama || doc?.requester?.name || 'Petugas Pelaksana TI'}
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    NIPP: {d.nipp_pelaksana || doc?.requester?.nip || '-'}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Tanggal Pelaksanaan Penghapusan
                  </label>
                  <div className="font-semibold text-slate-800 text-xs mt-0.5">{formattedDate}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Jabatan: {d.jabatan_pelaksana || 'Pelaksana TI'}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Referensi Berita Acara Pemusnahan (DSP-02)
                  </label>
                  <div className="font-mono text-xs font-bold text-blue-800 mt-0.5 bg-blue-50/70 p-2 rounded-lg border border-blue-200 inline-block">
                    {phRefLabel}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Lokasi &amp; Status Kondisi Aset
                  </label>
                  <div className="font-semibold text-slate-800 text-xs mt-0.5">{d.lokasi || '-'}</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Kondisi:{' '}
                    <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-800 border border-orange-200 font-bold">
                      {d.status_kondisi || 'Dimusnahkan'}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Nomor Dokumen Penghapusan
                  </label>
                  <div className="font-mono text-xs font-bold text-[#0b2046] mt-0.5 bg-slate-50 p-2.5 rounded-lg border border-slate-200 inline-block">
                    {docNumber}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Saksi-Saksi Penghapusan
                  </label>
                  <div className="text-xs text-slate-700 font-medium mt-0.5">
                    {saksiText || 'Belum ada data saksi tercatat.'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Bagian 2: Daftar Barang / Aset TI yang Dihapuskan */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-[#f05a22] px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#f05a22]" />
                <span>Rincian Barang / Aset TI yang Dihapuskan</span>
              </h3>
              <span className="px-2.5 py-0.5 bg-orange-50 text-orange-800 text-[10px] font-bold rounded border border-orange-100">
                {phItems.length} Item Terlampir
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4 w-10 text-center">No</th>
                    <th className="py-3 px-4">No. Inventaris</th>
                    <th className="py-3 px-4">Nama Barang / Perangkat TI</th>
                    <th className="py-3 px-4">Serial Number</th>
                    <th className="py-3 px-4 text-center">Jumlah</th>
                    <th className="py-3 px-4">Lokasi Aset</th>
                    <th className="py-3 px-4">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {phItems.length > 0 ? (
                    phItems.map((it, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 text-center text-slate-400 font-bold">{idx + 1}</td>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-800">
                          {it.no_inventaris || it.id_aset || `AST-KAI-${idx + 1}`}
                        </td>
                        <td className="py-3.5 px-4 font-extrabold text-[#0b2046]">
                          {it.nama_barang || it.nama_aset || 'Aset TI'}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600">
                          {it.serial_nomor || it.serial_number || '-'}
                        </td>
                        <td className="py-3.5 px-4 text-center font-semibold text-slate-700">
                          {it.jumlah || 1}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">{it.lokasi_aset || d.lokasi || '-'}</td>
                        <td className="py-3.5 px-4 text-slate-600">{it.keterangan || '-'}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        Belum ada rincian barang/aset tercatat pada formulir penghapusan ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px]">
                Seluruh barang/aset di atas telah melalui tahap Berita Acara Pemusnahan [DSP-02] dan diajukan untuk penghapusan aktiva TI.
              </span>
              <span className="text-[11px] font-bold text-slate-700">
                Kondisi: {d.status_kondisi || 'Dimusnahkan'}
              </span>
            </div>
          </section>

          {/* Bagian 3: Pernyataan Penghapusan Aset & Kepatuhan */}
          <section className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0b2046] uppercase tracking-wider">
              <HardDrive className="w-4 h-4 text-blue-600" />
              <span>Protokol Penghapusan Aktiva &amp; Rekonsiliasi Inventaris TI</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Formulir Penghapusan Aset Teknologi Informasi [DSP-03] merupakan tahap akhir dari rangkaian penghapusan aset TI PT Kereta Api Indonesia (Persero). Setelah disetujui penuh oleh pejabat Penyetuju dan Mengetahui, daftar perangkat ini resmi dikeluarkan dari daftar inventaris aktif perusahaan.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Mengacu BA Pemusnahan (DSP-02 Approved)
              </span>
              <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Rekonsiliasi Aktiva SAP
              </span>
              <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Disaksikan Saksi Penghapusan
              </span>
            </div>
          </section>
        </div>
      )}

      {/* === TAB 2: PRATINJAU DOKUMEN RESMI PDF (SERAGAM DENGAN DSP-01) === */}
      {activeTab === 'pratinjau' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          {/* PDF Toolbar */}
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#f05a22]" />
              <span className="text-xs font-bold text-slate-800">
                Pratinjau Format Penghapusan Aset TI [DSP-03]
              </span>
              <span className="text-[10px] text-slate-500 font-mono bg-white px-2 py-0.5 rounded border border-slate-200">
                {docNumber}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => generateBackendPdfPreview(doc)}
                disabled={isGeneratingPdf}
                title="Segarkan Tampilan PDF"
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingPdf ? 'animate-spin text-[#f05a22]' : ''}`} />
                <span className="hidden sm:inline text-[11px]">Segarkan</span>
              </button>

              {pdfBlobUrl && (
                <a
                  href={pdfBlobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Buka PDF di Tab Baru"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline text-[11px]">Buka Tab Baru</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => setIsFullscreenPreview(true)}
                disabled={!pdfBlobUrl}
                title="Buka Mode Layar Penuh"
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 disabled:opacity-40 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-[11px]">Layar Penuh</span>
              </button>

              <button
                type="button"
                onClick={handlePrintDocument}
                disabled={!pdfBlobUrl}
                title="Cetak Dokumen"
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 disabled:opacity-40 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-[11px]">Cetak</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={!pdfBlobUrl}
                className="px-3 py-1.5 bg-[#0b2046] hover:bg-[#163772] disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors shadow-2xs cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Unduh PDF</span>
              </button>
            </div>
          </div>

          {/* PDF Frame Container */}
          <div className="relative bg-slate-100 min-h-[760px] flex flex-col items-center justify-center">
            {isGeneratingPdf && (
              <div className="absolute inset-0 z-10 bg-slate-50/90 backdrop-blur-2xs flex flex-col items-center justify-center gap-2 text-slate-500">
                <RefreshCw className="w-8 h-8 animate-spin text-[#f05a22]" />
                <span className="text-xs font-bold text-slate-800">Menyiapkan pratinjau formulir resmi...</span>
                <span className="text-[11px] text-slate-400">Merender format FR.SM/TI/015.007/10-2020 &amp; e-Sign pejabat</span>
              </div>
            )}

            {pdfError ? (
              <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl max-w-md text-center space-y-3 m-4">
                <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
                <h3 className="text-sm font-bold text-rose-900">Gagal Merender PDF</h3>
                <p className="text-xs text-rose-700">{pdfError}</p>
                <button
                  type="button"
                  onClick={() => generateBackendPdfPreview(doc)}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Coba Muat Ulang
                </button>
              </div>
            ) : pdfBlobUrl ? (
              <iframe
                ref={iframeRef}
                src={pdfBlobUrl}
                title={`Pratinjau PDF ${docNumber}`}
                className="w-full h-[760px] border-0 bg-white"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-[#0b2046]" />
                <span>Menghubungkan ke endpoint pratinjau PDF backend...</span>
              </div>
            )}
          </div>

          {/* PDF Footer Info */}
          <div className="px-5 py-3 bg-slate-50/90 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Pratinjau memuat seluruh tanda tangan elektronik (e-Sign) pelaksana, penyetuju, dan pejabat mengetahui secara langsung.</span>
            </div>
            <div className="font-mono text-[10px] text-slate-400 self-end sm:self-auto">
              Status: <strong>{(doc?.status || 'DRAFT').toUpperCase()}</strong>
            </div>
          </div>
        </section>
      )}

      {/* === TAB 3: ALUR PERSETUJUAN BERJENJANG & OTORISASI DISPOSISI (SERAGAM DENGAN DSP-01) === */}
      {activeTab === 'alur' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Card 1: Alur Persetujuan Berjenjang + Saksi */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-emerald-600 px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Alur Persetujuan Berjenjang</span>
                </h3>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Pelaksana, Verifikator Penyetuju, Pejabat Mengetahui &amp; Saksi (DSP-03)
                </p>
              </div>
              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 shrink-0">
                DSP-03 TTE
              </span>
            </div>

            <div className="p-5 space-y-3">
              {phSteps.map((s) => (
                <div
                  key={s.step}
                  className={`p-3.5 rounded-xl border transition-all ${
                    s.isApproved
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : s.isRejected
                      ? 'bg-rose-50/50 border-rose-200'
                      : s.isCurrent
                      ? 'bg-white border-blue-400 shadow-xs ring-2 ring-blue-100'
                      : 'bg-slate-50/80 border-slate-200 opacity-75'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 shrink-0">
                      {s.isApproved ? (
                        <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                          <CheckCircle className="w-3.5 h-3.5" />
                        </div>
                      ) : s.isRejected ? (
                        <div className="w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center">
                          <XCircle className="w-3.5 h-3.5" />
                        </div>
                      ) : s.isCurrent ? (
                        <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-[10px] animate-pulse">
                          {s.step === 0 ? 'P' : s.step}
                        </div>
                      ) : (
                        <div className="w-5 h-5 rounded-full bg-slate-300 text-slate-600 flex items-center justify-center">
                          <Lock className="w-3 h-3" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-slate-900">{s.title}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase shrink-0 ${
                            s.isApproved
                              ? 'bg-emerald-100 text-emerald-800'
                              : s.isRejected
                              ? 'bg-rose-100 text-rose-800'
                              : s.isCurrent
                              ? 'bg-blue-100 text-blue-900'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {s.isApproved
                            ? s.step === 0 ? 'Diajukan' : 'Disetujui'
                            : s.isRejected
                            ? 'Ditolak'
                            : s.isCurrent
                            ? 'Giliran Aktif'
                            : 'Terkunci'}
                        </span>
                      </div>

                      <div className="text-[11px] font-bold text-[#0b2046] mt-1 truncate">
                        {s.name}{s.jabatan ? ` (${s.jabatan})` : ''}
                      </div>

                      {s.nip && s.nip !== '-' && (
                        <div className="text-[10px] text-slate-500 font-medium truncate">
                          NIPP: {s.nip}
                        </div>
                      )}

                      <p className="text-[10px] text-slate-500 mt-1 leading-snug">{s.desc}</p>
                    </div>
                  </div>
                </div>
              ))}

              {/* Saksi-Saksi Box */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                  <span>Saksi - Saksi Penghapusan Aset</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {saksiText || 'Belum ada data saksi tercatat.'}
                </p>
              </div>
            </div>
          </section>

          {/* Card 2: Panel Tindakan Otorisasi / Disposisi */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-[#f05a22] px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-1.5">
                <CheckSquare className="w-4 h-4 text-[#f05a22]" />
                <span>Otorisasi Keputusan Disposisi</span>
              </h3>
              <span className="text-[10px] font-bold text-orange-800 bg-orange-100 px-2 py-0.5 rounded">
                e-Sign Ready
              </span>
            </div>

            <div className="p-5">
              {isDraft ? (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3 text-amber-900">
                  <div className="flex items-center gap-2 font-bold text-xs">
                    <FileText className="w-4 h-4 text-amber-600" />
                    <span>Dokumen Berstatus Draf</span>
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Formulir Penghapusan Aset TI ini masih tersimpan sebagai draf. Anda dapat mengubah data formulir atau langsung menandatangani &amp; mengajukan ke Verifikator I.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => navigate(`/penghapusan/${doc.id}/edit`)}
                      className="py-2.5 px-3 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>Edit Draf</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSignModalOpen(true)}
                      className="py-2.5 px-3 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Tanda Tangani &amp; Ajukan</span>
                    </button>
                  </div>
                </div>
              ) : isPending ? (
                canApprove ? (
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="ph-disposisi-notes-input" className="block text-xs font-bold text-slate-700 mb-1">
                        Catatan Telaah Disposisi <span className="text-slate-400 font-normal">(Wajib jika menolak)</span>
                      </label>
                      <textarea
                        id="ph-disposisi-notes-input"
                        rows={3}
                        value={notesInput}
                        onChange={(e) => setNotesInput(e.target.value)}
                        placeholder="Tuliskan arahan disposisi, catatan pemeriksaan aktiva, atau alasan penolakan..."
                        className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 bg-white focus:ring-1 focus:ring-[#f05a22] outline-none"
                      />
                    </div>

                    <div
                      className={`p-3.5 border rounded-xl space-y-2 transition-all ${
                        hasServerSignature
                          ? 'bg-emerald-50/70 border-emerald-200'
                          : 'bg-amber-50/70 border-amber-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                          <ShieldCheck className={`w-4 h-4 shrink-0 ${hasServerSignature ? 'text-emerald-600' : 'text-amber-600'}`} />
                          <span>
                            {hasServerSignature
                              ? `e-Sign Terdaftar: ${user?.name || 'Pejabat Verifikator'}`
                              : `e-Sign Pejabat: ${user?.name || 'Pejabat Verifikator'}`}
                          </span>
                        </div>
                        <Link
                          to="/pengaturan"
                          className="text-[11px] font-bold text-[#f05a22] hover:text-[#d44813] hover:underline flex items-center gap-1"
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          <span>{hasServerSignature ? 'Kelola di Pengaturan' : 'Unggah di Pengaturan'}</span>
                        </Link>
                      </div>
                      <p className={`text-[10px] leading-relaxed ${hasServerSignature ? 'text-emerald-800/90' : 'text-amber-800/90'}`}>
                        {hasServerSignature
                          ? '✓ Tanda tangan digital resmi Anda telah aktif di profil. Klik Setujui Dokumen untuk membubuhkan TTE & validasi PIN.'
                          : 'ℹ️ Anda dapat menggoreskan tanda tangan langsung atau mengunggah gambar TTD pada jendela otorisasi TTE.'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsSignModalOpen(true)}
                        disabled={isSigning || isRejecting}
                        className="py-3 px-4 rounded-xl text-white font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all shadow-sm bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 text-xs">
                          <CheckCircle className="w-4 h-4 text-white" />
                          <span>Setujui Dokumen</span>
                        </div>
                        <span className="text-[10px] font-normal text-emerald-100">
                          Validasi PIN &amp; bubuhkan TTE Tahap {currentStepNumber}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleQuickRejectFromPanel}
                        disabled={isSigning || isRejecting}
                        className="py-3 px-4 rounded-xl text-white font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all shadow-sm bg-rose-600 hover:bg-rose-700 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 text-xs">
                          <XCircle className="w-4 h-4 text-white" />
                          <span>Tolak Dokumen</span>
                        </div>
                        <span className="text-[10px] font-normal text-rose-100">
                          Hentikan &amp; kembalikan ke pemohon
                        </span>
                      </button>
                    </div>
                  </div>
                ) : hasUserApproved ? (
                  <div className="bg-emerald-50/90 border border-emerald-200 rounded-2xl p-4.5 space-y-3.5 shadow-xs">
                    <div className="flex items-center gap-2 font-bold text-xs text-emerald-900">
                      <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Anda Telah Menyetujui Dokumen Ini</span>
                    </div>
                    <p className="text-[11px] text-emerald-800 leading-relaxed">
                      Verifikasi dan tanda tangan digital Anda telah resmi tercatat di sistem. Tidak ada tindakan lanjutan yang perlu Anda lakukan.
                    </p>
                    {(userApprovalRecord?.note || userApprovalRecord?.catatan) && (
                      <div className="text-[11px] text-slate-700 bg-white border border-emerald-100 rounded-xl p-3 shadow-2xs">
                        <span className="font-bold block text-slate-800 mb-1 text-[10px] uppercase tracking-wider">Catatan Disposisi Anda:</span>
                        <p className="italic text-slate-600">&ldquo;{userApprovalRecord.note || userApprovalRecord.catatan}&rdquo;</p>
                      </div>
                    )}
                    <div className="pt-2 border-t border-emerald-200/60 text-[10px] text-emerald-800 flex items-center gap-1.5">
                      <RefreshCw className="w-3 h-3 text-emerald-600 animate-spin shrink-0" />
                      <span>
                        Saat ini menunggu giliran <strong>{currentApproverDisplayName}</strong> ({activeApproverStep?.title}).
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                    <Lock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold text-amber-900">
                        Otorisasi Terkunci (Menunggu Giliran)
                      </h4>
                      <p className="text-[11px] text-amber-800/90 mt-1 leading-relaxed">
                        Dokumen ini saat ini sedang dalam proses verifikasi pada <strong>{activeApproverStep?.title} oleh {currentApproverDisplayName}</strong>. Anda baru dapat mengambil keputusan setelah tahapan tersebut selesai disetujui.
                      </p>
                    </div>
                  </div>
                )
              ) : isApproved ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3 text-emerald-900">
                  <div className="flex items-center gap-2 font-bold text-xs">
                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                    <span>Dokumen Disetujui Penuh &amp; Sah</span>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-relaxed">
                    Seluruh jenjang verifikasi telah selesai dilaksanakan. Formulir Penghapusan Aset TI [DSP-03] telah resmi disetujui, ditandatangani secara digital, dan tercatat dalam Daftar Arsip Penghapusan Aset TI.
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={!pdfBlobUrl}
                    className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>Unduh Formulir Penghapusan PDF</span>
                  </button>
                </div>
              ) : (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-3 text-rose-900">
                  <div className="flex items-center gap-2 font-bold text-xs">
                    <XCircle className="w-4 h-4 text-rose-600" />
                    <span>Dokumen Ditolak / Memerlukan Revisi</span>
                  </div>
                  {rejectionReasonText && (
                    <div className="p-2.5 bg-white/90 border border-rose-200 rounded-lg text-[11px] text-rose-950 italic">
                      <strong>Alasan Penolakan:</strong> &ldquo;{rejectionReasonText}&rdquo;
                    </div>
                  )}
                  <p className="text-[11px] text-rose-800 leading-relaxed">
                    Formulir Penghapusan Aset TI ini telah ditolak oleh pejabat otorisator. Silakan perbaiki data melalui Formulir Revisi untuk diajukan kembali.
                  </p>
                  {canRevise && (
                    <button
                      type="button"
                      onClick={() => navigate(`/penghapusan/${doc.id}/revisi`)}
                      className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Buka Formulir Revisi Penghapusan</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* === MODAL FULLSCREEN PREVIEW DOKUMEN PDF === */}
      {isFullscreenPreview && pdfBlobUrl && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex flex-col p-2 sm:p-6 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full h-full flex flex-col shadow-2xl overflow-hidden border border-slate-700">
            <div className="bg-[#0b2046] text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-[#f05a22]" />
                <div>
                  <h3 className="text-sm font-bold">Pratinjau Dokumen Resmi &mdash; {docNumber}</h3>
                  <p className="text-[11px] text-slate-300">Formulir Penghapusan Aset TI [DSP-03] PT Kereta Api Indonesia (Persero)</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="px-3 py-1.5 bg-[#f05a22] hover:bg-[#d44813] text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Unduh PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreenPreview(false)}
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                  title="Tutup Layar Penuh"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 relative">
              <iframe src={pdfBlobUrl} className="w-full h-full border-0" title={`Fullscreen ${docNumber}`} />
            </div>
          </div>
        </div>
      )}

      {/* MODAL TTE PERSARATAN PENGESAHAN */}
      {isSignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 max-h-[90vh]">
            <div className="px-6 py-4 bg-[#0b2046] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Pengesahan TTE Formulir Penghapusan Aset TI</span>
                </h3>
                <p className="text-xs text-slate-300 font-mono mt-0.5">{docNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsSignModalOpen(false)}
                className="p-1.5 hover:bg-white/10 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApproveAction} className="p-6 overflow-y-auto space-y-4 flex-1">
              {signError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{signError}</span>
                </div>
              )}

              {/* Signature Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Bentuk Tanda Tangan Elektronik <span className="text-rose-500">*</span>
                </label>
                <SignatureSelector
                  mode={signatureMode}
                  setMode={setSignatureMode}
                  signatureMode={signatureMode}
                  setSignatureMode={setSignatureMode}
                  canvasRef={canvasRef}
                  hasDrawn={hasDrawnSignature}
                  setHasDrawn={setHasDrawnSignature}
                  hasDrawnSignature={hasDrawnSignature}
                  setHasDrawnSignature={setHasDrawnSignature}
                  selectedFile={selectedSignatureFile}
                  setSelectedFile={setSelectedSignatureFile}
                  selectedSignatureFile={selectedSignatureFile}
                  setSelectedSignatureFile={setSelectedSignatureFile}
                  hasServerSignature={hasServerSignature}
                  serverSignatureUrl={serverSignatureUrl}
                  user={user}
                />
              </div>

              {/* PIN KAI Pass */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  PIN Otorisasi KAI Pass <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    maxLength={8}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Masukkan 6 digit PIN KAI Pass"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 tracking-widest font-mono"
                    required
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Default PIN simulasi: 123456</p>
              </div>

              {/* Catatan */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Verifikasi / Disposisi
                </label>
                <textarea
                  rows={2}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Catatan persetujuan..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {/* Submit Buttons */}
              <div className="pt-2 flex items-center gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => setIsSignModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSigning}
                  className="px-5 py-2.5 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm shadow-[#f05a22]/30"
                >
                  {isSigning ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Mengesahkan...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Sahkan &amp; Tandatangani</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL REJECT */}
      {isRejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-rose-700 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <XCircle className="w-4 h-4" />
                <span>Tolak / Kembalikan Formulir Penghapusan</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(false)}
                className="p-1.5 hover:bg-white/10 rounded-lg text-slate-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRejectAction} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Alasan Penolakan / Catatan Revisi <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Jelaskan alasan penolakan atau bagian yang harus direvisi oleh pelaksana..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-rose-500"
                  required
                />
              </div>

              <div className="pt-2 flex items-center gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isRejecting}
                  className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-2"
                >
                  {isRejecting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Memproses...</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4" />
                      <span>Kirim Penolakan</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
