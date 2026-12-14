import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  FileCheck2,
  ArrowLeft,
  CheckCircle,
  CheckCircle2,
  XCircle,
  CheckSquare,
  Clock,
  Download,
  FileDown,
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
  FileText,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { api, extractDocumentItem } from '../services/api';
import SignatureSelector from '../components/SignatureSelector';
import DocumentRevisionSection from '../components/DocumentRevisionSection';
import DocumentDetailTabs from '../components/DocumentDetailTabs';

export default function BaPemusnahanPreviewPage({ user, onDocumentUpdated }) {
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

  // Backend Preview PDF Blob State (Dihasilkan on-the-fly tanpa tersimpan di database)
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfError, setPdfError] = useState(null);
  const iframeRef = useRef(null);

  // Modal Signing & Reject States
  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [notesInput, setNotesInput] = useState('');
  const [pinInput, setPinInput] = useState('123456');
  const [isSigning, setIsSigning] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [signError, setSignError] = useState(null);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState(null);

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

  // Sample fallback if doc not found
  const sampleDocFallback = {
    id: 101,
    number: 'BA-PMS/TI/DAOP1/10-2026/0014',
    type: 'dsp02',
    data: {
      nomor_referensi: '0001/01/2026',
      business_area: 'B060',
      tanggal_pelaksanaan: '2026-10-21',
      waktu_pelaksanaan: '10:30',
      lokasi: 'Workshop TI Balai Yasa Manggarai',
      konfirmasi_backup: true,
      verifikator_1_id: null,
      verifikator_2_id: null,
      verifikator_3_id: null,
      verifikator_4_id: null,
    },
    items: [
      {
        nama_aset: 'Hard Disk Enterprise SAS 600GB (15k RPM)',
        jenis_aset: 'Penyimpanan (Storage)',
        id_aset: 'AST-TI-2018-0912',
        jumlah: 8,
        satuan: 'Unit',
        metode_pemusnahan: 'Degaussing magnetik',
        keterangan: 'Degaussed magnetik & piringan hancur shredder',
      },
      {
        nama_aset: 'Server Rak Dell PowerEdge R730',
        jenis_aset: 'Perangkat Keras (Hardware)',
        id_aset: 'AST-TI-2017-0419',
        jumlah: 2,
        satuan: 'Unit',
        metode_pemusnahan: 'Penghancuran fisik',
        keterangan: 'Mainboard dipatahkan, casing dipotong scrap afval',
      },
      {
        nama_aset: 'Switch Core Cisco Catalyst 3750G 48-Port',
        jenis_aset: 'Jaringan (Network)',
        id_aset: 'AST-TI-2016-0128',
        jumlah: 2,
        satuan: 'Unit',
        metode_pemusnahan: 'Penghancuran fisik',
        keterangan: 'Port fisik & PCB internal dihancurkan',
      }
    ],
    status: 'draft',
    status_label: 'Draf Berita Acara',
  };

  // Generate PDF langsung dari backend via api.previewPdf (POST /api/documents/preview-pdf)
  // Menghasilkan dokumen resmi tanpa menyimpan ke database
  const generateBackendPdfPreview = async (documentData) => {
    setIsGeneratingPdf(true);
    setPdfError(null);

    const d = documentData.data || {};
    const payload = {
      type: 'dsp02',
      data: {
        nomor_referensi: d.nomor_referensi || d.nomor_dsp01 || documentData.ref_number || documentData.number || '0001/01/2026',
        business_area: d.business_area || 'B060',
        tanggal_pelaksanaan: d.tanggal_pelaksanaan || documentData.tanggal_pelaksanaan || new Date().toISOString().split('T')[0],
        waktu_pelaksanaan: d.waktu_pelaksanaan || documentData.waktu_pelaksanaan || '10:00',
        lokasi: d.lokasi || documentData.lokasi || 'Workshop TI Balai Yasa Manggarai',
        konfirmasi_backup: d.konfirmasi_backup ?? true,
        verifikator_1_id: d.verifikator_1_id ? Number(d.verifikator_1_id) : null,
        verifikator_2_id: d.verifikator_2_id ? Number(d.verifikator_2_id) : null,
        verifikator_3_id: d.verifikator_3_id ? Number(d.verifikator_3_id) : null,
        verifikator_4_id: d.verifikator_4_id ? Number(d.verifikator_4_id) : null,
      },
      items: (documentData.items && documentData.items.length > 0) ? documentData.items.map(it => ({
        nama_aset: it.nama_aset || it.nama,
        jenis_aset: it.jenis_aset || it.kategori || 'Perangkat Keras',
        id_aset: it.id_aset || it.no_inventaris || '-',
        jumlah: Number(it.jumlah) || 1,
        satuan: it.satuan || 'Unit',
        metode_pemusnahan: it.metode_pemusnahan || 'Penghancuran fisik',
        keterangan: it.keterangan || it.hasil_pemusnahan || 'Dimusnahkan',
      })) : (d.items || []).map(it => ({
        nama_aset: it.nama_aset || it.nama,
        jenis_aset: it.jenis_aset || it.kategori || 'Perangkat Keras',
        id_aset: it.id_aset || it.no_inventaris || '-',
        jumlah: Number(it.jumlah) || 1,
        satuan: it.satuan || 'Unit',
        metode_pemusnahan: it.metode_pemusnahan || 'Penghancuran fisik',
        keterangan: it.keterangan || it.hasil_pemusnahan || 'Dimusnahkan',
      })),
    };

    try {
      if (pdfBlobUrl) {
        URL.revokeObjectURL(pdfBlobUrl);
        setPdfBlobUrl(null);
      }

      let blob = null;
      // Jika dokumen sudah ada di database, ambil PDF resmi langsung dari endpoint GET /documents/{id}/pdf
      // agar seluruh stempel TTE yang sudah disetujui (Approver 1..4) otomatis tertempel di file PDF
      if (documentData?.id && !isNaN(Number(documentData.id))) {
        try {
          blob = await api.getDocumentPdfBlob(documentData.id);
        } catch (fetchErr) {
          console.warn('Gagal memuat PDF dokumen tersimpan, mencoba endpoint draf preview-pdf:', fetchErr);
        }
      }

      // Fallback jika dokumen baru draf belum tersimpan atau gagal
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

      // 2. Fetch document directly from backend API
      const res = await api.getDocument(id);
      const foundDoc = extractDocumentItem(res);
      if (!foundDoc) {
        setErrorMessage('Dokumen Berita Acara Pemusnahan tidak ditemukan di server.');
        return;
      }

      setDoc(foundDoc);

      // 3. Generate on-the-fly PDF preview via backend function
      await generateBackendPdfPreview(foundDoc);

      // Auto print check
      if (new URLSearchParams(location.search).get('print') === 'true') {
        setTimeout(() => handlePrintPdf(), 800);
      }
    } catch (e) {
      setErrorMessage(e?.message || 'Gagal memuat dokumen Berita Acara Pemusnahan dari server.');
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
  }, [id, location.search]);

  // Handle Download PDF Blob
  const handleDownloadPdf = () => {
    if (!pdfBlobUrl) return;
    const a = document.createElement('a');
    a.href = pdfBlobUrl;
    a.download = `BAP-DSP02-${(doc?.number || 'Dokumen-Draft').replace(/[/\\?%*:|"<>]/g, '-')}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Handle Print via Iframe
  const handlePrintPdf = () => {
    if (iframeRef.current) {
      try {
        iframeRef.current.contentWindow.print();
      } catch (e) {
        window.print();
      }
    } else {
      window.print();
    }
  };

  // Canvas Handlers
  const startDrawing = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX || e.touches?.[0]?.clientX) - rect.left;
    const y = (e.clientY || e.touches?.[0]?.clientY) - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#003580';
    isDrawingRef.current = true;
    setHasDrawnSignature(true);
  };

  const draw = (e) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX || e.touches?.[0]?.clientX) - rect.left;
    const y = (e.clientY || e.touches?.[0]?.clientY) - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    isDrawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawnSignature(false);
  };

  // Handle Signing Execution (Calling Backend API workflow action)
  // Handle Signing Execution (Calling Backend API workflow action)
  const handleExecuteSign = async () => {
    if (!pinInput || pinInput.length < 6) {
      setSignError('Masukkan 6-digit PIN KAI Pass Anda.');
      return;
    }

    // Validasi ketat tanda tangan tidak boleh kosong sesuai opsi yang dipilih
    if (signatureMode === 'draw') {
      if (!hasDrawnSignature) {
        setSignError('Silakan goreskan tanda tangan pada bidang kanvas terlebih dahulu. Tanda tangan tidak boleh kosong.');
        return;
      }
    } else if (signatureMode === 'upload') {
      if (!selectedSignatureFile) {
        setSignError('Silakan pilih berkas gambar tanda tangan (PNG/JPG) terlebih dahulu. Tanda tangan tidak boleh kosong.');
        return;
      }
    } else if (signatureMode === 'saved') {
      if (!hasServerSignature) {
        setSignError('Akun Anda belum memiliki tanda tangan tersimpan. Silakan pilih opsi Goresan Langsung atau Upload Gambar.');
        return;
      }
    }

    setIsSigning(true);
    setSignError(null);

    try {
      // 1. Sinkronisasi berkas tanda tangan baru (goresan kanvas atau berkas unggahan) ke backend
      if (signatureMode === 'draw' && hasDrawnSignature && canvasRef.current) {
        const blob = await new Promise((resolve) => {
          canvasRef.current.toBlob(resolve, 'image/png');
        });
        if (blob) {
          const formData = new FormData();
          formData.append('signature', blob, 'signature_draw.png');
          formData.append('signature_type', 'basah');
          formData.append('pin', pinInput.trim());
          await api.uploadSignature(formData);
          setHasServerSignature(true);
          setServerSignatureUrl(api.getSignatureUrl(true));
        }
      } else if (signatureMode === 'upload' && selectedSignatureFile) {
        const formData = new FormData();
        formData.append('signature', selectedSignatureFile);
        formData.append('signature_type', 'basah');
        formData.append('pin', pinInput.trim());
        await api.uploadSignature(formData);
        setHasServerSignature(true);
        setServerSignatureUrl(api.getSignatureUrl(true));
      }

      // 2. Eksekusi aksi workflow approval di backend
      const res = await api.actionDocument(doc.id, {
        action: 'approve',
        notes: notesInput.trim() || 'Disetujui dan ditandatangani secara elektronik (BSrE).',
        pin: pinInput.trim(),
        next_approver_id: null, // Backend auto-forwards according to approval_chain
      });

      setIsSignModalOpen(false);
      setSuccessMessage(res?.message || 'Tanda Tangan Elektronik berhasil dibubuhkan secara sah dan dokumen dialirkan ke tahapan berikutnya!');
      setTimeout(() => setSuccessMessage(null), 5000);

      // 3. Muat ulang data dokumen dan hasil cetak PDF ber-TTD resmi terbaru
      await loadData();

      if (onDocumentUpdated) onDocumentUpdated();
    } catch (err) {
      console.error('Gagal memproses tanda tangan ke backend:', err);
      setSignError(err.message || 'Validasi tanda tangan gagal atau bukan giliran otorisasi Anda.');
    } finally {
      setIsSigning(false);
    }
  };

  // Buka modal penolakan Berita Acara
  const handleRejectDocument = () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setRejectError(null);
    setRejectReason(notesInput.trim() || '');
    setIsRejectModalOpen(true);
  };

  // Eksekusi penolakan Berita Acara ke backend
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

    setIsRejecting(true);
    try {
      const res = await api.actionDocument(doc.id, {
        action: 'reject',
        notes: reason,
        next_approver_id: null,
      });
      setIsRejectModalOpen(false);
      setNotesInput(reason);
      setSuccessMessage(res?.message || 'Berita Acara berhasil ditolak dengan catatan resmi.');
      window.dispatchEvent(new Event('sipakai:notification_refresh'));
      await loadData();
      if (onDocumentUpdated) onDocumentUpdated();
    } catch (err) {
      const msg = err.message || 'Terjadi kesalahan saat memproses penolakan.';
      setRejectError(msg);
      setErrorMessage(msg);
    } finally {
      setIsRejecting(false);
    }
  };

  if (loading || !doc) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-[#003580] mb-2" />
        <p className="text-xs font-semibold">Menghasilkan Pratinjau Dokumen PDF dari backend...</p>
      </div>
    );
  }

  // Extract backend fields
  const data = doc.data || {};
  const rawStatus = (doc.status || data.status || 'draft').toLowerCase();
  const isApproved = rawStatus === 'approved' || rawStatus === 'signed' || rawStatus === 'selesai';
  const isRejected = rawStatus === 'rejected' || rawStatus.includes('tolak');
  const isPending = !isApproved && !isRejected && (rawStatus === 'in_review' || rawStatus === 'pending' || rawStatus.includes('menunggu'));
  const isDraft = !isApproved && !isPending && !isRejected;

  // Resolve 4 verifikator users from backend
  const v1User = apiUsers.find(u => Number(u.id) === Number(data.verifikator_1_id)) || doc.requester || data.pelaksana || { name: 'Ahmad Fauzi Setiawan', nip: '54892' };
  const v2User = apiUsers.find(u => Number(u.id) === Number(data.verifikator_2_id)) || data.saksi_1 || { name: 'Pengelola Aset TI', nip: '41920' };
  const v3User = apiUsers.find(u => Number(u.id) === Number(data.verifikator_3_id)) || data.saksi_2 || { name: 'Atasan Pengguna Aset', nip: '62104' };
  const v4User = apiUsers.find(u => Number(u.id) === Number(data.verifikator_4_id)) || data.penanggung_jawab || { name: 'Ir. Bambang Suryo Pratama, M.T.', nip: '48901' };

  // Approval chain & active approver validation
  const document = doc;
  const currentUser = user;
  const currentApproverId = doc.current_approver_id || doc.penyetuju_id;
  const isCurrentApprover = Boolean(user?.id && currentApproverId && Number(user.id) === Number(currentApproverId));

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

  const canAct = canVerify;

  const chain = doc.data?.approval_chain || [
    doc.data?.verifikator_1_id,
    doc.data?.verifikator_2_id,
    doc.data?.verifikator_3_id,
    doc.data?.verifikator_4_id,
  ].filter(Boolean);

  const currentStepIndex = chain.findIndex(id => Number(id) === Number(currentApproverId));
  const currentStepNumber = currentStepIndex !== -1 ? currentStepIndex + 1 : 1;
  const currentApproverUser = apiUsers.find(u => Number(u.id) === Number(currentApproverId));
  const rawApprovalsList = [...(doc.approvals || doc.persetujuan || [])].sort((a, b) => Number(a.step) - Number(b.step));
  const lastRejectIdx = rawApprovalsList.reduce(
    (acc, a, idx) => (String(a?.aksi || a?.action || '').toLowerCase() === 'rejected' ? idx : acc),
    -1
  );
  const approvalsList = !isRejected && lastRejectIdx !== -1 ? rawApprovalsList.slice(lastRejectIdx + 1) : rawApprovalsList;

  const getStepStatus = (vUser, stepIdx) => {
    if (!vUser?.id) return { isSigned: false, isCurrent: false, label: 'Belum Ditentukan' };
    const apiStep = Array.isArray(doc.verification_steps)
      ? doc.verification_steps.find(vs => Number(vs.step) === stepIdx + 1 || Number(vs.approver_id) === Number(vUser.id))
      : null;
    const isSigned = isApproved || (apiStep ? apiStep.status === 'approved' : approvalsList.some(a => 
      Number(a.approver_id || a.user_id) === Number(vUser.id) && 
      (a.action === 'approved' || a.action === 'APPROVED' || a.aksi === 'approved')
    ));
    if (isSigned) return { isSigned: true, isCurrent: false, label: 'TTE Selesai (Sah)' };
    if (isPending && (apiStep ? Boolean(apiStep.is_current) : Number(currentApproverId) === Number(vUser.id))) {
      return { isSigned: false, isCurrent: true, label: isCurrentApprover ? 'Giliran Anda (Aktif)' : 'Sedang Diproses' };
    }
    return { isSigned: false, isCurrent: false, label: 'Antrean Tahap ' + (stepIdx + 1) };
  };

  const formatJabatan = (jab) => {
    if (!jab) return '';
    if (typeof jab === 'string') return jab;
    return jab.nama || jab.name || '';
  };

  const baItems = (doc.items && doc.items.length > 0) ? doc.items : (data.items || []);
  const mergedRefs = Array.isArray(data.merged_references) ? data.merged_references : [];
  const baDocNumber = doc.number || doc.nomor || `BAP-${doc.id}`;
  const baRefLabel =
    mergedRefs.length > 0
      ? mergedRefs.join(', ')
      : data.nomor_referensi || data.nomor_dsp01 || doc.ref_number || '-';

  const baSequentialSteps = [
    {
      step: 1,
      title: 'Tahap 1: Tim Pemusnahan / Admin',
      userObj: v1User,
      defaultRole: 'Tim Pelaksana Pemusnahan',
      desc: 'Pelaksanaan pemusnahan fisik aset TI dan pengajuan berita acara.',
    },
    {
      step: 2,
      title: 'Tahap 2: Pengelola Aset',
      userObj: v2User,
      defaultRole: 'Pengelola Aset TI',
      desc: 'Verifikasi kecocokan inventaris, metode pemusnahan, dan sanitasi media.',
    },
    {
      step: 3,
      title: 'Tahap 3: Atasan Pengguna Aset',
      userObj: v3User,
      defaultRole: 'Atasan Pengguna Aset',
      desc: 'Validasi saksi atasan unit pemilik aset yang dimusnahkan.',
    },
    {
      step: 4,
      title: 'Tahap 4: VP IT Operation',
      userObj: v4User,
      defaultRole: 'VP IT Operation / Pimpinan Unit',
      desc: 'Pengesahan otorisasi final Berita Acara Pemusnahan Aset TI.',
    },
  ];

  const userApprovalRecord =
    doc.verification_steps?.find(
      (step) => Number(step.approver_id) === Number(currentUser?.id) && step.status === 'approved'
    ) ||
    approvalsList.find(
      (a) =>
        Number(a.approver_id || a.user_id || a.approver?.id) === Number(currentUser?.id) &&
        (a.aksi === 'approved' || a.action === 'APPROVED' || a.action === 'approved')
    );

  const rejectedRecord = rawApprovalsList.find(
    (a) => String(a.aksi || a.action || '').toLowerCase() === 'rejected'
  );
  const rejectionReasonText =
    rejectedRecord?.catatan || rejectedRecord?.note || data.catatan_penolakan || doc.rejection_note || '';
  const activeStepInfo = baSequentialSteps[currentStepNumber - 1] || baSequentialSteps[0];
  const currentApproverDisplayName =
    currentApproverUser?.nama || currentApproverUser?.name || activeStepInfo?.userObj?.nama || activeStepInfo?.userObj?.name || 'Pejabat Verifikator';

  return (
    <div className="w-full max-w-7xl mx-auto pb-16 space-y-6">
      {/* 1. Header Navigation & Breadcrumbs (Seragam dengan Permohonan Pemusnahan) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link to="/" className="hover:text-blue-600 transition-colors">Beranda</Link>
            <span>/</span>
            <Link to="/berita-acara-pemusnahan" className="hover:text-blue-600 transition-colors">
              Berita Acara Pemusnahan
            </Link>
            <span>/</span>
            <span className="text-slate-800 font-semibold font-mono">{baDocNumber}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#0b2046] tracking-tight">
            Telaah &amp; Disposisi Berita Acara Pemusnahan Aset TI
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Berita Acara Pelaksanaan Pemusnahan Aset TI PT Kereta Api Indonesia (Persero)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <button
            type="button"
            onClick={() => navigate('/berita-acara-pemusnahan')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-xl text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar</span>
          </button>

          {isDraft && (
            <button
              type="button"
              onClick={() => navigate(`/berita-acara-pemusnahan/${doc.id}/edit`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Draf</span>
            </button>
          )}

          {canRevise && (
            <button
              type="button"
              onClick={() => navigate(`/berita-acara-pemusnahan/${doc.id}/revisi`)}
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
            <span>{isApproved ? 'Unduh Berita Acara PDF' : 'Unduh Draft PDF'}</span>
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
              <span className="font-mono text-sm font-extrabold text-[#0b2046]">{baDocNumber}</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                Berita Acara Pemusnahan
              </span>
              {(data.is_revised || data.catatan_revisi) && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  Revisi #{data.revisi_ke || 1}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
              <span>
                Pelaksanaan:{' '}
                <strong>
                  {data.tanggal_pelaksanaan
                    ? new Date(data.tanggal_pelaksanaan).toLocaleDateString('id-ID', {
                        day: '2-digit',
                        month: 'long',
                        year: 'numeric',
                      })
                    : '-'}
                </strong>
              </span>
              <span>•</span>
              <span>
                Lokasi: <strong>{data.lokasi || doc.lokasi || '-'}</strong>
              </span>
              <span>•</span>
              <span>
                Pembuat: <strong>{doc.requester?.nama || doc.requester?.name || v1User?.nama || v1User?.name || 'Tim Pemusnahan TI'}</strong>
              </span>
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

      {/* Referensi DSP-01 & Banner Revisi Dokumen (Tanpa Duplikasi Stepper di Atas Tab) */}
      <DocumentRevisionSection
        doc={doc}
        user={user}
        editRevisiPath={`/berita-acara-pemusnahan/${doc.id}/revisi`}
        onRevised={loadData}
        hideSteps
        fullWidth
      />

      {/* 4. Navigasi 3 Tab Seragam: Rincian, Pratinjau, dan Alur (Ukuran Sama) */}
      <DocumentDetailTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
        alurBadge={isPending && canAct ? 'Perlu Aksi' : null}
      />

      {/* === TAB 1: RINCIAN BERITA ACARA & DAFTAR ASET (SERAGAM DENGAN DSP-01) === */}
      {activeTab === 'rincian' && (
        <div className="space-y-6">
          {/* Bagian 1: Informasi Pelaksanaan & Referensi */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-[#0b2046] px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-2">
                <Building className="w-4 h-4 text-[#f05a22]" />
                <span>Informasi Pelaksanaan &amp; Referensi Berita Acara</span>
              </h3>
              <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 text-[10px] font-bold rounded border border-blue-100 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Terverifikasi Audit TI
              </span>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Tim Pelaksana / Pembuat Berita Acara
                  </label>
                  <div className="font-extrabold text-slate-900 text-sm mt-0.5">
                    {doc.requester?.nama || doc.requester?.name || v1User?.nama || v1User?.name || 'Tim Pemusnahan TI'}
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    NIP: {doc.requester?.nip || v1User?.nip || '-'}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Tanggal &amp; Waktu Pelaksanaan
                  </label>
                  <div className="font-semibold text-slate-800 text-xs mt-0.5">
                    {data.tanggal_pelaksanaan
                      ? new Date(data.tanggal_pelaksanaan).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'long',
                          year: 'numeric',
                        })
                      : '-'}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Waktu: {data.waktu_pelaksanaan || '10:00'} WIB
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Referensi Permohonan Pemusnahan
                  </label>
                  <div className="font-mono text-xs font-bold text-blue-800 mt-0.5 bg-blue-50/70 p-2 rounded-lg border border-blue-200 inline-block">
                    {baRefLabel}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Lokasi Pelaksanaan &amp; Business Area
                  </label>
                  <div className="font-semibold text-slate-800 text-xs mt-0.5">
                    {data.lokasi || doc.lokasi || 'Workshop TI Balai Yasa'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Business Area: {data.business_area || doc.requester_unit || '-'}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Nomor Berita Acara
                  </label>
                  <div className="font-mono text-xs font-bold text-[#0b2046] mt-0.5 bg-slate-50 p-2.5 rounded-lg border border-slate-200 inline-block">
                    {baDocNumber}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Bagian 2: Daftar Aset TI yang Dimusnahkan */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-[#f05a22] px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#f05a22]" />
                <span>Rincian Aset / Perangkat TI yang Dimusnahkan</span>
              </h3>
              <span className="px-2.5 py-0.5 bg-orange-50 text-orange-800 text-[10px] font-bold rounded border border-orange-100">
                {baItems.length} Item Terlampir
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4 w-10 text-center">No</th>
                    <th className="py-3 px-4">ID Aset / No. Inventaris</th>
                    <th className="py-3 px-4">Nama Perangkat &amp; Spesifikasi</th>
                    <th className="py-3 px-4">Jenis Aset</th>
                    <th className="py-3 px-4 text-center">Jumlah</th>
                    <th className="py-3 px-4">Metode Pemusnahan</th>
                    <th className="py-3 px-4">Hasil / Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {baItems.length > 0 ? (
                    baItems.map((it, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 text-center text-slate-400 font-bold">{idx + 1}</td>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-800">
                          {it.id_aset || it.no_inventaris || `AST-KAI-${idx + 1}`}
                        </td>
                        <td className="py-3.5 px-4 font-extrabold text-[#0b2046]">
                          {it.nama_aset || it.nama || 'Aset TI'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold rounded">
                            {it.jenis_aset || it.kategori || 'Fisik'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center font-semibold text-slate-700">
                          {it.jumlah || 1} {it.satuan || 'Unit'}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-700">
                          {it.metode_pemusnahan || 'Penghancuran fisik'}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          {it.keterangan || it.hasil_pemusnahan || 'Dimusnahkan'}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        Belum ada rincian aset tercatat pada berita acara ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px]">
                Seluruh aset di atas telah dilaksanakan pemusnahannya secara fisik dan dicatat dalam Berita Acara Pemusnahan.
              </span>
              <span className="text-[11px] font-bold text-slate-700">
                Total Item: {baItems.length} Aset TI
              </span>
            </div>
          </section>

          {/* Bagian 3: Protokol Pelaksanaan Pemusnahan & Konfirmasi Backup */}
          <section className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0b2046] uppercase tracking-wider">
              <HardDrive className="w-4 h-4 text-blue-600" />
              <span>Protokol Keamanan Informasi &amp; Konfirmasi Backup Data</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Pelaksanaan pemusnahan fisik perangkat TI pada Berita Acara ini telah dipastikan mematuhi standar tata kelola keamanan informasi PT Kereta Api Indonesia (Persero), termasuk pencadangan data operasional penting dan penghapusan permanen media penyimpanan sebelum penghancuran fisik.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                {data.konfirmasi_backup !== false ? 'Backup Data Terkonfirmasi' : 'Menunggu Konfirmasi Backup'}
              </span>
              <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Disaksikan 4 Pihak Otorisator
              </span>
              <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Siap Ditarik ke Penghapusan Aset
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
                Pratinjau Format Berita Acara Pemusnahan
              </span>
              <span className="text-[10px] text-slate-500 font-mono bg-white px-2 py-0.5 rounded border border-slate-200">
                {baDocNumber}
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
                onClick={handlePrintPdf}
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
                <span className="text-xs font-bold text-slate-800">Menyiapkan pratinjau berita acara resmi...</span>
                <span className="text-[11px] text-slate-400">Merender format Berita Acara &amp; e-Sign 4 pihak</span>
              </div>
            )}

            {pdfError ? (
              <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl max-w-md text-center space-y-3 m-4">
                <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
                <h3 className="text-sm font-bold text-rose-900">Gagal Memuat Pratinjau PDF Backend</h3>
                <p className="text-xs text-rose-700">{pdfError}</p>
                <button
                  type="button"
                  onClick={() => generateBackendPdfPreview(doc)}
                  className="px-4 py-2 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700 transition-colors cursor-pointer"
                >
                  Coba Muat Ulang
                </button>
              </div>
            ) : pdfBlobUrl ? (
              <iframe
                ref={iframeRef}
                src={pdfBlobUrl}
                title={`Pratinjau Dokumen ${baDocNumber}`}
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
              <span>Pratinjau memuat seluruh tanda tangan elektronik (e-Sign) 4 pihak yang telah memverifikasi secara langsung.</span>
            </div>
            <div className="font-mono text-[10px] text-slate-400 self-end sm:self-auto">
              Status: <strong>{(doc.status || 'DRAFT').toUpperCase()}</strong>
            </div>
          </div>
        </section>
      )}

      {/* === TAB 3: ALUR PERSETUJUAN BERJENJANG & OTORISASI DISPOSISI (SERAGAM DENGAN DSP-01) === */}
      {activeTab === 'alur' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Card 1: Alur Persetujuan Berjenjang (4 Pihak TTE) */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-emerald-600 px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Alur Persetujuan Berjenjang</span>
                </h3>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Verifikasi &amp; pengesahan TTE 4 pihak Berita Acara Pemusnahan
                </p>
              </div>
              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 shrink-0">
                4 Pihak TTE
              </span>
            </div>

            <div className="p-5 space-y-3">
              {baSequentialSteps.map((s, idx) => {
                const st = getStepStatus(s.userObj, idx);
                const apiStep = Array.isArray(doc.verification_steps)
                  ? doc.verification_steps.find(
                      (vs) => Number(vs.step) === s.step || Number(vs.approver_id) === Number(s.userObj?.id)
                    )
                  : null;
                const existingAppr = approvalsList.find(
                  (a) => Number(a.step) === s.step || Number(a.approver_id || a.user_id) === Number(s.userObj?.id)
                );
                const isStepApproved = st.isSigned;
                const isStepRejected = apiStep
                  ? apiStep.status === 'rejected'
                  : Boolean(existingAppr && String(existingAppr.action || existingAppr.aksi || '').toLowerCase() === 'rejected');
                const isStepCurrentActive = st.isCurrent;
                const vName = s.userObj?.nama || s.userObj?.name || 'Belum Ditentukan';
                const vJabatan = formatJabatan(s.userObj?.jabatan) || s.defaultRole;
                const vNip = s.userObj?.nip || '';

                return (
                  <div
                    key={s.step}
                    className={`p-3.5 rounded-xl border transition-all ${
                      isStepApproved
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : isStepRejected
                        ? 'bg-rose-50/50 border-rose-200'
                        : isStepCurrentActive
                        ? 'bg-white border-blue-400 shadow-xs ring-2 ring-blue-100'
                        : 'bg-slate-50/80 border-slate-200 opacity-75'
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
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase shrink-0 ${
                              isStepApproved
                                ? 'bg-emerald-100 text-emerald-800'
                                : isStepRejected
                                ? 'bg-rose-100 text-rose-800'
                                : isStepCurrentActive
                                ? 'bg-blue-100 text-blue-900'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {isStepApproved
                              ? 'Disetujui'
                              : isStepRejected
                              ? 'Ditolak'
                              : isStepCurrentActive
                              ? 'Giliran Aktif'
                              : 'Terkunci'}
                          </span>
                        </div>

                        <div className="text-[11px] font-bold text-[#0b2046] mt-1 truncate">
                          {vName}{vJabatan ? ` (${vJabatan})` : ''}
                        </div>

                        {vNip && (
                          <div className="text-[10px] text-slate-500 font-medium truncate">
                            NIP: {vNip}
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
                    Berita Acara Pemusnahan ini masih tersimpan sebagai draf dan belum diajukan ke 4 Pihak Verifikator. Anda dapat mengubah isi berita acara dan mengajukannya kapan saja.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(`/berita-acara-pemusnahan/${doc.id}/edit`)}
                    className="w-full py-2.5 bg-[#f05a22] hover:bg-[#d94a18] text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Lanjutkan / Edit Draf</span>
                  </button>
                </div>
              ) : isPending ? (
                canAct ? (
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="ba-disposisi-notes-input" className="block text-xs font-bold text-slate-700 mb-1">
                        Catatan Telaah Disposisi <span className="text-slate-400 font-normal">(Wajib jika menolak)</span>
                      </label>
                      <textarea
                        id="ba-disposisi-notes-input"
                        rows={3}
                        value={notesInput}
                        onChange={(e) => setNotesInput(e.target.value)}
                        placeholder="Tuliskan arahan disposisi, catatan pemeriksaan fisik, atau alasan penolakan..."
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
                        onClick={handleRejectDocument}
                        disabled={isSigning || isRejecting}
                        className="py-3 px-4 rounded-xl text-white font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all shadow-sm bg-rose-600 hover:bg-rose-700 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 text-xs">
                          {isRejecting ? (
                            <RefreshCw className="w-4 h-4 animate-spin text-white" />
                          ) : (
                            <XCircle className="w-4 h-4 text-white" />
                          )}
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
                        Saat ini menunggu giliran <strong>{currentApproverDisplayName}</strong> ({activeStepInfo?.title}).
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
                        Dokumen ini saat ini sedang dalam proses verifikasi pada <strong>{activeStepInfo?.title} oleh {currentApproverDisplayName}</strong>. Anda baru dapat mengambil keputusan setelah tahapan tersebut selesai disetujui.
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
                    Seluruh 4 pihak verifikator telah selesai mengesahkan Berita Acara Pemusnahan Aset TI. Dokumen kini masuk ke Daftar Arsip dan siap ditarik pada modul Penghapusan Aset TI.
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={!pdfBlobUrl}
                    className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>Unduh Berita Acara Pemusnahan PDF</span>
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
                    Berita Acara Pemusnahan ini telah ditolak oleh pejabat otorisator. Silakan perbaiki data melalui Formulir Revisi untuk diajukan kembali.
                  </p>
                  {canRevise && (
                    <button
                      type="button"
                      onClick={() => navigate(`/berita-acara-pemusnahan/${doc.id}/revisi`)}
                      className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Buka Formulir Revisi Berita Acara</span>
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
                  <h3 className="text-sm font-bold">Pratinjau Dokumen Resmi &mdash; {baDocNumber}</h3>
                  <p className="text-[11px] text-slate-300">Berita Acara Pemusnahan Aset TI PT Kereta Api Indonesia (Persero)</p>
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
              <iframe src={pdfBlobUrl} className="w-full h-full border-0" title={`Fullscreen ${baDocNumber}`} />
            </div>
          </div>
        </div>
      )}

      {/* Modal Tandatangani (TTE e-Sign) */}
      {isSignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <PenTool className="w-5 h-5 text-[#f05a22]" />
                <h3 className="font-bold text-sm text-slate-900">Tanda Tangan Elektronik (TTE)</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSignModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {signError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {signError}
              </div>
            )}

            <div className="space-y-3">
              {/* Info Penandatangan Sesuai Giliran Chained Workflow */}
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-[#003580] text-white font-mono">
                    Tahap {currentStepNumber} dari {chain.length || 4}
                  </span>
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded">
                    Giliran Anda Aktif
                  </span>
                </div>
                <div className="font-bold text-slate-900 mt-1">{user?.name}</div>
                <div className="text-[11px] text-slate-600">
                  NIP: {user?.nip || '-'} &bull; {typeof user?.jabatan === 'object' ? user?.jabatan?.nama : (user?.jabatan || 'Pejabat Otorisator')}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Telaah Disposisi
                </label>
                <input
                  type="text"
                  placeholder="Catatan verifikasi..."
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#003580]"
                />
              </div>

              {/* Komponen Pemilih Tanda Tangan: 3 Opsi dengan Validasi Ketat */}
              <SignatureSelector
                mode={signatureMode}
                setMode={setSignatureMode}
                canvasRef={canvasRef}
                hasDrawn={hasDrawnSignature}
                setHasDrawn={setHasDrawnSignature}
                selectedFile={selectedSignatureFile}
                setSelectedFile={setSelectedSignatureFile}
                hasServerSignature={hasServerSignature}
                serverSignatureUrl={serverSignatureUrl}
                user={user}
              />

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  PIN Otorisasi KAI Pass (6-Digit)
                </label>
                <input
                  type="password"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold tracking-widest text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#003580]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsSignModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteSign}
                disabled={isSigning}
                className="px-4 py-2 bg-[#f05a22] hover:bg-[#d94e1b] text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
              >
                {isSigning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Bubuhkan TTE Sah</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Penolakan Berita Acara */}
      {isRejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-rose-700 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <XCircle className="w-4 h-4" />
                <span>Tolak Berita Acara Pemusnahan</span>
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
                  disabled={isRejecting}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isRejecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                  <span>{isRejecting ? 'Memproses...' : 'Konfirmasi Tolak'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
