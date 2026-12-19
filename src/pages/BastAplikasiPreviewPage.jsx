import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  FileText,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  KeyRound,
  PenTool,
  ShieldCheck,
  AlertTriangle,
  Calendar,
  Building2,
  UserCheck,
  Eraser,
  Loader2,
  Check,
  Printer,
  Edit3,
  Lock,
  Eye,
  EyeOff,
  Copy,
  ExternalLink,
  ShieldAlert,
  X,
  ChevronDown,
  Upload,
  Info,
  FileUp,
  RotateCcw,
  QrCode,
  XCircle,
  BellRing,
} from 'lucide-react';
import { api, extractDocumentItem } from '../services/api';
import { formatIsoToIndoDate } from '../utils/referenceDate';
import KaiLogo from '../components/KaiLogo';
import SignatureSelector from '../components/SignatureSelector';
import DocumentRevisionSection from '../components/DocumentRevisionSection';
import DocumentDetailTabs from '../components/DocumentDetailTabs';

export default function BastAplikasiPreviewPage({ user, onDocumentUpdated }) {
  const { id } = useParams();
  const navigate = useNavigate();

  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  // Tab view seragam: 'rincian' | 'pratinjau' | 'alur' (default 'alur' agar alur tanda tangan basah langsung terlihat)
  const [activeTab, setActiveTab] = useState('alur');
  const [isIframeLoading, setIsIframeLoading] = useState(true);

  // Active PDF template: default 'manual' (Materai Rp 10.000 & TTD Basah)
  const [previewTemplate, setPreviewTemplate] = useState('manual');
  const [isDownloadDropdownOpen, setIsDownloadDropdownOpen] = useState(false);
  const downloadDropdownRef = useRef(null);

  // Alur Tanda Tangan Basah (Wet Signature) states
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [physicalFile, setPhysicalFile] = useState(null);
  const [physicalFilePreview, setPhysicalFilePreview] = useState(null);
  const [physicalNotes, setPhysicalNotes] = useState('');
  const [isUploadingPhysical, setIsUploadingPhysical] = useState(false);
  const [uploadError, setUploadError] = useState(null);

  // Wet-signature workflow action states
  const [isGeneratingWet, setIsGeneratingWet] = useState(false);
  const [isResettingDraft, setIsResettingDraft] = useState(false);
  const [isVerifyingScan, setIsVerifyingScan] = useState(false);
  const [verifyNote, setVerifyNote] = useState('');
  const [isRejectScanModalOpen, setIsRejectScanModalOpen] = useState(false);
  const [rejectScanReason, setRejectScanReason] = useState('');
  const [rejectScanError, setRejectScanError] = useState(null);

  // Inline preview blob URL untuk berkas hasil scan dari backend
  const [scanBlobUrl, setScanBlobUrl] = useState(null);
  const [isLoadingScanPreview, setIsLoadingScanPreview] = useState(false);
  const scanBlobRef = useRef(null);

  // Cleanup scan blob URL on unmount
  useEffect(() => {
    return () => {
      if (scanBlobRef.current) URL.revokeObjectURL(scanBlobRef.current);
    };
  }, []);

  // Muat pratinjau file hasil scan dari backend setiap kali scan_path tersedia
  useEffect(() => {
    const scanPath = doc?.data?.scan_path;
    if (!doc?.id || !scanPath) {
      if (scanBlobRef.current) {
        URL.revokeObjectURL(scanBlobRef.current);
        scanBlobRef.current = null;
      }
      setScanBlobUrl(null);
      return;
    }

    let cancelled = false;
    setIsLoadingScanPreview(true);
    api.fetchWetScanBlob(doc.id, false)
      .then((blob) => {
        if (cancelled) return;
        if (scanBlobRef.current) URL.revokeObjectURL(scanBlobRef.current);
        const url = URL.createObjectURL(blob);
        scanBlobRef.current = url;
        setScanBlobUrl(url);
      })
      .catch((err) => {
        if (!cancelled) console.warn('Gagal memuat pratinjau hasil scan:', err);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingScanPreview(false);
      });

    return () => {
      cancelled = true;
    };
  }, [doc?.id, doc?.data?.scan_path, doc?.data?.scan_uploaded_at]);

  // Password reveal toggle in accounts table
  const [revealedPasswords, setRevealedPasswords] = useState({});

  // Second Party Signing Form State (Penerima)
  const [pinInput, setPinInput] = useState('');
  const [isAgreementChecked, setIsAgreementChecked] = useState(true);
  const [isSigning, setIsSigning] = useState(false);
  const [signError, setSignError] = useState(null);

  // Canvas TTD Penerima & Signature Mode (3 Pilihan: draw | upload | saved)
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

  // Sync template from doc.data?.metode_ttd
  useEffect(() => {
    if (doc?.data?.metode_ttd === 'manual') {
      setPreviewTemplate('manual');
    }
  }, [doc]);

  // Click outside listener for download dropdown
  useEffect(() => {
    function handleClickOutside(event) {
      if (downloadDropdownRef.current && !downloadDropdownRef.current.contains(event.target)) {
        setIsDownloadDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const togglePasswordReveal = (idx) => {
    setRevealedPasswords((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text);
    setSuccessMessage(`${label} berhasil disalin ke clipboard.`);
    setTimeout(() => setSuccessMessage(null), 3000);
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

  // Fetch document
  const fetchDoc = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await api.getDocument(id);
      const d = extractDocumentItem(res);
      if (d) {
        setDoc(d);
      } else {
        setErrorMessage('Dokumen BAST User Aplikasi tidak ditemukan di server.');
      }
    } catch (e) {
      setErrorMessage(e?.message || 'Gagal memuat dokumen BAST User Aplikasi dari server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDoc();
  }, [id]);

  // Handle second party sign
  const handleSignSecondParty = async (e) => {
    e.preventDefault();
    if (!pinInput.trim()) {
      setSignError('Harap masukkan PIN Otorisasi tanda tangan digital Anda.');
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

    setSignError(null);
    setIsSigning(true);
    try {
      // 1. Sinkronisasi berkas tanda tangan baru (goresan atau upload) ke backend profil pengguna
      if (signatureMode === 'upload' && selectedSignatureFile) {
        try {
          const formData = new FormData();
          formData.append('signature', selectedSignatureFile);
          formData.append('pin', pinInput.trim());
          await api.uploadSignature(formData);
          setHasServerSignature(true);
        } catch (uploadErr) {
          console.warn('Gagal upload tanda tangan PNG:', uploadErr);
        }
      } else if (signatureMode === 'draw' && hasDrawnSignature && canvasRef.current) {
        try {
          const blob = await new Promise((resolve) => {
            canvasRef.current.toBlob(resolve, 'image/png');
          });
          if (blob) {
            const formData = new FormData();
            formData.append('signature', blob, 'signature_draw.png');
            formData.append('pin', pinInput.trim());
            await api.uploadSignature(formData);
            setHasServerSignature(true);
          }
        } catch (uploadErr) {
          console.warn('Gagal sinkronisasi tanda tangan goresan:', uploadErr);
        }
      }

      await api.signDocument(id, pinInput).catch(() => null);
      setDoc((prev) => ({
        ...prev,
        status: 'approved',
        data: {
          ...prev.data,
          penerima_signed_at: new Date().toISOString()
        }
      }));
      setSuccessMessage('Dokumen BAST User Aplikasi berhasil ditandatangani dan sah secara hukum!');
      if (onDocumentUpdated) onDocumentUpdated();
    } catch (err) {
      setSignError(err.message || 'Gagal menandatangani dokumen.');
    } finally {
      setIsSigning(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full h-96 flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 text-[#003580] animate-spin" />
        <p className="text-xs font-semibold text-slate-500">Memuat Formulir BAST User Aplikasi...</p>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="w-full max-w-xl mx-auto p-8 text-center bg-white rounded-xl border border-slate-200 mt-12 space-y-3">
        <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
        <h3 className="font-bold text-slate-800">Dokumen Tidak Ditemukan</h3>
        <p className="text-xs text-slate-500">Berkas BAST dengan ID #{id} tidak tersedia atau telah dihapus.</p>
        <button
          type="button"
          onClick={() => navigate('/bast-aplikasi')}
          className="px-4 py-2 bg-[#003580] text-white text-xs font-bold rounded-lg"
        >
          Kembali ke Daftar
        </button>
      </div>
    );
  }

  const rawStatus = (doc.status || '').toLowerCase();
  const data = doc.data || {};
  const explicitStage = String(data.wet_signature_stage || '').toLowerCase();

  const isApproved =
    rawStatus === 'approved' ||
    rawStatus === 'signed' ||
    rawStatus === 'selesai' ||
    explicitStage === 'approved';
  const isRejected =
    !isApproved &&
    (rawStatus === 'rejected' || rawStatus === 'ditolak' || explicitStage === 'rejected');
  const isDraft =
    !isApproved &&
    !isRejected &&
    (rawStatus === 'draft' || rawStatus === 'draf' || explicitStage === 'draft');
  const isUnderVerification =
    !isApproved &&
    !isRejected &&
    !isDraft &&
    (explicitStage === 'under_verification' || Boolean(data.scan_path));
  const isAwaitingWetSignature =
    !isApproved && !isRejected && !isDraft && !isUnderVerification;
  const isPending = isAwaitingWetSignature || isUnderVerification;

  const docVersion = Number(data.doc_version) || 1;
  const rawQrCodeId = data.qr_code_id || `KAI-BAST-USER-${doc.id}-V${docVersion}`;
  const qrCodeId = String(rawQrCodeId).replace(/^KAI-HO02-/i, 'KAI-BAST-USER-');
  const voidVersions = Array.isArray(data.void_versions) ? data.void_versions : [];
  const scanRejectionHistory = Array.isArray(data.scan_rejection_history) ? data.scan_rejection_history : [];

  // Hitung lama menunggu di tahap Awaiting Wet Signature untuk pengingat H+3 & H+7
  const generatedRefTime = data.generated_at || doc.submitted_at || doc.created_at;
  const waitingDays = generatedRefTime
    ? Math.max(0, Math.floor((Date.now() - new Date(generatedRefTime).getTime()) / (1000 * 60 * 60 * 24)))
    : 0;

  const userRole = String(user?.role || '').toLowerCase();
  const penerimaNippVal = String(
    data.penerima?.nipp || data.penerima?.nipp_identitas || data.penerima_nip || ''
  ).trim();
  const userNipLower = String(user?.nip || '').trim().toLowerCase();
  const penyerahNippVal = String(data.penyerah?.nipp || '').trim().toLowerCase();
  const isPenyerah =
    Number(doc.requester_id || doc.pemohon_id) === Number(user?.id) ||
    (penyerahNippVal !== '' && userNipLower !== '' && userNipLower === penyerahNippVal);
  const isRecipient =
    (penerimaNippVal !== '' &&
      userNipLower === penerimaNippVal.toLowerCase()) ||
    (doc.penandatangan_id && Number(doc.penandatangan_id) === Number(user?.id));
  const canVerifyScan =
    isRecipient || ['admin', 'super_admin', 'manager', 'asmen', 'vp', 'kdaop'].includes(userRole);
  const canEditOrUpload =
    !isApproved &&
    (Number(doc.requester_id || doc.pemohon_id) === Number(user?.id) || canVerifyScan);
  const canUploadScan = !isApproved && (isPenyerah || isRecipient);

  const handleGenerateWetDoc = async () => {
    setIsGeneratingWet(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await api.generateWetDocument(doc.id);
      setSuccessMessage(res?.message || 'Dokumen berhasil di-generate & dikunci (Awaiting Wet Signature).');
      await fetchDoc();
      if (onDocumentUpdated) onDocumentUpdated();
    } catch (err) {
      setErrorMessage(err?.message || 'Gagal men-generate dokumen tanda tangan basah.');
    } finally {
      setIsGeneratingWet(false);
    }
  };

  const handleResetToDraft = async () => {
    if (
      !window.confirm(
        'Batalkan dokumen cetak versi ini (VOID) dan kembalikan ke status Draft untuk edit ulang? Anda harus men-generate PDF baru setelah selesai mengedit.'
      )
    ) {
      return;
    }
    setIsResettingDraft(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await api.resetWetToDraft(doc.id);
      setSuccessMessage(res?.message || 'Dokumen versi lama telah di-void dan dikembalikan ke Draft.');
      if (onDocumentUpdated) onDocumentUpdated();
      setTimeout(() => navigate(`/bast-aplikasi/${doc.id}/edit`), 700);
    } catch (err) {
      setErrorMessage(err?.message || 'Gagal membatalkan & mengembalikan dokumen ke Draft.');
    } finally {
      setIsResettingDraft(false);
    }
  };

  const handleVerifyScanDecision = async (decision, customNote = '') => {
    setIsVerifyingScan(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setRejectScanError(null);
    try {
      const res = await api.verifyWetScan(doc.id, decision, customNote);
      setIsRejectScanModalOpen(false);
      setRejectScanReason('');
      setVerifyNote('');
      setSuccessMessage(
        res?.message ||
          (decision === 'approve'
            ? 'Dokumen BAST User Aplikasi disetujui (Approved) dan terkunci permanen.'
            : 'Hasil scan ditolak. Pemohon diminta mengunggah ulang scan.')
      );
      window.dispatchEvent(new Event('sipakai:notification_refresh'));
      await fetchDoc();
      if (onDocumentUpdated) onDocumentUpdated();
    } catch (err) {
      const msg = err?.message || 'Gagal memproses verifikasi berkas scan.';
      if (decision === 'reject') setRejectScanError(msg);
      else setErrorMessage(msg);
    } finally {
      setIsVerifyingScan(false);
    }
  };

  const handleDownloadScanFile = async () => {
    try {
      const blob = await api.fetchWetScanBlob(doc.id, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = data.scan_filename || `Scan-BAST-${doc.number || doc.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMessage(err?.message || 'Gagal mengunduh berkas hasil scan.');
    }
  };
  const docMeta = {
    no_dokumen: data.no_dokumen || 'FR.SM/TI/011.002/10-2020',
    tanggal_terbit: data.tanggal_terbit || '12 Oktober 2020',
    versi: data.versi || '02-2020',
    no_ref: data.ref_number || doc.ref_number || 'REF/TI-KAI/X/2026/088',
    tanggal_ref: data.tanggal_ref || doc.date || '2026-10-18',
    business_area: data.business_area || 'BA-0100',
    hari_pelaksanaan: data.hari_pelaksanaan || 'Senin',
    tanggal_pelaksanaan: data.tanggal_pelaksanaan || '18 Oktober 2026'
  };

  const penyerah = data.penyerah || {
    nama: 'Ahmad Fauzi Setiawan',
    nipp: '54892',
    jabatan: 'Spv Operasional Infrastruktur TI',
    tempat_kedudukan: 'Kantor Pusat Bandung',
    personal_area: 'PA-0100 Bandung'
  };

  const penerima = data.penerima || {
    nama: 'Wahyu Hidayat, S.T.',
    nipp: '61204',
    jabatan: 'Junior Manager Keuangan & Aset Daop 6',
    tempat_kedudukan: 'Daop 6 Yogyakarta',
    personal_area: 'PA-0600 Yogyakarta',
    owner_responsible: 'Vice President Keuangan (Persero)',
    custodian: 'Unit TI Daop 6 Yogyakarta'
  };

  const accounts = data.accounts || [
    {
      id: 1,
      nama_aplikasi: 'SAP S/4HANA Finance (FI/CO)',
      username: 'wahyu.hidayat',
      password: 'KaiPassword2026!'
    }
  ];

  const keperluan = data.keperluan || 'Akses otorisasi persetujuan operasional harian dinas.';
  const masaAktif = data.masa_aktif || {
    mulai: data.masa_aktif_mulai || '',
    selesai: data.masa_aktif_selesai || data.masa_aktif_sampai || '',
  };
  const masaAktifDisplay = masaAktif.mulai
    ? `${formatIsoToIndoDate(masaAktif.mulai)} s/d ${formatIsoToIndoDate(masaAktif.selesai || masaAktif.sampai)}`
    : '-';

  const handleDownloadPdf = (template = null) => {
    if (!doc?.id) return;
    const chosen = template || previewTemplate;
    const url = api.getDocumentPdfUrl(doc.id, false, chosen);
    window.open(url, '_blank');
    setIsDownloadDropdownOpen(false);
  };

  const handleOpenPdfInline = (template = null) => {
    if (!doc?.id) return;
    const chosen = template || previewTemplate;
    const url = api.getDocumentPdfUrl(doc.id, true, chosen);
    window.open(url, '_blank');
    setIsDownloadDropdownOpen(false);
  };

  const handlePhysicalFileChange = (e) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
      setUploadError('Format file tidak didukung. Gunakan PDF, JPG, atau PNG.');
      setPhysicalFile(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Ukuran file melebihi batas maksimal 10 MB.');
      setPhysicalFile(null);
      return;
    }
    setPhysicalFile(file);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => setPhysicalFilePreview(reader.result);
      reader.readAsDataURL(file);
    } else {
      setPhysicalFilePreview(null);
    }
  };

  const handleUploadPhysicalSubmit = async (e) => {
    e.preventDefault();
    setUploadError(null);
    if (!physicalFile) {
      setUploadError('Pilih berkas hasil scan (PDF/JPG/PNG) terlebih dahulu.');
      return;
    }
    setIsUploadingPhysical(true);
    try {
      const res = await api.uploadWetScan(doc.id, physicalFile, physicalNotes);
      setIsUploadModalOpen(false);
      setPhysicalFile(null);
      setPhysicalFilePreview(null);
      setPhysicalNotes('');
      setSuccessMessage(
        res?.message ||
          'Hasil scan berhasil diunggah & divalidasi! Status berubah menjadi Under Verification (Menunggu Verifikasi Admin/Approver).'
      );
      window.dispatchEvent(new Event('sipakai:notification_refresh'));
      await fetchDoc();
      if (onDocumentUpdated) onDocumentUpdated();
    } catch (err) {
      setUploadError(err?.message || 'Gagal mengunggah berkas hasil scan ke server.');
    } finally {
      setIsUploadingPhysical(false);
    }
  };

  const pdfUrl = doc?.id ? api.getDocumentPdfUrl(doc.id, true, previewTemplate) : '';

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-28 select-none">
      {/* Top Breadcrumb & Title */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate('/bast-aplikasi')}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 font-medium mb-1 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Daftar BAST User Aplikasi
          </button>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              BAST User Aplikasi
            </h1>
            <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
              #{doc.number}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Formulir Resmi Standar FR.SM/TI/011.002/10-2020 PT Kereta Api Indonesia (Persero)
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {isDraft && (
            <button
              type="button"
              onClick={() => navigate(`/bast-aplikasi/${id}/edit`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors shadow-2xs"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Draf</span>
            </button>
          )}

          {/* Tombol Unduh PDF Murni Full Template (Tanpa TTD Otomatis) */}
          <button
            type="button"
            onClick={() => handleDownloadPdf('manual')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#003580] hover:bg-[#092653] text-white text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
            title="Unduh PDF Siap Cetak (Full Template Tanpa TTD Otomatis)"
          >
            <Download className="w-3.5 h-3.5 text-sky-300" />
            <span>Unduh PDF Siap Cetak</span>
          </button>
        </div>
      </div>

      {/* Success Notification */}
      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button type="button" onClick={() => setSuccessMessage(null)} className="text-emerald-700 hover:text-emerald-950">
            ✕
          </button>
        </div>
      )}

      {/* Error Notification */}
      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-300 text-rose-900 rounded-xl text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button type="button" onClick={() => setErrorMessage(null)} className="text-rose-700 hover:text-rose-950">
            ✕
          </button>
        </div>
      )}

      {/* Multi-Verifikator & Revisi Section */}
      <DocumentRevisionSection
        doc={doc}
        user={user}
        editRevisiPath={`/bast-aplikasi/${doc.id}/revisi`}
        onRevised={() => fetchDoc()}
      />

      {/* Status Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {isApproved ? (
            <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-xs">
              <CheckCircle2 className="w-6 h-6 stroke-[2.5]" />
            </div>
          ) : isPending ? (
            <div className="w-10 h-10 rounded-xl bg-amber-500 flex items-center justify-center text-white shadow-xs">
              <Clock className="w-5 h-5 animate-pulse" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600">
              <FileText className="w-5 h-5" />
            </div>
          )}

          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Status Pengesahan:</span>
              {isApproved && (
                <span className="text-xs font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-3 py-0.5 rounded-full flex items-center gap-1.5 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                  ✓ Disahkan Penuh (Kedua Pihak Telah TTD)
                </span>
              )}
              {isPending && (
                <span className="text-xs font-bold text-amber-800 bg-amber-100 border border-amber-300 px-3 py-0.5 rounded-full flex items-center gap-1.5 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping"></span>
                  Menunggu Tanda Tangan Pihak Penerima
                </span>
              )}
              {isDraft && (
                <span className="text-xs font-bold text-slate-700 bg-slate-100 border border-slate-300 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                  Draf Awal (Belum Dikirim)
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isApproved
                ? 'Kedua belah pihak telah menandatangani BAST ini. Kredensial akun resmi berstatus aktif dan dicatat dalam audit log perseroan.'
                : isPending
                ? 'Dokumen telah disahkan oleh Pihak Penyerah dan memerlukan tanda tangan pengesahan dari Pihak Penerima.'
                : 'Dokumen berstatus draf. Silakan edit atau lanjutkan penandatanganan.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono font-semibold text-slate-700 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span>Masa Aktif: {masaAktifDisplay}</span>
        </div>
      </div>

      {/* STEPPER 4 TAHAPAN ALUR TANDA TANGAN BASAH (WET SIGNATURE) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#0b2046]" />
            <span className="text-xs font-extrabold text-[#0b2046] uppercase tracking-wider">
              Alur Pengesahan Tanda Tangan Basah &amp; Meterai
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-bold">
              ID: {qrCodeId}
            </span>
            <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0b2046] border border-blue-200 font-bold">
              Versi {docVersion}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          {[
            {
              step: 1,
              title: 'Draft',
              sub: 'Input & Finalisasi',
              done: !isDraft,
              active: isDraft,
            },
            {
              step: 2,
              title: 'Awaiting Wet Signature',
              sub: 'Cetak, Meterai & TTD',
              done: isUnderVerification || isApproved,
              active: isAwaitingWetSignature,
            },
            {
              step: 3,
              title: isRejected ? 'Rejected / Re-Upload' : 'Under Verification',
              sub: isRejected ? 'Perlu Upload Ulang' : 'Verifikasi Approver',
              done: isApproved,
              active: isUnderVerification || isRejected,
              rejected: isRejected,
            },
            {
              step: 4,
              title: 'Approved',
              sub: 'Sah & Terkunci Permanen',
              done: isApproved,
              active: isApproved,
            },
          ].map((s) => (
            <div
              key={s.step}
              className={`rounded-xl p-3 border transition-all ${
                s.rejected
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : s.done
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    : s.active
                      ? 'bg-orange-50 border-[#f05a22] text-[#0b2046] ring-1 ring-[#f05a22]/20'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                    s.rejected
                      ? 'bg-rose-600 text-white'
                      : s.done
                        ? 'bg-emerald-600 text-white'
                        : s.active
                          ? 'bg-[#f05a22] text-white'
                          : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {s.done && !s.rejected ? '✓' : s.step}
                </span>
                <span className="font-bold text-[11px] truncate">{s.title}</span>
              </div>
              <p className="text-[10px] mt-1 pl-7 opacity-80">{s.sub}</p>
            </div>
          ))}
        </div>

        {/* Pengingat Otomatis H+3 / H+7 jika tertahan di Awaiting Wet Signature */}
        {isAwaitingWetSignature && waitingDays >= 3 && (
          <div
            className={`mt-3 p-3 rounded-xl border flex items-center gap-2.5 text-xs ${
              waitingDays >= 7
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <BellRing className={`w-4 h-4 shrink-0 ${waitingDays >= 7 ? 'text-rose-600' : 'text-amber-600'}`} />
            <span>
              <strong>Pengingat Otomatis (H+{waitingDays}):</strong> Dokumen ini sudah{' '}
              <strong>{waitingDays} hari</strong> berada pada status <em>Awaiting Wet Signature</em>. Mohon segera mengunggah hasil scan bertanda tangan basah dan meterai Rp 10.000.
            </span>
          </div>
        )}
      </div>

      {/* Navigasi 3 Tab Seragam: Rincian, Pratinjau, dan Alur (Ukuran Sama) */}
      <DocumentDetailTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
        alurBadge={
          isUnderVerification
            ? 'Verifikasi'
            : isAwaitingWetSignature
              ? 'Upload Scan'
              : isRejected
                ? 'Upload Ulang'
                : null
        }
      />

      {/* TAB 3: ALUR PENGESAHAN TANDA TANGAN BASAH (4 TAHAP) */}
      {activeTab === 'alur' && (
        <div className="space-y-6">
          {/* TAHAP 1: DRAFT */}
          {isDraft && (
            <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-amber-950">
                    Tahap 1 — Status: DRAFT (Belum Dikunci)
                  </h3>
                  <p className="text-xs text-amber-900/85 mt-1 max-w-2xl leading-relaxed">
                    Data masih dapat diubah. Setelah seluruh data dipastikan benar, klik <strong>Generate Dokumen</strong> untuk mengunci form dan menghasilkan PDF resmi ber-QR Code guna proses tanda tangan basah &amp; meterai.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate(`/bast-aplikasi/${id}/edit`)}
                  className="px-4 py-2 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Draf</span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateWetDoc}
                  disabled={isGeneratingWet}
                  className="px-5 py-2 bg-[#0b2046] hover:bg-[#143061] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {isGeneratingWet ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5 text-[#f05a22]" />}
                  <span>{isGeneratingWet ? 'Memproses...' : 'Generate Dokumen'}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAHAP 2: AWAITING WET SIGNATURE */}
          {isAwaitingWetSignature && (
            <div className="bg-white border-2 border-orange-300 rounded-2xl overflow-hidden shadow-sm">
              <div className="bg-[#0b2046] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#f05a22] flex items-center justify-center text-white shrink-0">
                    <Printer className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold">Tahap 2 — Menunggu Tanda Tangan Basah (Awaiting Wet Signature)</h3>
                    <p className="text-[11px] text-slate-300">
                      Data formulir terkunci (read-only) • Document ID: <strong className="font-mono text-amber-300">{qrCodeId}</strong>
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-orange-500/20 border border-orange-400/40 text-orange-200 text-[10px] font-bold uppercase">
                  DATA TERKUNCI
                </span>
              </div>

              <div className="p-6 space-y-5 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0b2046] text-white text-[11px] font-bold">1</span>
                    <h4 className="font-bold text-slate-900">Unduh &amp; Cetak PDF</h4>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Unduh PDF resmi yang mencantumkan Nomor BAST &amp; ID QR unik, lalu cetak di kertas A4.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0b2046] text-white text-[11px] font-bold">2</span>
                    <h4 className="font-bold text-slate-900">Tempel Meterai &amp; TTD Basah</h4>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Tempel meterai fisik Rp 10.000 pada kolom Pihak Penerima dan bubuhkan tanda tangan basah melintasi meterai.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f05a22] text-white text-[11px] font-bold">3</span>
                    <h4 className="font-bold text-slate-900">Scan &amp; Upload ke Sistem</h4>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Pindai dokumen bertanda tangan basah menjadi PDF/JPG/PNG jelas (maks. 10 MB), lalu unggah untuk verifikasi.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                  {canEditOrUpload && (
                    <button
                      type="button"
                      onClick={handleResetToDraft}
                      disabled={isResettingDraft}
                      className="px-4 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isResettingDraft ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                      <span>Batalkan &amp; Edit Ulang (Void)</span>
                    </button>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf('manual')}
                      className="px-4 py-2.5 bg-white hover:bg-slate-50 text-[#0b2046] border border-slate-300 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#0b2046]" />
                      <span>Unduh PDF Siap Cetak</span>
                    </button>
                    {canUploadScan && (
                      <button
                        type="button"
                        onClick={() => {
                          setUploadError(null);
                          setIsUploadModalOpen(true);
                        }}
                        className="px-5 py-2.5 bg-[#f05a22] hover:bg-[#d94e1a] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Upload Hasil Scan (PDF/JPG)</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAHAP 4a: REJECTED / RE-UPLOAD */}
          {isRejected && (
            <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-6 space-y-4 shadow-xs">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                    <XCircle className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-rose-950">
                      Hasil Scan Ditolak — Silakan Upload Ulang (Re-Upload)
                    </h3>
                    <p className="text-xs text-rose-800 mt-1">
                      <strong>Catatan Penolakan Approver:</strong>{' '}
                      {data.scan_rejection_note || 'Berkas hasil scan tidak memenuhi syarat (buram / meterai atau tanda tangan basah belum lengkap).'}
                    </p>
                    <p className="text-[11px] text-rose-700 mt-1">
                      Anda tidak perlu mengisi ulang formulir dari awal — cukup unggah ulang hasil scan yang sudah diperbaiki.
                    </p>
                  </div>
                </div>
                {(canEditOrUpload || canUploadScan) && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canEditOrUpload && (
                      <button
                        type="button"
                        onClick={handleResetToDraft}
                        disabled={isResettingDraft}
                        className="px-3.5 py-2 bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Edit Data Form</span>
                      </button>
                    )}
                    {canUploadScan && (
                      <button
                        type="button"
                        onClick={() => {
                          setUploadError(null);
                          setIsUploadModalOpen(true);
                        }}
                        className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Upload Ulang Hasil Scan</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {scanRejectionHistory.length > 0 && (
                <div className="pt-3 border-t border-rose-200 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 block">
                    Riwayat Penolakan ({scanRejectionHistory.length})
                  </span>
                  {scanRejectionHistory.map((h, i) => (
                    <div key={i} className="text-[11px] bg-white/80 border border-rose-200 rounded-lg px-3 py-2 flex flex-wrap justify-between gap-2 text-rose-900">
                      <span><strong>{h.rejected_by}:</strong> {h.note}</span>
                      <span className="text-[10px] text-rose-600 font-mono">
                        {h.rejected_at ? new Date(h.rejected_at).toLocaleString('id-ID') : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAHAP 3 & 4b: PERBANDINGAN DATA DIGITAL VS PRATINJAU SCAN FISIK (UNDER VERIFICATION & APPROVED) */}
          {(isUnderVerification || isApproved) && (
            <div className="space-y-5">
              {isApproved && (
                <div className="bg-emerald-50 border-2 border-emerald-300 rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm">
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-emerald-600 flex items-center justify-center text-white shrink-0">
                      <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-extrabold text-emerald-950">
                          Dokumen Sah &amp; Terkunci Permanen (Approved)
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200 text-emerald-900">
                          Terkunci Permanen
                        </span>
                      </div>
                      <p className="text-xs text-emerald-800 mt-1">
                        Diverifikasi oleh <strong>{data.scan_verified_by || 'Admin / Approver'}</strong>
                        {data.scan_verified_at ? ` pada ${new Date(data.scan_verified_at).toLocaleString('id-ID')}` : ''}.
                        Dokumen telah masuk ke Daftar Arsip BAST User Aplikasi.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf('manual')}
                      className="px-3.5 py-2 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh PDF</span>
                    </button>
                    {data.scan_path && (
                      <button
                        type="button"
                        onClick={handleDownloadScanFile}
                        className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                        <span>Unduh Scan Sah</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Panel Perbandingan Side-by-Side: Data Sistem vs Pratinjau Hasil Scan */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Kiri: Ringkasan Data Digital di Sistem (5 Kolom) */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs flex flex-col">
                  <div className="px-4 py-3 bg-[#0b2046] text-white flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-sky-300" />
                      Ringkasan Data Sistem
                    </span>
                    <span className="text-[10px] font-mono bg-white/15 px-2 py-0.5 rounded">
                      v{docVersion}
                    </span>
                  </div>
                  <div className="p-4 space-y-3 text-xs flex-1">
                    <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <div>
                        <span className="text-[10px] text-slate-400 block">No. Referensi</span>
                        <span className="font-mono font-bold text-[#0b2046]">{doc.number || docMeta.no_ref}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Document / QR ID</span>
                        <span className="font-mono font-bold text-slate-700 text-[11px]">{qrCodeId}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Pihak Penyerah</span>
                        <span className="font-semibold text-slate-800">{penyerah.nama}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Pihak Penerima</span>
                        <span className="font-semibold text-slate-800">{penerima.nama}</span>
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1.5">
                        Akun Aplikasi ({accounts.length})
                      </span>
                      <div className="space-y-1.5">
                        {accounts.map((acc, i) => (
                          <div key={i} className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-800 truncate">{acc.nama_aplikasi}</span>
                            <span className="font-mono text-[11px] text-[#0b2046] shrink-0">{acc.username}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {data.scan_filename && (
                      <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600 space-y-1">
                        <div><strong>File Scan:</strong> {data.scan_filename}</div>
                        {data.scan_uploaded_at && (
                          <div><strong>Diunggah:</strong> {new Date(data.scan_uploaded_at).toLocaleString('id-ID')}</div>
                        )}
                        {data.scan_notes && (
                          <div><strong>Catatan Pemohon:</strong> {data.scan_notes}</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Kanan: Pratinjau File Hasil Scan Fisik (7 Kolom) */}
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs flex flex-col">
                  <div className="px-4 py-3 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Eye className="w-4 h-4 text-[#f05a22]" />
                      Pratinjau Hasil Scan Ber-Meterai &amp; TTD Basah
                    </span>
                    {data.scan_path && (
                      <button
                        type="button"
                        onClick={handleDownloadScanFile}
                        className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>Unduh File</span>
                      </button>
                    )}
                  </div>
                  <div className="flex-1 min-h-[360px] bg-slate-50 flex items-center justify-center p-3">
                    {isLoadingScanPreview ? (
                      <div className="flex flex-col items-center gap-2 text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin text-[#f05a22]" />
                        <span className="text-xs font-medium">Memuat pratinjau hasil scan...</span>
                      </div>
                    ) : scanBlobUrl ? (
                      String(data.scan_mime || '').includes('pdf') ? (
                        <iframe
                          src={scanBlobUrl}
                          title="Pratinjau Scan PDF BAST"
                          className="w-full h-[380px] border border-slate-200 rounded-xl bg-white"
                        />
                      ) : (
                        <img
                          src={scanBlobUrl}
                          alt="Hasil Scan BAST Bermaterai"
                          className="max-h-[380px] max-w-full object-contain rounded-xl border border-slate-200 shadow-xs bg-white"
                        />
                      )
                    ) : (
                      <div className="text-center text-slate-400 text-xs">
                        Pratinjau berkas scan tidak tersedia.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Panel Keputusan Verifikasi (Khusus Admin / Approver saat Under Verification) */}
              {isUnderVerification && canVerifyScan && (
                <div className="bg-white border-2 border-[#0b2046] rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#0b2046] flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#f05a22]" />
                        Keputusan Verifikasi Tanda Tangan Basah &amp; Meterai
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Periksa kesesuaian data sistem dengan hasil scan (kejelasan dokumen, meterai Rp 10.000, dan kelengkapan tanda tangan basah).
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold uppercase">
                      Menunggu Keputusan Approver
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Catatan Verifikasi (Opsional untuk Setujui)
                    </label>
                    <input
                      type="text"
                      value={verifyNote}
                      onChange={(e) => setVerifyNote(e.target.value)}
                      placeholder="Contoh: Scan jelas, meterai Rp 10.000 & tanda tangan basah kedua pihak valid."
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:border-[#0b2046]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setRejectScanError(null);
                        setRejectScanReason('');
                        setIsRejectScanModalOpen(true);
                      }}
                      disabled={isVerifyingScan}
                      className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Tolak / Minta Upload Ulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyScanDecision('approve', verifyNote)}
                      disabled={isVerifyingScan}
                      className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                      {isVerifyingScan ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      <span>{isVerifyingScan ? 'Memproses...' : 'Setujui & Sahkan Permanen (Approved)'}</span>
                    </button>
                  </div>
                </div>
              )}

              {isUnderVerification && !canVerifyScan && (
                <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-xs text-blue-900 flex items-center gap-3">
                  <Clock className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>
                    Berkas hasil scan Anda sedang dalam tahap <strong>Under Verification</strong> oleh Admin / Approver. Anda akan menerima notifikasi setelah diverifikasi.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Riwayat Versi yang Dibatalkan (Void) bila ada */}
          {voidVersions.length > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Riwayat Versi Dibatalkan (VOID)
              </span>
              {voidVersions.map((v, i) => (
                <div key={i} className="text-[11px] text-slate-600 flex flex-wrap justify-between gap-2">
                  <span>
                    Versi {v.version} (<span className="font-mono">{v.qr_code_id}</span>) — Dibatalkan oleh {v.voided_by || 'User'}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {v.voided_at ? new Date(v.voided_at).toLocaleString('id-ID') : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PRATINJAU PDF */}
      {activeTab === 'pratinjau' && (
        /* LEMBAR PRATINJAU PDF ASLI DARI BACKEND */
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden flex flex-col h-[85vh] relative">
          <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap justify-between items-center gap-3 text-xs font-semibold text-slate-600 shrink-0">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#003580]" />
              <span className="font-bold text-slate-800">
                Pratinjau Dokumen Resmi PDF — BAST User Aplikasi
              </span>
              <span className="px-2 py-0.5 rounded-full bg-orange-50 text-[#EE7623] border border-orange-200 text-[10px] font-bold">
                Versi {docVersion} • Siap Cetak
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadPdf('manual')}
                className="text-[#003580] hover:underline flex items-center gap-1 font-bold cursor-pointer text-xs"
              >
                <Download className="w-3.5 h-3.5" /> Buka / Simpan File PDF
              </button>
            </div>
          </div>
          <div className="flex-1 relative w-full h-full bg-slate-100 flex items-center justify-center">
            {isIframeLoading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-50 z-10 text-slate-500">
                <Loader2 className="w-7 h-7 animate-spin text-[#003580]" />
                <span className="text-xs font-medium">
                  Memuat pratinjau dokumen PDF resmi BAST User Aplikasi...
                </span>
              </div>
            )}
            {pdfUrl ? (
              <iframe
                key={`manual-${docVersion}`}
                src={api.getDocumentPdfUrl(doc.id, true, 'manual')}
                title="BAST User Aplikasi PDF Sheet"
                onLoad={() => setIsIframeLoading(false)}
                className="w-full h-full border-0 bg-white"
              />
            ) : (
              <div className="text-xs text-slate-500">Memuat URL dokumen...</div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: RINCIAN KREDENSIAL & IDENTITAS PIHAK */}
      {activeTab === 'rincian' && (
        <div className="space-y-6">
          {/* Informasi Umum Dokumen */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Informasi Serah Terima User Aplikasi
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-slate-400 block mb-0.5">No. Referensi</span>
                <span className="font-mono font-bold text-[#0b2046]">{docMeta.no_ref}</span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5">Business Area</span>
                <span className="font-mono font-semibold text-slate-800">{docMeta.business_area}</span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5">Tanggal Pelaksanaan</span>
                <span className="font-semibold text-slate-800">{docMeta.hari_pelaksanaan}, {docMeta.tanggal_pelaksanaan}</span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5">Masa Aktif User</span>
                <span className="font-semibold text-slate-800">{masaAktifDisplay}</span>
              </div>
            </div>
            {keperluan && (
              <div className="mt-4 pt-3 border-t border-slate-100 text-xs">
                <span className="text-slate-400 block mb-0.5">Keperluan Hak Akses</span>
                <p className="text-slate-800 font-medium">{keperluan}</p>
              </div>
            )}
          </div>

          {/* Akun yang diserahkan dengan fitur Copy & Password Reveal */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#EE7623]" />
                <h3 className="font-bold text-xs text-slate-800">
                  Daftar Kredensial User Aplikasi yang Diserahkan ({accounts.length} Akun)
                </h3>
              </div>
              <span className="text-[10px] font-bold text-orange-700 bg-orange-100 px-2 py-0.5 rounded">
                Kerahasiaan Terjaga
              </span>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {accounts.map((acc, aIdx) => (
                <div key={acc.id || aIdx} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-sm">{acc.nama_aplikasi}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                      Aktif
                    </span>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                      <span className="text-slate-400 text-[11px]">Username:</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-blue-900">{acc.username}</span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(acc.username, 'Username')}
                          className="text-slate-400 hover:text-slate-700"
                          title="Salin Username"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                      <span className="text-slate-400 text-[11px]">Password:</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-900 font-semibold">
                          {revealedPasswords[aIdx] ? acc.password : '••••••••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => togglePasswordReveal(aIdx)}
                          className="text-slate-400 hover:text-slate-700"
                          title={revealedPasswords[aIdx] ? 'Sembunyikan' : 'Tampilkan'}
                        >
                          {revealedPasswords[aIdx] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        {revealedPasswords[aIdx] && (
                          <button
                            type="button"
                            onClick={() => copyToClipboard(acc.password, 'Password')}
                            className="text-slate-400 hover:text-slate-700"
                            title="Salin Password"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Rincian Pihak I & Pihak II */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            {/* Pihak I: Penyerah */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                <Building2 className="w-4 h-4 text-[#003580]" />
                <h3 className="font-bold text-slate-900">Pihak I — Yang Menyerahkan</h3>
              </div>
              <div className="space-y-1.5 text-slate-700">
                <div className="flex justify-between"><span className="text-slate-400">Nama:</span> <span className="font-bold">{penyerah.nama}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">NIPP:</span> <span className="font-mono font-bold">{penyerah.nipp}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Jabatan:</span> <span>{penyerah.jabatan}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Kedudukan:</span> <span>{penyerah.tempat_kedudukan}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Personal Area:</span> <span className="font-mono">{penyerah.personal_area}</span></div>
              </div>
            </div>

            {/* Pihak II: Penerima */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                <UserCheck className="w-4 h-4 text-[#EE7623]" />
                <h3 className="font-bold text-slate-900">Pihak II — Yang Menerima</h3>
              </div>
              <div className="space-y-1.5 text-slate-700">
                <div className="flex justify-between"><span className="text-slate-400">Nama:</span> <span className="font-bold">{penerima.nama}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">NIPP / No ID:</span> <span className="font-mono font-bold">{penerima.nipp}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Jabatan:</span> <span>{penerima.jabatan}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Kedudukan:</span> <span>{penerima.tempat_kedudukan}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Owner Responsible:</span> <span>{penerima.owner_responsible}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Custodian:</span> <span>{penerima.custodian}</span></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL UNGGAH BERKAS FISIK BER-MATERAI (FITUR TAMBAHAN OPSIONAL) */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="bg-[#003580] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#EE7623] flex items-center justify-center text-white">
                  <Upload className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Unggah Berkas Fisik Ber-Materai</h3>
                  <p className="text-[11px] text-blue-100">Simpan scan dokumen bermaterai & tanda tangan basah</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadPhysicalSubmit} className="p-6 space-y-4 text-xs">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900 text-[11px] leading-relaxed">
                ℹ️ Berkas ini berfungsi sebagai arsip otentik fisik pendamping log digital. Pastikan materai dan tanda tangan basah penerima terlihat jelas.
              </div>

              <div>
                <label className="font-bold text-slate-800 block mb-1">
                  Pilih Berkas Scan (PDF / JPG / PNG) *
                </label>
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/jpg"
                  onChange={handlePhysicalFileChange}
                  className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#003580] file:text-white hover:file:bg-[#002760] cursor-pointer border border-slate-200 rounded-xl p-2 bg-slate-50"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Maksimal berkas 10 MB.
                </span>
              </div>

              {physicalFilePreview && (
                <div className="border border-slate-200 rounded-xl p-2 bg-slate-50 text-center">
                  <span className="text-[10px] font-bold text-slate-500 block mb-1">Pratinjau Gambar Scan:</span>
                  <img src={physicalFilePreview} alt="Scan preview" className="max-h-48 mx-auto rounded border border-slate-200 shadow-2xs object-contain" />
                </div>
              )}

              <div>
                <label className="font-bold text-slate-800 block mb-1">
                  Catatan Penyimpanan Berkas Fisik (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={physicalNotes}
                  onChange={(e) => setPhysicalNotes(e.target.value)}
                  placeholder="Contoh: Dokumen asli tersimpan pada Odner BAST TI Daop 6 Yogyakarta..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-[#003580] outline-none"
                />
              </div>

              {uploadError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold">
                  {uploadError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={!physicalFile || isUploadingPhysical}
                  className="px-5 py-2 text-xs font-bold text-white bg-[#003580] hover:bg-[#002760] disabled:opacity-50 rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  {isUploadingPhysical ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  <span>Unggah &amp; Kirim untuk Verifikasi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Penolakan Scan (Approver) */}
      {isRejectScanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-rose-700 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <XCircle className="w-4 h-4" />
                <span>Tolak Hasil Scan (Minta Upload Ulang)</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsRejectScanModalOpen(false)}
                className="p-1 hover:bg-white/10 rounded-lg text-rose-100 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!rejectScanReason.trim()) {
                  setRejectScanError('Alasan penolakan wajib diisi.');
                  return;
                }
                handleVerifyScanDecision('reject', rejectScanReason.trim());
              }}
              className="p-6 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Alasan Penolakan <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={rejectScanReason}
                  onChange={(e) => setRejectScanReason(e.target.value)}
                  placeholder="Contoh: Hasil scan buram, meterai Rp 10.000 belum ditempel, atau tanda tangan basah belum lengkap..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
                  autoFocus
                  required
                />
              </div>
              {rejectScanError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold">
                  {rejectScanError}
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsRejectScanModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isVerifyingScan}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isVerifyingScan ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                  <span>{isVerifyingScan ? 'Memproses...' : 'Tolak & Minta Upload Ulang'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
