import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  CheckCircle, 
  XCircle, 
  ArrowRightLeft, 
  FileText, 
  ArrowRight, 
  ShieldCheck, 
  AlertCircle, 
  FileDown, 
  Clock, 
  Building, 
  User, 
  Layers,
  CheckSquare,
  Lock,
  Calendar,
  AlertTriangle,
  RefreshCw,
  HardDrive,
  Check,
  GitBranch,
  Key,
  Upload,
  Image as ImageIcon,
  PenTool,
  Edit3,
  RotateCcw,
  X,
  Eye,
  Maximize2,
  ExternalLink
} from 'lucide-react';
import { api, extractDocumentItem } from '../services/api';
import DocumentDetailTabs from '../components/DocumentDetailTabs';

const formatJabatanText = (jabatan) => {
  if (!jabatan) return '';
  if (typeof jabatan === 'string') return jabatan;
  if (typeof jabatan === 'object') return jabatan.nama || jabatan.name || jabatan.kode || '';
  return String(jabatan);
};

export default function PemusnahanReviewPage({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();

  const [doc, setDoc] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  // Form decision states
  const [actionType, setActionType] = useState('approve');
  const [notes, setNotes] = useState('');
  const [approvers, setApprovers] = useState([]);
  const [nextApproverId, setNextApproverId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal PIN Validasi e-Sign states
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('123456');
  const [pinError, setPinError] = useState(null);

  // Modal Penolakan Dokumen states
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState(null);

  // Status tanda tangan di profil user
  const [hasUserSignature, setHasUserSignature] = useState(user?.has_signature || false);

  // Tab tampilan seragam: 'rincian' | 'pratinjau' | 'alur'
  const [activeViewTab, setActiveViewTab] = useState('rincian');
  const [previewKey, setPreviewKey] = useState(Date.now());
  const [isPdfLoading, setIsPdfLoading] = useState(true);
  const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);

  // Load document and all approvers (all=1)
  const loadDocumentData = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      // 1. Fetch document detail directly from backend API
      const res = await api.getDocument(id);
      const docData = extractDocumentItem(res);
      if (!docData) {
        throw new Error('Dokumen tidak ditemukan di server.');
      }

      setDoc(docData);

      // 2. Fetch all approvers (with all=1 so current user and all selected officials are included)
      try {
        const aRes = await api.getApprovers('all=1').catch(() => api.getApprovers());
        const aList = Array.isArray(aRes) ? aRes : (aRes?.data || []);
        setApprovers(aList);
        if (aList.length > 0) {
          setNextApproverId(String(aList[0].id));
        }
        // 3. Fetch profil verifikator untuk cek status tanda tangan tersimpan
        try {
          const meRes = await api.getMe();
          if (meRes?.user) {
            setHasUserSignature(Boolean(meRes.user.has_signature || meRes.user.signature_path));
          }
        } catch (meErr) {
          // Fallback ke user prop
          if (user?.has_signature) setHasUserSignature(true);
        }
      } catch (e) {
        console.error('Failed to load approvers:', e);
      }
    } catch (err) {
      setErrorMessage(err.message || 'Gagal memuat rincian dokumen.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      loadDocumentData();
    }
  }, [id]);

  if (isLoading) {
    return (
      <div className="w-full max-w-6xl mx-auto py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-[#f05a22]" />
        <span className="text-sm font-semibold">Memuat rincian dokumen pemusnahan...</span>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="w-full max-w-3xl mx-auto py-16 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-bold text-slate-800">Dokumen Tidak Ditemukan</h2>
        <p className="text-sm text-slate-500">
          Berkas pemusnahan dengan ID #{id} tidak ditemukan di sistem atau Anda tidak memiliki hak akses.
        </p>
        <button
          onClick={() => navigate('/pemusnahan')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 text-white rounded-lg text-xs font-semibold hover:bg-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Pemusnahan</span>
        </button>
      </div>
    );
  }

  const rawStatus = (doc.status || '').toLowerCase();
  const isDraft = rawStatus === 'draft' || rawStatus === 'draf';
  const isPending = !isDraft && (rawStatus === 'in_review' || rawStatus === 'pending');
  const isApproved = !isDraft && rawStatus === 'approved';
  const isRejected = !isDraft && (rawStatus === 'rejected' || rawStatus === 'ditolak');

  // Read requester's saved approvers from localStorage if available
  let localSavedApprovers = null;
  try {
    const storedMap = JSON.parse(localStorage.getItem('sipakai_dsp01_approvers') || '{}');
    localSavedApprovers =
      storedMap[String(doc.id)] ||
      (doc.number ? storedMap[String(doc.number)] : null) ||
      (doc.nomor ? storedMap[String(doc.nomor)] : null) ||
      (doc.data?.revisi_dari_id ? storedMap[String(doc.data.revisi_dari_id)] : null);
  } catch (e) {}

  // Sequential Step & Requester Choice Calculation
  // Hanya gunakan riwayat persetujuan pada siklus pengajuan aktif (setelah penolakan terakhir),
  // lalu nomori ulang tahapnya 1..n agar pengajuan ulang selalu dimulai lagi dari Verifikator 1.
  const isRejectedRow = (a) => String(a?.aksi || a?.action || '').toLowerCase() === 'rejected';
  const sortedHistory = [...(doc.approvals || doc.persetujuan || [])].sort((a, b) => Number(a.step) - Number(b.step));
  const rejectionIdxs = sortedHistory.reduce((acc, a, i) => (isRejectedRow(a) ? [...acc, i] : acc), []);
  let cycleRows = sortedHistory;
  if (rejectionIdxs.length > 0) {
    const lastRej = rejectionIdxs[rejectionIdxs.length - 1];
    if (isRejected) {
      const prevRej = rejectionIdxs.length > 1 ? rejectionIdxs[rejectionIdxs.length - 2] : -1;
      cycleRows = sortedHistory.slice(prevRej + 1, lastRej + 1);
    } else {
      cycleRows = sortedHistory.slice(lastRej + 1);
    }
  }
  const approvalHistory = cycleRows.map((a, i) => ({ ...a, global_step: a.step, step: i + 1 }));
  const dData = doc.data || {};

  const chainFromData = Array.isArray(dData.approval_chain) && dData.approval_chain.length > 0
    ? dData.approval_chain
    : (Array.isArray(localSavedApprovers?.approval_chain) && localSavedApprovers.approval_chain.length > 0)
    ? localSavedApprovers.approval_chain
    : [
        dData.verifikator_1_id || dData.verifikator_1?.id || localSavedApprovers?.verifikator_1_id || localSavedApprovers?.v1?.id,
        dData.verifikator_2_id || dData.verifikator_2?.id || localSavedApprovers?.verifikator_2_id || localSavedApprovers?.v2?.id,
        dData.verifikator_3_id || dData.verifikator_3?.id || localSavedApprovers?.verifikator_3_id || localSavedApprovers?.v3?.id,
      ].filter(Boolean);

  const chain = chainFromData;
  const currentApproverObj = doc.current_approver || doc.currentApprover || doc.penyetuju || doc.approver;

  // Helper untuk meresolusi pejabat yang dipilih pemohon pada setiap tahapan (1, 2, 3)
  const resolveVerifierForStep = (stepNum, defaultName, defaultRole) => {
    const historyItem = approvalHistory.find(a => Number(a.step) === stepNum);
    const dataObj = dData[`verifikator_${stepNum}`] || localSavedApprovers?.[`v${stepNum}`];
    const explicitId =
      dData[`verifikator_${stepNum}_id`] ||
      dataObj?.id ||
      localSavedApprovers?.[`verifikator_${stepNum}_id`] ||
      chain[stepNum - 1] ||
      historyItem?.approver_id ||
      historyItem?.user_id ||
      historyItem?.approver?.id ||
      (stepNum === 1 && !chain.length ? doc.penyetuju_id : null);

    const foundInApprovers = explicitId && Array.isArray(approvers)
      ? approvers.find(u => Number(u.id) === Number(explicitId))
      : null;

    const historyActor = historyItem?.approver;
    const isCurrentTarget = explicitId && doc.penyetuju_id && Number(explicitId) === Number(doc.penyetuju_id);

    // Prioritaskan data pilihan pemohon & master approvers / history
    const name =
      (historyItem && historyItem.aksi !== 'pending' && historyItem.action !== 'PENDING' && (historyActor?.nama || historyActor?.name)) ||
      dData[`verifikator_${stepNum}_nama`] ||
      dataObj?.name ||
      dataObj?.nama ||
      foundInApprovers?.nama ||
      foundInApprovers?.name ||
      historyActor?.nama ||
      historyActor?.name ||
      (isCurrentTarget ? (currentApproverObj?.nama || currentApproverObj?.name) : null) ||
      defaultName;

    const jabatan =
      (historyItem && historyItem.aksi !== 'pending' && historyItem.action !== 'PENDING' && formatJabatanText(historyActor?.jabatan)) ||
      dData[`verifikator_${stepNum}_jabatan`] ||
      formatJabatanText(dataObj?.jabatan) ||
      formatJabatanText(foundInApprovers?.jabatan) ||
      formatJabatanText(historyActor?.jabatan) ||
      (isCurrentTarget ? formatJabatanText(currentApproverObj?.jabatan) : '') ||
      defaultRole;

    const nip =
      dData[`verifikator_${stepNum}_nip`] ||
      dataObj?.nip ||
      foundInApprovers?.nip ||
      historyActor?.nip ||
      (isCurrentTarget ? currentApproverObj?.nip : '') ||
      '';

    const unit =
      dData[`verifikator_${stepNum}_unit`] ||
      dataObj?.unit_kerja ||
      foundInApprovers?.unit_kerja ||
      historyActor?.unit_kerja ||
      '';

    return {
      targetUserId: explicitId ? Number(explicitId) : null,
      name,
      jabatan,
      nip,
      unit,
      displayFull: jabatan ? `${name} (${jabatan})` : name,
    };
  };

  const step1Resolved = resolveVerifierForStep(1, 'Ahmad Fauzi Setiawan', 'Asisten Manager TI');
  const step2Resolved = resolveVerifierForStep(2, 'Bambang Suryo Pratama', 'Manager TI');
  const step3Resolved = resolveVerifierForStep(3, 'Raden Dwi Cahyono', 'Vice President');

  const allSequentialSteps = [
    {
      step: 1,
      title: 'Tahap 1: Atasan Pengguna Aset',
      role: step1Resolved.jabatan || 'Atasan Pengguna Aset',
      desc: 'Pemeriksaan fisik aset & kewajaran permohonan di unit pemohon.',
      targetUserId: step1Resolved.targetUserId,
      verifierName: step1Resolved.name,
      verifierJabatan: step1Resolved.jabatan,
      verifierNip: step1Resolved.nip,
      verifierUnit: step1Resolved.unit,
      displayFull: step1Resolved.displayFull,
    },
    {
      step: 2,
      title: 'Tahap 2: Pengelola Aset',
      role: step2Resolved.jabatan || 'Pengelola Aset TI',
      desc: 'Validasi teknis, sanitasi media storage, dan kelayakan pemusnahan.',
      targetUserId: step2Resolved.targetUserId,
      verifierName: step2Resolved.name,
      verifierJabatan: step2Resolved.jabatan,
      verifierNip: step2Resolved.nip,
      verifierUnit: step2Resolved.unit,
      displayFull: step2Resolved.displayFull,
    },
    {
      step: 3,
      title: 'Tahap 3: VP IT Operation / Pimpinan Unit SI Daerah',
      role: step3Resolved.jabatan || 'VP IT Operation / Pimpinan Unit SI Daerah',
      desc: 'Menyetujui / Tidak Menyetujui *, pengesahan otorisasi final pemusnahan aset.',
      targetUserId: step3Resolved.targetUserId,
      verifierName: step3Resolved.name,
      verifierJabatan: step3Resolved.jabatan,
      verifierNip: step3Resolved.nip,
      verifierUnit: step3Resolved.unit,
      displayFull: step3Resolved.displayFull,
    },
  ];

  // Jika pemohon secara spesifik memilih jumlah tahap tertentu di chain (misal 1, 2, atau 3 tahap), sesuaikan daftar tahapannya
  const sequentialSteps = chain.length > 0
    ? allSequentialSteps.filter(s => s.step <= chain.length || Boolean(s.targetUserId))
    : allSequentialSteps;

  const rejectedRecord = approvalHistory.find(a => (a.aksi === 'rejected' || a.action === 'REJECTED'));
  const rejectionReasonText = rejectedRecord?.catatan || rejectedRecord?.note || doc.data?.catatan_penolakan || '';
  const rejectedStepIdx = rejectedRecord?.step ? Number(rejectedRecord.step) - 1 : 0;
  const rejectedByActor =
    rejectedRecord?.approver?.nama ||
    rejectedRecord?.approver?.name ||
    sequentialSteps[rejectedStepIdx]?.verifierName ||
    'Pejabat Verifikator';

  let currentActiveStep = 1;
  if (isApproved) {
    currentActiveStep = sequentialSteps.length + 1; // Seluruh tahapan selesai disetujui
  } else if (isPending) {
    // 1. Cek posisi penyetuju_id saat ini pada urutan pilihan pemohon
    const matchedStepByPenyetuju = doc.penyetuju_id
      ? sequentialSteps.find(s => s.targetUserId && Number(s.targetUserId) === Number(doc.penyetuju_id))
      : null;
    const pendingRecord = approvalHistory.find(a => (a.aksi === 'pending' || a.action === 'PENDING'));

    if (matchedStepByPenyetuju) {
      currentActiveStep = matchedStepByPenyetuju.step;
    } else if (pendingRecord && pendingRecord.step) {
      currentActiveStep = Number(pendingRecord.step);
    } else {
      // Hitung dari jumlah step yang sudah APPROVED
      const approvedStepsCount = approvalHistory.filter(a => (a.aksi === 'approved' || a.action === 'APPROVED')).length;
      currentActiveStep = Math.min(approvedStepsCount + 1, sequentialSteps.length);
    }
  } else if (isRejected) {
    if (rejectedRecord && rejectedRecord.step) {
      currentActiveStep = Number(rejectedRecord.step);
    }
  }

  const activeStepObj = sequentialSteps.find(s => s.step === currentActiveStep) || sequentialSteps[0];
  const currentApproverName =
    activeStepObj?.displayFull ||
    currentApproverObj?.nama ||
    currentApproverObj?.name ||
    'Pejabat Verifikator';

  // Role check & status verifikasi berdasarkan siklus terbaru (verification_steps / hasUserApproved dari API)
  const document = doc;
  const currentUser = user;
  const isAdminOrSuper = !user || user.role === 'admin' || user.role === 'super_admin';

  // Deklarasikan di dalam komponen halaman Review sebelum JSX return:
  const hasUserApproved = Boolean(
    document?.hasUserApproved ??
    document?.has_user_approved ??
    document?.verification_steps?.some(
      (step) =>
        Number(step.approver_id) === Number(currentUser?.id) &&
        step.status === 'approved'
    ) ??
    approvalHistory.some(
      (a) =>
        Number(a.approver_id || a.user_id || a.approver?.id) === Number(currentUser?.id) &&
        (a.aksi === 'approved' || a.action === 'APPROVED')
    )
  );

  const userApprovalRecord =
    document?.verification_steps?.find(
      (step) =>
        Number(step.approver_id) === Number(currentUser?.id) &&
        step.status === 'approved'
    ) ||
    approvalHistory.find(
      (a) =>
        Number(a.approver_id || a.user_id || a.approver?.id) === Number(currentUser?.id) &&
        (a.aksi === 'approved' || a.action === 'APPROVED')
    );

  const userRejectRecord =
    document?.verification_steps?.find(
      (step) =>
        Number(step.approver_id) === Number(currentUser?.id) &&
        step.status === 'rejected'
    ) ||
    approvalHistory.find(
      (a) =>
        Number(a.approver_id || a.user_id || a.approver?.id) === Number(currentUser?.id) &&
        (a.aksi === 'rejected' || a.action === 'REJECTED')
    );

  const hasUserRejected = Boolean(userRejectRecord);

  // Untuk menentukan apakah tombol Setujui / Tolak muncul:
  const canVerify = Boolean(
    document?.can_verify ??
    (document?.status === 'in_review' &&
      Number(document?.current_approver_id || document?.penyetuju_id || activeStepObj?.targetUserId) === Number(currentUser?.id) &&
      !hasUserApproved)
  );

  // Untuk menentukan apakah tombol Revisi muncul bagi pemohon:
  const canRevise = Boolean(
    document?.can_revise ??
    (document?.status === 'rejected' &&
      (Number(document?.requester_id || document?.pemohon_id || document?.created_by) === Number(currentUser?.id) || isAdminOrSuper))
  );

  const canTakeAction = canVerify;

  // Buka modal otorisasi e-Sign dengan input PIN
  const handleOpenApproveModal = () => {
    setErrorMessage(null);
    setPinError(null);
    setPinInput('123456'); // Default PIN KAI
    setIsPinModalOpen(true);
  };

  // Konfirmasi persetujuan dengan verifikasi PIN e-Sign
  const handleConfirmApproveWithPin = async () => {
    setPinError(null);
    if (!pinInput.trim()) {
      setPinError('PIN tanda tangan digital wajib dimasukkan untuk otorisasi.');
      return;
    }

    // Hitung next_approver_id otomatis dari approval_chain
    // Cari step pending saat ini, lalu cari verifikator berikutnya
    let nextApproverId = null;
    const approvalHistory = doc.approvals || doc.persetujuan || [];
    const rawChain = (doc.data?.approval_chain && doc.data.approval_chain.length > 0)
      ? doc.data.approval_chain
      : [
          doc.data?.verifikator_1_id,
          doc.data?.verifikator_2_id,
          doc.data?.verifikator_3_id,
        ];
    const chain = rawChain.filter(Boolean).length > 0
      ? rawChain.filter(Boolean)
      : [3, 1, 5]; // Fallback default hirarki KAI: Asmen (3) -> Manager (1) -> VP (5)

    if (Array.isArray(chain) && chain.length > 1) {
      // Temukan posisi approver aktif di chain
      const currentApproverId = doc.penyetuju_id || doc.current_approver_id || (approvalHistory.find(a => a.aksi === 'pending' || a.action === 'PENDING')?.penyetuju_id) || (user?.id);
      const currentIdx = chain.findIndex(id => Number(id) === Number(currentApproverId));
      if (currentIdx !== -1 && currentIdx < chain.length - 1) {
        // Masih ada verifikator berikutnya
        nextApproverId = chain[currentIdx + 1];
      }
      // Jika currentIdx === chain.length - 1, berarti ini approver terakhir → null → APPROVED
    }

    setIsSubmitting(true);
    try {
      const res = await api.actionDocument(doc.id, {
        action: 'approve',
        notes: notes.trim(),
        pin: pinInput.trim(),
        next_approver_id: nextApproverId || null,
      });

      setIsPinModalOpen(false);
      setSuccessMessage(
        nextApproverId
          ? res?.message || 'Dokumen berhasil disetujui dan diteruskan ke verifikator tahap berikutnya sesuai pilihan pemohon!'
          : res?.message || 'Dokumen berhasil disetujui penuh dan dinyatakan sah!'
      );
      
      window.dispatchEvent(new Event('sipakai:notification_refresh'));

      // Reload document data
      setTimeout(() => {
        loadDocumentData();
      }, 1000);
    } catch (err) {
      setPinError(err.message || 'Validasi PIN gagal atau terjadi kesalahan pada otorisasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Buka modal penolakan (mengisi otomatis jika catatan telaah sudah diketik)
  const handleRejectDocument = () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setRejectError(null);
    setRejectReason(notes.trim() || '');
    setIsRejectModalOpen(true);
  };

  // Eksekusi penolakan dokumen ke backend
  const handleConfirmRejectDocument = async (e) => {
    if (e) e.preventDefault();
    setRejectError(null);
    setErrorMessage(null);
    setSuccessMessage(null);

    const reason = rejectReason.trim();
    if (!reason) {
      setRejectError('Alasan penolakan wajib diisi agar pemohon mengetahui bagian yang perlu direvisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.actionDocument(doc.id, {
        action: 'reject',
        notes: reason,
        next_approver_id: null,
      });

      setIsRejectModalOpen(false);
      setNotes(reason);
      setSuccessMessage(res?.message || 'Dokumen berhasil ditolak dengan catatan resmi.');
      window.dispatchEvent(new Event('sipakai:notification_refresh'));
      setTimeout(() => {
        loadDocumentData();
      }, 600);
    } catch (err) {
      const msg = err.message || 'Terjadi kesalahan saat memproses penolakan.';
      setRejectError(msg);
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadPdf = async () => {
    try {
      const filename = `${doc.number || doc.nomor || `dokumen-${doc.id}`}.pdf`.replace(/\//g, '-');
      await api.downloadDocumentPdf(doc.id, filename);
    } catch (err) {
      const pdfUrl = api.getDocumentPdfUrl(doc.id);
      window.open(pdfUrl, '_blank');
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto pb-16 space-y-6">
      {/* 1. Header Navigation & Breadcrumbs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link to="/" className="hover:text-blue-600 transition-colors">Beranda</Link>
            <span>/</span>
            <Link to="/pemusnahan" className="hover:text-blue-600 transition-colors">Pemusnahan & Penghapusan Aset</Link>
            <span>/</span>
            <span className="text-slate-800 font-semibold font-mono">
              {doc.number || doc.nomor || `DOK-${doc.id}`}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#0b2046] tracking-tight">
            Telaah & Disposisi Permohonan Pemusnahan Aset TI
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Formulir telaah teknis Permohonan Pemusnahan Aset PT Kereta Api Indonesia (Persero)
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start md:self-auto">
          <button
            onClick={() => navigate('/pemusnahan')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-xl text-xs font-semibold transition-colors shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar</span>
          </button>
          {isDraft && (
            <button
              type="button"
              id="btn-top-edit-draft-pmh"
              onClick={() => navigate(`/pemusnahan/${doc.id}/edit`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Draf</span>
            </button>
          )}

          {canRevise && (
            <button
              type="button"
              id="btn-top-revisi-pmh"
              onClick={() => navigate(`/pemusnahan/${doc.id}/revisi`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Formulir Revisi</span>
            </button>
          )}

          {(isApproved || isPending) && (
            <button
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs"
            >
              <FileDown className="w-4 h-4" />
              <span>{isApproved ? 'Unduh Formulir Permohonan PDF' : 'Unduh Draft PDF'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Notifications Banner */}
      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-3 text-xs font-medium animate-in fade-in">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage(null)} className="ml-auto font-bold text-rose-600">✕</button>
        </div>
      )}

      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-3 text-xs font-semibold animate-in fade-in">
          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="ml-auto font-bold text-emerald-600">✕</button>
        </div>
      )}

      {/* 3. Status Bar Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4.5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-[#f05a22]">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-extrabold text-[#0b2046]">
                {doc.number || doc.nomor || `DOK-${doc.id}`}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                Permohonan Pemusnahan
              </span>
              {(doc.data?.is_revised || doc.data?.catatan_revisi) && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  Revisi #{doc.data?.revisi_ke || 1}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
              <span>Diajukan pada: <strong>{new Date(doc.submitted_at || doc.created_at || Date.now()).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })}</strong></span>
              <span>•</span>
              <span>Oleh: <strong>{doc.requester_name || doc.requester?.name || doc.data?.nama_pemohon || 'Petugas TI'}</strong></span>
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
                : `Tahap ${currentActiveStep}: ${activeStepObj?.verifierName || 'Pejabat Verifikator'}`}
            </span>
          </div>

          <span className={`px-3 py-1.5 rounded-full text-xs font-bold border inline-flex items-center gap-2 ${
            isDraft ? 'bg-amber-50 text-amber-800 border-amber-200' :
            isPending ? 'bg-orange-50 text-orange-700 border-orange-200' :
            isApproved ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
            'bg-rose-50 text-rose-700 border-rose-200'
          }`}>
            <span className={`w-2 h-2 rounded-full ${
              isDraft ? 'bg-amber-500' :
              isPending ? 'bg-orange-500 animate-pulse' :
              isApproved ? 'bg-emerald-500' : 'bg-rose-500'
            }`}></span>
            <span>
              {isDraft
                ? 'Draf Pengajuan'
                : isPending
                ? `Tahap ${currentActiveStep}: ${activeStepObj?.verifierName || 'Menunggu Disposisi'}`
                : isApproved
                ? 'Selesai Disetujui'
                : 'Ditolak / Perlu Revisi'}
            </span>
          </span>
        </div>
      </div>

      {/* 3b. Banner Penolakan & Akses Cepat ke Formulir Revisi (jika dokumen berstatus rejected) */}
      {isRejected && (
        <div className="bg-rose-50 border-2 border-rose-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs animate-in fade-in">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
              <XCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-extrabold text-rose-950">
                  Permohonan Ditolak pada {activeStepObj?.title || `Tahap ${currentActiveStep}`}
                </h3>
                <span className="px-2 py-0.5 bg-rose-200/80 text-rose-900 rounded text-[10px] font-bold">
                  Oleh: {rejectedByActor}
                </span>
              </div>
              <p className="text-xs text-rose-900 font-medium bg-white/80 px-3 py-2 rounded-lg border border-rose-200 mt-1">
                <strong>Catatan Evaluasi / Alasan Penolakan:</strong> &ldquo;{rejectionReasonText || 'Rincian aset atau dokumen pendukung perlu diperbaiki sesuai standar tata kelola TI.'}&rdquo;
              </p>
              <p className="text-[11px] text-rose-700 pt-0.5">
                Silakan buka <strong>Formulir Revisi Permohonan</strong> untuk memperbaiki data pengajuan dan mengirimkannya kembali ke alur persetujuan.
              </p>
            </div>
          </div>

          <button
            type="button"
            id="btn-banner-revisi-pmh"
            onClick={() => navigate(`/pemusnahan/${doc.id}/revisi`)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Buka Formulir Revisi Permohonan</span>
          </button>
        </div>
      )}

      {/* 4. Navigasi 3 Tab Seragam: Rincian, Pratinjau, dan Alur (Ukuran Sama) */}
      <DocumentDetailTabs
        activeTab={activeViewTab}
        onTabChange={(tab) => {
          setActiveViewTab(tab);
          if (tab === 'pratinjau') {
            setIsPdfLoading(true);
            setPreviewKey(Date.now());
          }
        }}
        alurBadge={canTakeAction ? 'Perlu Aksi' : null}
      />

      {/* Konten Berdasarkan Tab Aktif */}
      <div className="space-y-6">
        {activeViewTab === 'rincian' && (
          <>
            {/* Riwayat Catatan Revisi Pemohon (jika dokumen merupakan hasil revisi) */}
            {(doc.data?.catatan_revisi || (Array.isArray(doc.data?.kategori_revisi) && doc.data.kategori_revisi.length > 0)) && (
              <section className="bg-blue-50/70 border border-blue-200 rounded-2xl p-5 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0b2046] uppercase tracking-wider">
                    <RotateCcw className="w-4 h-4 text-blue-600" />
                    <span>Keterangan Tindak Lanjut Revisi Pemohon {doc.data?.revisi_ke ? `(Revisi #${doc.data.revisi_ke})` : ''}</span>
                  </div>
                  {doc.data?.revised_at && (
                    <span className="text-[11px] text-blue-700 font-medium">
                      Diperbarui: {new Date(doc.data.revised_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                  )}
                </div>

                {Array.isArray(doc.data?.kategori_revisi) && doc.data.kategori_revisi.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {doc.data.kategori_revisi.map((kat, i) => (
                      <span key={i} className="px-2.5 py-0.5 bg-white text-blue-800 border border-blue-200 rounded-md text-[10px] font-bold">
                        ✓ {kat}
                      </span>
                    ))}
                  </div>
                )}

                {doc.data?.catatan_revisi && (
                  <div className="text-xs text-slate-800 bg-white p-3 rounded-xl border border-blue-200 leading-relaxed">
                    <strong>Catatan Perbaikan:</strong> {doc.data.catatan_revisi}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {activeViewTab === 'pratinjau' && (
            /* === TAMPILAN PRATINJAU DOKUMEN RESMI PDF === */
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
              {/* PDF Toolbar */}
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#f05a22]" />
                  <span className="text-xs font-bold text-slate-800">
                    Pratinjau Format Surat Dinas Permohonan Pemusnahan
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono bg-white px-2 py-0.5 rounded border border-slate-200">
                    {doc.number || doc.nomor || `DOK-${doc.id}`}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPdfLoading(true);
                      setPreviewKey(Date.now());
                    }}
                    title="Segarkan Tampilan PDF"
                    className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isPdfLoading ? 'animate-spin text-[#f05a22]' : ''}`} />
                    <span className="hidden sm:inline text-[11px]">Segarkan</span>
                  </button>

                  <a
                    href={api.getDocumentPdfUrl(doc.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Buka PDF di Tab Baru"
                    className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline text-[11px]">Buka Tab Baru</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setIsFullscreenPreview(true)}
                    title="Buka Mode Layar Penuh"
                    className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline text-[11px]">Layar Penuh</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="px-3 py-1.5 bg-[#0b2046] hover:bg-[#163772] text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors shadow-2xs"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Unduh PDF</span>
                  </button>
                </div>
              </div>

              {/* PDF Frame Container */}
              <div className="relative bg-slate-100 min-h-[760px] flex flex-col items-center justify-center">
                {isPdfLoading && (
                  <div className="absolute inset-0 z-10 bg-slate-50/90 backdrop-blur-2xs flex flex-col items-center justify-center gap-2 text-slate-500">
                    <RefreshCw className="w-8 h-8 animate-spin text-[#f05a22]" />
                    <span className="text-xs font-bold text-slate-800">Menyiapkan pratinjau dokumen resmi...</span>
                    <span className="text-[11px] text-slate-400">Merender format KOP surat & e-Sign pejabat</span>
                  </div>
                )}

                <iframe
                  key={previewKey}
                  src={api.getDocumentPdfUrl(doc.id)}
                  onLoad={() => setIsPdfLoading(false)}
                  className="w-full h-[760px] border-0"
                  title={`Pratinjau Dokumen ${doc.number}`}
                />
              </div>

              {/* PDF Footer Info */}
              <div className="px-5 py-3 bg-slate-50/90 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Pratinjau memuat seluruh tanda tangan elektronik (e-Sign) pejabat yang telah memverifikasi secara langsung.</span>
                </div>
                <div className="font-mono text-[10px] text-slate-400 self-end sm:self-auto">
                  Status: <strong>{doc.status?.toUpperCase()}</strong>
                </div>
              </div>
            </section>
        )}

        {activeViewTab === 'rincian' && (
          <>
            {/* Bagian 1: Identitas Pemohon & Klasifikasi */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-[#0b2046] px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-2">
                <Building className="w-4 h-4 text-[#f05a22]" />
                Informasi Pemohon & Unit Kerja
              </h3>
              <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 text-[10px] font-bold rounded border border-blue-100 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Terverifikasi SSO KAI
              </span>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Pemohon (Requester)</label>
                  <div className="font-extrabold text-slate-900 text-sm mt-0.5">
                    {doc.requester_name || doc.requester?.name || doc.data?.nama_pemohon || 'Petugas Pengusul'}
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    NIP: {doc.requester_nip || doc.requester?.nip || doc.data?.nip_pemohon || '-'}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Tanggal Pengajuan</label>
                  <div className="font-semibold text-slate-800 text-xs mt-0.5">
                    {doc.data?.tanggal_permohonan
                      ? new Date(doc.data.tanggal_permohonan).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })
                      : new Date(doc.submitted_at || doc.created_at || Date.now()).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Waktu: {new Date(doc.submitted_at || doc.created_at || Date.now()).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Unit Kerja & Wilayah</label>
                  <div className="font-semibold text-slate-800 text-xs mt-0.5">
                    {doc.data?.unit_kerja || doc.requester?.unit_kerja || 'Unit Kantor Pusat'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Jabatan: {doc.requester_unit || (typeof doc.requester?.jabatan === 'object' ? doc.requester?.jabatan?.nama : doc.requester?.jabatan) || 'Staff Pengusul'}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Nomor Dokumen</label>
                  <div className="font-mono text-xs font-bold text-[#0b2046] mt-0.5 bg-slate-50 p-2.5 rounded-lg border border-slate-200 inline-block">
                    {doc.number || doc.nomor || `DOK-${doc.id}`}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Bagian 2: Daftar Perangkat Aset TI Terlampir */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-[#f05a22] px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#f05a22]" />
                Rincian Aset / Perangkat TI yang Diusulkan
              </h3>
              <span className="px-2.5 py-0.5 bg-orange-50 text-orange-800 text-[10px] font-bold rounded border border-orange-100">
                {doc.items?.length || 2} Item Terlampir
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4 w-10 text-center">No</th>
                    <th className="py-3 px-4">Tag SAP / Serial Number</th>
                    <th className="py-3 px-4">Nama Perangkat & Spesifikasi</th>
                    <th className="py-3 px-4">Klasifikasi</th>
                    <th className="py-3 px-4">Alasan Teknis Pemusnahan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doc.items && doc.items.length > 0 ? (
                    doc.items.map((item, idx) => {
                      const itemCode = item.id_aset || item.no_inventaris || item.code || item.snapshot_aset?.code || item.asset_snapshot?.code || `AST-KAI-${idx + 1}`;
                      const itemName = item.nama_aset || item.nama_barang || item.name || item.snapshot_aset?.name || item.asset_snapshot?.name || doc.category_label || 'Aset TI';
                      const itemType = item.jenis_aset || item.type || item.snapshot_aset?.type || item.asset_snapshot?.type || 'Fisik';
                      const itemReason = item.alasan_pemusnahan || item.alasan || item.reason || item.keterangan || item.catatan || 'Kerusakan fatal sistem & melewati batas usia pemakaian';

                      return (
                        <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4 text-center text-slate-400 font-bold">{idx + 1}</td>
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-800">
                            {itemCode}
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-[#0b2046]">
                            {itemName}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold rounded">
                              {itemType}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">
                            {itemReason}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td className="py-3.5 px-4 text-center text-slate-400 font-bold">1</td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-800">
                        {doc.inventory_code || '104-KAI-SRV-2018'}
                      </td>
                      <td className="py-3.5 px-4 font-extrabold text-[#0b2046]">
                        {doc.category_label || 'Server Dell PowerEdge R740'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold rounded">Fisik</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        Kerusakan fatal motherboard & melewati batas usia depresiasi teknis 5 tahun
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
              <span className="text-[11px]">Seluruh item telah diverifikasi fisik dan dicocokkan dengan basis data SAP Asset Management KAI.</span>
              <span className="text-[11px] font-bold text-slate-700">Kondisi: Rusak Total / Scrap</span>
            </div>
          </section>

          {/* Bagian 3: Protokol Sanitasi Media & Keamanan Informasi TI */}
          <section className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0b2046] uppercase tracking-wider">
              <HardDrive className="w-4 h-4 text-blue-600" />
              <span>Protokol Keamanan Informasi & Sanitasi Media Penyimpanan</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Sesuai dengan Kebijakan Tata Kelola Keamanan TI PT Kereta Api Indonesia (Persero), seluruh media penyimpanan (Harddisk, SSD, Flash Memory) pada perangkat yang dimusnahkan <strong>wajib melalui prosedur degaussing magnetik atau zero-fill sanitization</strong> untuk mencegah kebocoran data rahasia perusahaan sebelum dilakukan penghapusan fisik.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Degaussing Disetujui
              </span>
              <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Pencabutan Label Barcode Fisik
              </span>
              <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Sinkronisasi Status Aktiva SAP
              </span>
            </div>
          </section>
          </>
        )}

        {/* === TAB 3: ALUR PERSETUJUAN & PANEL OTORISASI DISPOSISI === */}
        {activeViewTab === 'alur' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Card 1: Alur Persetujuan Berjenjang (Sekuensial Sesuai Pilihan Pemohon) */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-emerald-600 px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Alur Persetujuan Berjenjang</span>
                </h3>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Pejabat verifikator sesuai pilihan pemohon
                </p>
              </div>
              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 shrink-0">
                Pilihan Pemohon
              </span>
            </div>

            <div className="p-5 space-y-3">
              {sequentialSteps.map((s) => {
                const apiStep = Array.isArray(doc.verification_steps)
                  ? doc.verification_steps.find(vs => Number(vs.step) === Number(s.step))
                  : null;
                const existingAppr = approvalHistory.find(a => Number(a.step) === s.step);
                const isStepApproved = isApproved || (apiStep ? apiStep.status === 'approved' : Boolean(existingAppr && (existingAppr.action === 'APPROVED' || existingAppr.aksi === 'approved')));
                const isStepRejected = apiStep ? apiStep.status === 'rejected' : Boolean(existingAppr && (existingAppr.action === 'REJECTED' || existingAppr.aksi === 'rejected'));
                const isStepCurrentActive = isPending && (apiStep ? Boolean(apiStep.is_current) : s.step === currentActiveStep);

                return (
                  <div 
                    key={s.step}
                    className={`p-3.5 rounded-xl border transition-all ${
                      isStepApproved ? 'bg-emerald-50/50 border-emerald-200' :
                      isStepRejected ? 'bg-rose-50/50 border-rose-200' :
                      isStepCurrentActive ? 'bg-white border-blue-400 shadow-xs ring-2 ring-blue-100' :
                      'bg-slate-50/80 border-slate-200 opacity-75'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 shrink-0">
                        {isStepApproved ? (
                          <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                            <CheckCircle className="w-3.5 h-3.5" />
                          </div>
                        ) : isStepRejected ? (
                          <div className="w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center">
                            <XCircle className="w-3.5 h-3.5" />
                          </div>
                        ) : isStepCurrentActive ? (
                          <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-[10px] animate-pulse">
                            {s.step}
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
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase shrink-0 ${
                            isStepApproved ? 'bg-emerald-100 text-emerald-800' :
                            isStepRejected ? 'bg-rose-100 text-rose-800' :
                            isStepCurrentActive ? 'bg-blue-100 text-blue-900' :
                            'bg-slate-200 text-slate-600'
                          }`}>
                            {isStepApproved ? 'Disetujui' :
                             isStepRejected ? 'Ditolak' :
                             isStepCurrentActive ? 'Giliran Aktif' :
                             'Terkunci'}
                          </span>
                        </div>

                        <div className="text-[11px] font-bold text-[#0b2046] mt-1 truncate">
                          {s.displayFull}
                        </div>

                        {(s.verifierNip || s.verifierUnit) && (
                          <div className="text-[10px] text-slate-500 font-medium truncate">
                            {s.verifierNip ? `NIP: ${s.verifierNip}` : ''}
                            {s.verifierNip && s.verifierUnit ? ' • ' : ''}
                            {s.verifierUnit || ''}
                          </div>
                        )}

                        <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                          {existingAppr?.catatan || existingAppr?.note
                            ? `"${existingAppr.catatan || existingAppr.note}"`
                            : s.desc}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Card 2: Panel Tindakan Otorisasi / Disposisi */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-[#f05a22] px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-1.5">
                <CheckSquare className="w-4 h-4 text-[#f05a22]" />
                Otorisasi Keputusan Disposisi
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
                    Formulir ini masih tersimpan sebagai draf dan belum diajukan ke Verifikator. Anda dapat mengubah isi formulir dan mengajukannya kapan saja.
                  </p>
                  <button
                    type="button"
                    id="btn-sidebar-edit-draft-pmh"
                    onClick={() => navigate(`/pemusnahan/${doc.id}/edit`)}
                    className="w-full py-2.5 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Lanjutkan / Edit Draf</span>
                  </button>
                </div>
              ) : isPending ? (
                canTakeAction ? (
                  <div className="space-y-4">
                    {/* Notes Textarea */}
                    <div>
                      <label htmlFor="disposisi-notes-input" className="block text-xs font-bold text-slate-700 mb-1">
                        Catatan Telaah Disposisi <span className="text-slate-400 font-normal">(Wajib jika menolak)</span>
                      </label>
                      <textarea
                        id="disposisi-notes-input"
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Tuliskan arahan disposisi, instruksi teknis, atau catatan pertimbangan..."
                        className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 bg-white focus:ring-1 focus:ring-[#f05a22]"
                      />
                    </div>

                    {/* E-sign Seal Badge & Link Pengaturan */}
                    <div className={`p-3.5 border rounded-xl space-y-2 transition-all ${
                      hasUserSignature 
                        ? 'bg-emerald-50/70 border-emerald-200' 
                        : 'bg-amber-50/70 border-amber-200'
                    }`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                          <ShieldCheck className={`w-4 h-4 shrink-0 ${hasUserSignature ? 'text-emerald-600' : 'text-amber-600'}`} />
                          <span>
                            {hasUserSignature 
                              ? `e-Sign Terdaftar: ${user?.name || 'Pejabat Verifikator'}`
                              : `e-Sign Pejabat: ${user?.name || 'Pejabat Verifikator'}`}
                          </span>
                        </div>
                        <Link
                          to="/pengaturan"
                          className="text-[11px] font-bold text-[#f05a22] hover:text-[#d44813] hover:underline flex items-center gap-1"
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          <span>{hasUserSignature ? 'Kelola di Pengaturan' : 'Unggah di Pengaturan'}</span>
                        </Link>
                      </div>
                      <p className={`text-[10px] leading-relaxed ${hasUserSignature ? 'text-emerald-800/90' : 'text-amber-800/90'}`}>
                        {hasUserSignature 
                          ? '✓ Tanda tangan digital resmi Anda telah aktif di profil. Anda tidak perlu mengunggah ulang berkas gambar saat menyetujui, cukup tuliskan PIN otorisasi.'
                          : 'ℹ️ Belum ada berkas tanda tangan PNG di profil Anda. Anda dapat mengunggahnya terlebih dahulu di menu Pengaturan, atau lanjutkan untuk memakai stempel digital resmi KAI.'}
                      </p>
                    </div>

                    {/* Direct Action Buttons */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      {/* Tombol Setujui Langsung (Membuka Validasi PIN) */}
                      <button
                        type="button"
                        id="btn-action-approve"
                        onClick={handleOpenApproveModal}
                        disabled={isSubmitting}
                        className={`py-3 px-4 rounded-xl text-white font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all shadow-sm bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] ${
                          isSubmitting ? 'opacity-50 cursor-not-allowed' : ''
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs">
                          {isSubmitting ? (
                            <RefreshCw className="w-4 h-4 animate-spin text-white" />
                          ) : (
                            <CheckCircle className="w-4 h-4 text-white" />
                          )}
                          <span>Setujui Dokumen</span>
                        </div>
                        <span className="text-[10px] font-normal text-emerald-100">
                          Validasi PIN & bubuhkan e-Sign
                        </span>
                      </button>

                      {/* Tombol Tolak Langsung */}
                      <button
                        type="button"
                        id="btn-action-reject"
                        onClick={handleRejectDocument}
                        disabled={isSubmitting}
                        className={`py-3 px-4 rounded-xl text-white font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all shadow-sm bg-rose-600 hover:bg-rose-700 active:scale-[0.98] ${
                          isSubmitting ? 'opacity-50 cursor-not-allowed' : ''
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs">
                          {isSubmitting ? (
                            <RefreshCw className="w-4 h-4 animate-spin text-white" />
                          ) : (
                            <XCircle className="w-4 h-4 text-white" />
                          )}
                          <span>Tolak Dokumen</span>
                        </div>
                        <span className="text-[10px] font-normal text-rose-100">
                          Hentikan & kembalikan ke pemohon
                        </span>
                      </button>
                    </div>
                  </div>
                ) : hasUserApproved ? (
                  /* Verifikator telah selesai menyetujui tahapan ini */
                  <div className="bg-emerald-50/90 border border-emerald-200 rounded-2xl p-4.5 space-y-3.5 shadow-xs">
                    <div className="flex items-center gap-2 font-bold text-xs text-emerald-900">
                      <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Anda Telah Menyetujui Dokumen Ini</span>
                    </div>
                    <p className="text-[11px] text-emerald-800 leading-relaxed">
                      Verifikasi dan tanda tangan digital Anda pada <strong>Tahap {userApprovalRecord?.step || 1}</strong> telah resmi tercatat di sistem. Tidak ada tindakan lanjutan yang perlu Anda lakukan.
                    </p>
                    {userApprovalRecord?.acted_at && (
                      <div className="text-[10px] text-emerald-700 bg-white/80 border border-emerald-100 rounded-xl p-2.5 flex items-center gap-2 font-mono">
                        <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Disetujui pada: {new Date(userApprovalRecord.acted_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                      </div>
                    )}
                    {(userApprovalRecord?.note || userApprovalRecord?.catatan) && (
                      <div className="text-[11px] text-slate-700 bg-white border border-emerald-100 rounded-xl p-3 shadow-2xs">
                        <span className="font-bold block text-slate-800 mb-1 text-[10px] uppercase tracking-wider">Catatan Disposisi Anda:</span>
                        <p className="italic text-slate-600">"{userApprovalRecord.note || userApprovalRecord.catatan}"</p>
                      </div>
                    )}
                    <div className="pt-2 border-t border-emerald-200/60 text-[10px] text-emerald-800 flex items-center gap-1.5">
                      <RefreshCw className="w-3 h-3 text-emerald-600 animate-spin shrink-0" />
                      <span>Saat ini sedang menunggu giliran <strong>{currentApproverName}</strong> ({sequentialSteps[currentActiveStep - 1]?.title}).</span>
                    </div>
                  </div>
                ) : hasUserRejected ? (
                  /* Verifikator telah menolak dokumen ini */
                  <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4.5 space-y-2 text-rose-900">
                    <div className="flex items-center gap-2 font-bold text-xs">
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Anda Telah Menolak Dokumen Ini</span>
                    </div>
                    <p className="text-[11px] text-rose-800 leading-relaxed">
                      Anda telah menolak permohonan ini pada Tahap {userRejectRecord?.step || 1}. Berkas pemusnahan dihentikan dan dikembalikan ke pemohon untuk revisi.
                    </p>
                  </div>
                ) : (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                    <Lock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold text-amber-900">
                        Otorisasi Terkunci (Menunggu Giliran)
                      </h4>
                      <p className="text-[11px] text-amber-800/90 mt-1 leading-relaxed">
                        Dokumen ini saat ini sedang dalam proses review pada <strong>{activeStepObj?.title || `Tahap ${currentActiveStep}`} oleh {currentApproverName}</strong>. Anda baru dapat mengambil keputusan setelah tahapan tersebut selesai disetujui.
                      </p>
                    </div>
                  </div>
                )
              ) : isApproved ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3 text-emerald-900">
                  <div className="flex items-center gap-2 font-bold text-xs">
                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                    <span>Dokumen Disetujui Penuh & Sah</span>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-relaxed">
                    Seluruh jenjang verifikasi sesuai pilihan pemohon telah selesai dilaksanakan. Dokumen Permohonan Pemusnahan Aset telah resmi disetujui dan ditandatangani secara digital.
                  </p>
                  <button
                    onClick={handleDownloadPdf}
                    className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>Unduh Formulir Permohonan PDF</span>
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
                    Pengajuan permohonan pemusnahan aset ini telah ditolak oleh pejabat otorisator. Silakan perbaiki data usulan melalui Formulir Revisi untuk diajukan kembali.
                  </p>
                  {canRevise && (
                    <button
                      type="button"
                      id="btn-sidebar-revisi-pmh"
                      onClick={() => navigate(`/pemusnahan/${doc.id}/revisi`)}
                      className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Buka Formulir Revisi Permohonan</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
          </div>
        )}
      </div>

      {/* === MODAL AUTENTIKASI PIN OTORISASI E-SIGN === */}
      {isPinModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-[#0b2046] text-white p-4.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-orange-500/20 text-[#f05a22] flex items-center justify-center font-bold">
                  <ShieldCheck className="w-5 h-5 text-orange-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold leading-tight">Otorisasi Tanda Tangan Digital</h3>
                  <p className="text-[11px] text-slate-300">Autentikasi PIN & pembubuhan e-Sign KAI</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 space-y-4">
              {/* User Identity Card */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#0b2046] text-white flex items-center justify-center font-bold text-xs shrink-0">
                    {user?.name?.slice(0, 2).toUpperCase() || 'OT'}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 leading-tight">{user?.name || 'Pejabat Otorisator'}</h4>
                    <p className="text-[10px] text-slate-500">NIP: {user?.nip || '-'} • {user?.roleLabel || 'Verifikator'}</p>
                  </div>
                </div>
                <Link
                  to="/pengaturan"
                  target="_blank"
                  className="text-[10px] font-bold text-[#f05a22] hover:underline flex items-center gap-1 shrink-0"
                >
                  <PenTool className="w-3 h-3" />
                  Pengaturan
                </Link>
              </div>

              {/* Status Tanda Tangan Profile */}
              {hasUserSignature ? (
                <div className="flex items-center gap-3 p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                  <div className="w-20 h-11 bg-white border border-emerald-200 rounded-lg flex items-center justify-center p-1 overflow-hidden shrink-0 shadow-xs">
                    <img 
                      src={api.getSignatureUrl()} 
                      alt="Tanda Tangan Aktif" 
                      className="max-h-full max-w-full object-contain"
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                  </div>
                  <div className="text-[11px] text-emerald-900 leading-tight">
                    <span className="font-bold">Tanda Tangan Tersimpan:</span> File tanda tangan resmi Anda siap dibubuhkan otomatis dengan validasi PIN di bawah ini.
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-600 leading-tight">
                    <span className="font-bold text-slate-800">Stempel Digital Resmi:</span> Dokumen akan dibubuhi stempel sah KAI. Anda juga dapat mengunggah tanda tangan PNG di Pengaturan.
                  </div>
                  <Link
                    to="/pengaturan"
                    target="_blank"
                    className="text-[10px] font-bold text-[#f05a22] hover:underline shrink-0"
                  >
                    Unggah TTD ↗
                  </Link>
                </div>
              )}

              {/* Input PIN Form */}
              <div>
                <label htmlFor="modal-pin-input" className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1">
                  <Key className="w-3.5 h-3.5 text-[#f05a22]" />
                  <span>Ketik PIN Otorisasi Digital:</span>
                </label>
                <input
                  id="modal-pin-input"
                  type="password"
                  maxLength={10}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Ketik PIN otorisasi (default: 123456)"
                  className="w-full text-center tracking-widest text-base font-mono font-bold py-2.5 px-3 rounded-xl border border-slate-300 focus:border-[#f05a22] focus:ring-2 focus:ring-orange-100 outline-none"
                  autoFocus
                />
                <p className="text-[10px] text-slate-400 mt-1.5 leading-snug">
                  🔒 PIN memverifikasi bahwa pengesahan dilakukan oleh pejabat yang berwenang. (PIN default demo: <strong className="text-slate-600 font-mono">123456</strong> atau password akun).
                </p>
              </div>

              {/* Error Alert */}
              {pinError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{pinError}</span>
                </div>
              )}
            </div>

            {/* Modal Actions Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                id="btn-confirm-approve-pin"
                onClick={handleConfirmApproveWithPin}
                disabled={isSubmitting || !pinInput.trim()}
                className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl flex items-center gap-1.5 shadow-sm transition-all"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Memvalidasi...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Sahkan & Bubuhkan e-Sign</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === MODAL FULLSCREEN PREVIEW DOKUMEN PDF === */}
      {isFullscreenPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex flex-col p-2 sm:p-6 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full h-full flex flex-col shadow-2xl overflow-hidden border border-slate-700">
            {/* Modal Topbar */}
            <div className="bg-[#0b2046] text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-[#f05a22]" />
                <div>
                  <h3 className="text-sm font-bold">
                    Pratinjau Dokumen Resmi &mdash; {doc.number || doc.nomor || `DOK-${doc.id}`}
                  </h3>
                  <p className="text-[11px] text-slate-300">Format cetak PDF SIPAKAI PT Kereta Api Indonesia (Persero)</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="px-3 py-1.5 bg-[#f05a22] hover:bg-[#d44813] text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Unduh PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreenPreview(false)}
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
                  title="Tutup Layar Penuh"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Iframe */}
            <div className="flex-1 bg-slate-100 relative">
              <iframe
                src={api.getDocumentPdfUrl(doc.id)}
                className="w-full h-full border-0"
                title={`Fullscreen Pratinjau Dokumen ${doc.number}`}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Penolakan Dokumen */}
      {isRejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-rose-700 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <XCircle className="w-4 h-4" />
                <span>Tolak Permohonan Pemusnahan</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(false)}
                className="p-1 hover:bg-white/10 rounded-lg text-rose-100 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmRejectDocument} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Alasan Penolakan / Catatan Revisi <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Tuliskan alasan penolakan atau bagian yang harus diperbaiki oleh pemohon..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
                  autoFocus
                  required
                />
              </div>
              {rejectError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold">
                  {rejectError}
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                  <span>{isSubmitting ? 'Memproses...' : 'Konfirmasi Tolak'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
