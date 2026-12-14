import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  User, 
  ShieldCheck, 
  Key, 
  Upload, 
  Trash2, 
  CheckCircle, 
  AlertCircle, 
  RefreshCw, 
  PenTool, 
  Eraser,
  Lock,
  Building,
  Check,
  Info,
  Database,
  Search,
  Filter,
  RotateCcw,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { api } from '../services/api';
import MasterImportActions from '../components/MasterImportActions';
import { normalizeMasterAsset, getStatusCiBadge } from '../components/MasterAssetPickerModal';

export default function PengaturanPage({ user, onProfileUpdated }) {
  const [currentUser, setCurrentUser] = useState(user || null);
  const [isLoading, setIsLoading] = useState(true);
  
  // Signature States
  const [signatureMode, setSignatureMode] = useState('draw'); // 'draw' | 'upload'
  const [signaturePreview, setSignaturePreview] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [hasDrawnSignature, setHasDrawnSignature] = useState(false);
  const [hasServerSignature, setHasServerSignature] = useState(false);
  const [serverSignatureUrl, setServerSignatureUrl] = useState(null);
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);

  // Canvas drawing helpers
  const getCanvasCoords = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const startDrawing = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture?.(e.pointerId);
    const ctx = canvas.getContext('2d');
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b2046';
    const { x, y } = getCanvasCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
    setHasDrawnSignature(true);
    setErrorMsg(null);
  };

  const draw = (e) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCanvasCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && hasDrawnSignature) {
      setSignaturePreview(canvas.toDataURL('image/png'));
    }
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawnSignature(false);
    if (signatureMode === 'draw') {
      setSignaturePreview(null);
    }
  };

  const handleSwitchSignatureMode = (mode) => {
    setSignatureMode(mode);
    setErrorMsg(null);
    if (mode === 'draw') {
      setSelectedFile(null);
      const fileInput = document.getElementById('input-file-settings-signature');
      if (fileInput) fileInput.value = '';
      setSignaturePreview(null);
      setHasDrawnSignature(false);
    } else {
      handleClearCanvas();
    }
  };

  // PIN States
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');

  // Status Alerts
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  // PIN Test verification state
  const [testPin, setTestPin] = useState('');
  const [testPinResult, setTestPinResult] = useState(null);

  // Master Aset state (for Super Admin)
  const [assetsList, setAssetsList] = useState([]);
  const [isLoadingAssets, setIsLoadingAssets] = useState(false);
  const [assetSearch, setAssetSearch] = useState('');
  const [assetStatusFilter, setAssetStatusFilter] = useState('all');
  const [assetTypeFilter, setAssetTypeFilter] = useState('all');
  const [assetSiteFilter, setAssetSiteFilter] = useState('all');

  const isSuperAdmin = (currentUser?.role || user?.role) === 'super_admin';

  const loadMasterAssets = async (q = '') => {
    setIsLoadingAssets(true);
    try {
      const res = await api.getAssets(q);
      const list = Array.isArray(res) ? res : (res?.data || []);
      setAssetsList(list.map(normalizeMasterAsset));
    } catch (err) {
      console.warn('Gagal memuat daftar master aset:', err);
    } finally {
      setIsLoadingAssets(false);
    }
  };

  // Hitung jumlah aset per status CI untuk filter pill
  const statusCounts = useMemo(() => {
    const counts = {
      all: assetsList.length,
      deployed: 0,
      eol: 0,
      inventory: 0,
      repair: 0,
      on_loan: 0,
      destroyed: 0,
    };
    assetsList.forEach((a) => {
      const s = String(a.status_ci || '').toLowerCase().trim();
      if (a.is_destroyed || s === 'destroyed' || s === 'dimusnahkan') {
        counts.destroyed++;
      } else if (s === 'deployed') {
        counts.deployed++;
      } else if (s === 'end of life') {
        counts.eol++;
      } else if (s === 'in inventory') {
        counts.inventory++;
      } else if (s === 'in repair') {
        counts.repair++;
      } else if (s === 'on loan') {
        counts.on_loan++;
      }
    });
    return counts;
  }, [assetsList]);

  // Daftar unik site/lokasi dari data yang ada
  const uniqueSites = useMemo(() => {
    const set = new Set();
    assetsList.forEach((a) => {
      if (a.site && a.site.trim()) set.add(a.site.trim());
    });
    return Array.from(set).sort();
  }, [assetsList]);

  // Filter aset berdasarkan pencarian teks, status CI, jenis aset, dan lokasi/site
  const filteredAssetsList = useMemo(() => {
    return assetsList.filter((a) => {
      // 1. Filter status CI
      if (assetStatusFilter !== 'all') {
        const normFilter = assetStatusFilter.toLowerCase();
        const normStatus = String(a.status_ci || '').toLowerCase().trim();
        const isDestroyed = Boolean(a.is_destroyed || normStatus === 'destroyed' || normStatus === 'dimusnahkan');

        if (normFilter === 'destroyed') {
          if (!isDestroyed) return false;
        } else {
          if (isDestroyed || normStatus !== normFilter) return false;
        }
      }

      // 2. Filter Jenis / Tier 1 (Fisik, Jaringan, Informasi)
      if (assetTypeFilter !== 'all') {
        const normType = String(a.jenis_aset || a.tipe || a.tier_1 || '').toLowerCase();
        if (!normType.includes(assetTypeFilter.toLowerCase())) {
          return false;
        }
      }

      // 3. Filter Site / Lokasi
      if (assetSiteFilter !== 'all') {
        if ((a.site || '').trim() !== assetSiteFilter) return false;
      }

      // 4. Filter text search query
      const q = assetSearch.toLowerCase().trim();
      if (!q) return true;
      return (
        (a.ci_id || '').toLowerCase().includes(q) ||
        (a.product_name || '').toLowerCase().includes(q) ||
        (a.manufacturer || '').toLowerCase().includes(q) ||
        (a.serial_number || '').toLowerCase().includes(q) ||
        (a.status_ci || '').toLowerCase().includes(q) ||
        (a.tier_1 || '').toLowerCase().includes(q) ||
        (a.jenis_aset || '').toLowerCase().includes(q) ||
        (a.tier_2 || '').toLowerCase().includes(q) ||
        (a.tier_3 || '').toLowerCase().includes(q) ||
        (a.company || '').toLowerCase().includes(q) ||
        (a.site || '').toLowerCase().includes(q)
      );
    });
  }, [assetsList, assetSearch, assetStatusFilter, assetTypeFilter, assetSiteFilter]);

  const hasActiveFilters = Boolean(
    assetSearch.trim() ||
    assetStatusFilter !== 'all' ||
    assetTypeFilter !== 'all' ||
    assetSiteFilter !== 'all'
  );

  const resetAssetFilters = () => {
    setAssetSearch('');
    setAssetStatusFilter('all');
    setAssetTypeFilter('all');
    setAssetSiteFilter('all');
  };

  // Load user profile & signature
  const loadProfile = async (bustCache = false) => {
    setIsLoading(true);
    try {
      const res = await api.getMe();
      if (res?.user) {
        setCurrentUser(res.user);
        if (res.user.has_signature || res.user.signature_path) {
          setHasServerSignature(true);
          setServerSignatureUrl(api.getSignatureUrl(bustCache));
        } else {
          setHasServerSignature(false);
          setServerSignatureUrl(null);
        }
      }
    } catch (err) {
      console.error('Failed to load profile:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  useEffect(() => {
    if (isSuperAdmin) {
      loadMasterAssets();
    }
  }, [isSuperAdmin]);

  // Handle file select
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const ext = file.name.split('.').pop()?.toLowerCase();
      const validExts = ['png', 'jpg', 'jpeg', 'webp'];
      const validMimes = ['image/png', 'image/jpeg', 'image/jpg', 'image/x-png', 'image/webp'];

      if (!validExts.includes(ext) && !validMimes.includes(file.type)) {
        setErrorMsg('Format file harus berupa gambar PNG, JPG, atau JPEG.');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setErrorMsg('Ukuran file maksimal 5 MB.');
        return;
      }
      setSelectedFile(file);
      setErrorMsg(null);

      const reader = new FileReader();
      reader.onload = (event) => {
        setSignaturePreview(event.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Submit Signature & PIN
  const handleSaveSignatureAndPin = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (pin && pin !== pinConfirm) {
      setErrorMsg('Konfirmasi PIN tidak cocok dengan PIN yang dimasukkan.');
      return;
    }

    if (pin && (pin.length < 4 || pin.length > 8 || !/^\d+$/.test(pin))) {
      setErrorMsg('PIN harus berupa 4 sampai 8 digit angka.');
      return;
    }

    const hasNewDraw = signatureMode === 'draw' && hasDrawnSignature && canvasRef.current;
    const hasNewUpload = signatureMode === 'upload' && Boolean(selectedFile);

    if (!hasNewDraw && !hasNewUpload && !pin) {
      setErrorMsg('Silakan goreskan tanda tangan, pilih file gambar tanda tangan baru, atau masukkan PIN baru untuk disimpan.');
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      if (hasNewDraw) {
        const blob = await new Promise((resolve) =>
          canvasRef.current.toBlob(resolve, 'image/png')
        );
        if (blob) {
          formData.append('signature', blob, 'signature_draw.png');
        }
      } else if (hasNewUpload) {
        formData.append('signature', selectedFile);
      }
      if (pin) {
        formData.append('pin', pin);
      }

      const res = await api.uploadSignature(formData);
      setSuccessMsg(res?.message || 'Pengaturan tanda tangan digital dan PIN berhasil disimpan!');

      setSelectedFile(null);
      setSignaturePreview(null);
      handleClearCanvas();
      setPin('');
      setPinConfirm('');
      
      // Reset input file element
      const fileInput = document.getElementById('input-file-settings-signature');
      if (fileInput) fileInput.value = '';

      // Reload profile dengan cache busting
      await loadProfile(true);
      if (onProfileUpdated) onProfileUpdated();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menyimpan pengaturan tanda tangan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete signature from profile
  const handleDeleteSignature = async () => {
    if (!window.confirm('Apakah Anda yakin ingin menghapus tanda tangan digital tersimpan? Dokumen selanjutnya akan menggunakan stempel digital default KAI.')) {
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await api.deleteSignature();
      setHasServerSignature(false);
      setServerSignatureUrl(null);
      setSuccessMsg('Tanda tangan digital berhasil dihapus dari profil.');
      await loadProfile(true);
      if (onProfileUpdated) onProfileUpdated();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menghapus tanda tangan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Test PIN via server verification
  const handleTestPinVerification = async () => {
    setTestPinResult(null);
    if (!testPin.trim()) {
      setTestPinResult({ valid: false, message: 'Masukkan PIN terlebih dahulu untuk diuji.' });
      return;
    }

    try {
      const res = await api.verifyPin(testPin.trim());
      setTestPinResult({ valid: res.valid, message: res.message });
    } catch (err) {
      setTestPinResult({ valid: false, message: err.message || 'Gagal memverifikasi PIN.' });
    }
  };

  if (isLoading) {
    return (
      <div className="w-full max-w-5xl mx-auto py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-[#f05a22]" />
        <span className="text-sm font-semibold">Memuat pengaturan profil dan tanda tangan...</span>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 pb-16">
      {/* 1. Header Page Title */}
      <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <nav className="text-xs text-slate-400 mb-1 flex items-center gap-1.5 font-medium">
            <span>Beranda</span>
            <span>/</span>
            <span className="text-slate-600 font-bold">Pengaturan Akun & e-Sign</span>
          </nav>
          <h1 className="text-2xl font-black text-[#0b2046] tracking-tight flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-[#f05a22]" />
            Pengaturan Tanda Tangan Digital (e-Sign) & PIN
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Unggah tanda tangan resmi Anda satu kali di sini. Saat memverifikasi dokumen di kemudian hari, Anda cukup memasukkan PIN autentikasi tanpa perlu mengunggah ulang.
          </p>
        </div>
      </div>

      {/* 2. Feedback Alerts */}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl flex items-center gap-3 text-xs font-semibold animate-in fade-in">
          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="ml-auto font-bold text-emerald-600">✕</button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl flex items-center gap-3 text-xs font-semibold animate-in fade-in">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="ml-auto font-bold text-rose-600">✕</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Kolom Kiri: Informasi Akun Pejabat (4 Kolom) */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
              <div className="w-12 h-12 rounded-2xl bg-[#0b2046] text-white flex items-center justify-center font-black text-base shadow-sm">
                {currentUser?.nama?.slice(0, 2).toUpperCase() || currentUser?.name?.slice(0, 2).toUpperCase() || 'KAI'}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-extrabold text-[#0b2046] truncate">
                  {currentUser?.nama || currentUser?.name || 'Pejabat Verifikator'}
                </h3>
                <p className="text-[11px] text-slate-500 font-mono">
                  NIP: {currentUser?.nip || '-'}
                </p>
                <span className="inline-block mt-1 px-2 py-0.5 rounded text-[9px] font-extrabold uppercase bg-orange-100 text-[#f05a22]">
                  {currentUser?.role || 'Verifikator'}
                </span>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Jabatan Kedinasan</span>
                <span className="font-semibold text-slate-800">
                  {currentUser?.jabatan?.nama || currentUser?.jabatan?.name || currentUser?.jabatan || 'Asisten Manager TI'}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Unit Kerja / Daop</span>
                <span className="font-semibold text-slate-800">
                  {currentUser?.unit_kerja || 'Unit Kantor Pusat'}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Status Sertifikasi Digital</span>
                <div className="mt-1 flex items-center gap-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg text-[11px] font-bold">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Terotentikasi SSO KAI</span>
                </div>
              </div>
            </div>
          </section>

          {/* Quick Info Box */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4.5 text-xs text-blue-900 space-y-2">
            <h4 className="font-bold flex items-center gap-1.5 text-xs text-blue-950">
              <Info className="w-4 h-4 text-blue-600" />
              SOP Tanda Tangan Sekali Unggah
            </h4>
            <p className="text-[11px] text-blue-800/90 leading-relaxed">
              Setelah tanda tangan tersimpan di akun Anda, sistem akan secara otomatis menempelkan tanda tangan resmi ini ke setiap berkas disposisi yang Anda setujui. Anda hanya perlu mengonfirmasi PIN verifikasi.
            </p>
          </div>

          {/* Kotak Pengujian PIN Cepat */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <Key className="w-4 h-4 text-[#f05a22]" />
              <h4 className="text-xs font-bold text-[#0b2046]">Uji Coba Validasi PIN Cepat</h4>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Ketikkan PIN Anda untuk memverifikasi kesiapan PIN sebelum mengesahkan dokumen:
            </p>

            <div className="flex items-center gap-2">
              <input
                type="password"
                maxLength={8}
                value={testPin}
                onChange={(e) => setTestPin(e.target.value)}
                placeholder="Masukkan PIN..."
                className="flex-1 min-w-0 text-xs font-mono font-bold py-2 px-3 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#f05a22]"
              />
              <button
                type="button"
                onClick={handleTestPinVerification}
                className="px-3.5 py-2 text-xs font-bold text-white bg-[#0b2046] hover:bg-[#143061] rounded-xl transition-colors shrink-0 cursor-pointer"
              >
                Verifikasi
              </button>
            </div>

            {testPinResult && (
              <div className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                testPinResult.valid ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-rose-50 border border-rose-200 text-rose-800'
              }`}>
                <span>{testPinResult.message}</span>
              </div>
            )}
          </section>
        </div>

        {/* Kolom Kanan: Pengaturan File Tanda Tangan & PIN (8 Kolom) */}
        <div className="lg:col-span-8 space-y-6">
          <form onSubmit={handleSaveSignatureAndPin} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="border-l-4 border-[#f05a22] px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-2">
                  <PenTool className="w-4 h-4 text-[#f05a22]" />
                  Kelola Tanda Tangan Resmi
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Pratinjau, unggah berkas tanda tangan baru, dan atur PIN pengesahan dokumen
                </p>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                hasServerSignature 
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}>
                {hasServerSignature ? '✓ Tanda Tangan Aktif' : 'Belum Ada Tanda Tangan'}
              </span>
            </div>

            <div className="p-6 space-y-6">
              {/* Bagian 1: Pratinjau Tanda Tangan Saat Ini */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-2">
                  Pratinjau Tanda Tangan Digital Tersimpan:
                </label>

                <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/50 flex flex-col sm:flex-row items-center gap-6">
                  {/* Visualizer Box dengan background kotak transparan (checkerboard) */}
                  <div className="w-56 h-32 rounded-xl border border-slate-300 bg-white flex items-center justify-center p-3 shadow-inner relative overflow-hidden shrink-0"
                    style={{
                      backgroundImage: 'radial-gradient(#e2e8f0 1px, transparent 1px)',
                      backgroundSize: '12px 12px'
                    }}
                  >
                    {signaturePreview ? (
                      <img src={signaturePreview} alt="Signature New Preview" className="max-h-full max-w-full object-contain" />
                    ) : hasServerSignature && serverSignatureUrl ? (
                      <img 
                        src={serverSignatureUrl} 
                        alt="Signature Server" 
                        className="max-h-full max-w-full object-contain" 
                        onError={(e) => { 
                          console.warn('Signature image failed to render'); 
                        }} 
                      />
                    ) : (
                      <div className="text-center p-2">
                        <PenTool className="w-8 h-8 text-slate-300 mx-auto mb-1" />
                        <span className="text-[10px] text-slate-400 font-medium block">Belum ada file tanda tangan tersimpan</span>
                      </div>
                    )}

                    {signaturePreview && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded text-[8px] font-black uppercase bg-[#f05a22] text-white">
                        Baru
                      </span>
                    )}
                  </div>

                  <div className="flex-1 space-y-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {hasServerSignature ? 'Tanda Tangan Terdaftar Resmi' : 'Menggunakan Stempel Digital Default'}
                      </span>
                      {hasServerSignature && (
                        <span className="text-emerald-600 font-extrabold flex items-center gap-1 text-[11px]">
                          <Check className="w-3.5 h-3.5" /> Aktif
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {hasServerSignature
                        ? 'Tanda tangan di atas akan dibubuhkan otomatis pada lembar Berita Acara Pemusnahan setiap kali Anda menyetujui berkas menggunakan PIN Anda.'
                        : 'Saat ini akun Anda belum mengunggah file tanda tangan. Silakan unggah tanda tangan basah hasil scan Anda di bawah ini.'}
                    </p>
                    {hasServerSignature && (
                      <button
                        type="button"
                        onClick={handleDeleteSignature}
                        disabled={isSubmitting}
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-600 hover:text-rose-800 hover:underline pt-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus & Reset Tanda Tangan</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Bagian 2: Pilihan Gores Langsung atau Upload Gambar */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <PenTool className="w-4 h-4 text-[#f05a22]" />
                    <span>Buat / Perbarui Tanda Tangan Digital:</span>
                  </label>

                  {/* Mode Switcher: Gores Langsung vs Upload Gambar */}
                  <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => handleSwitchSignatureMode('draw')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                        signatureMode === 'draw'
                          ? 'bg-[#0b2046] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      <span>Gores Langsung</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchSignatureMode('upload')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                        signatureMode === 'upload'
                          ? 'bg-[#0b2046] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Gambar</span>
                    </button>
                  </div>
                </div>

                {signatureMode === 'draw' ? (
                  <div className="space-y-2">
                    <div className="relative rounded-xl border-2 border-dashed border-slate-300 bg-white overflow-hidden">
                      <canvas
                        ref={canvasRef}
                        width={600}
                        height={180}
                        onPointerDown={startDrawing}
                        onPointerMove={draw}
                        onPointerUp={stopDrawing}
                        onPointerLeave={stopDrawing}
                        className="w-full h-44 touch-none cursor-crosshair block"
                      />
                      {!hasDrawnSignature && (
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400">
                          <PenTool className="w-6 h-6 mb-1 opacity-50" />
                          <span className="text-xs font-medium">Goreskan tanda tangan Anda di sini</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] text-slate-400">
                        Goresan akan disimpan otomatis sebagai PNG transparan saat Anda klik <strong>Simpan Tanda Tangan &amp; PIN</strong>.
                      </p>
                      <button
                        type="button"
                        onClick={handleClearCanvas}
                        disabled={!hasDrawnSignature}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
                      >
                        <Eraser className="w-3.5 h-3.5" />
                        <span>Bersihkan Kanvas</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="file"
                      id="input-file-settings-signature"
                      accept="image/png,image/jpeg"
                      onChange={handleFileChange}
                      className="w-full text-xs text-slate-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-orange-50 file:text-[#f05a22] hover:file:bg-orange-100 cursor-pointer border border-slate-300 rounded-xl p-1 bg-white"
                    />
                    <p className="text-[11px] text-slate-400">
                      <strong>Tips:</strong> Disarankan menggunakan file <strong>.PNG transparan</strong> atau JPG agar tampilan tanda tangan pada lembar dokumen menyatu rapi.
                    </p>
                  </div>
                )}
              </div>

              {/* Bagian 3: Pengaturan PIN Keamanan Otorisasi */}
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                    <Key className="w-4 h-4 text-[#f05a22]" />
                    <span>PIN Keamanan Autentikasi e-Sign:</span>
                  </label>
                  <p className="text-[11px] text-slate-500 mb-3">
                    PIN ini akan diminta setiap kali Anda menyetujui dokumen untuk mencegah penyalahgunaan wewenang tanda tangan. (PIN bawaan default pengujian: <strong className="font-mono text-slate-800">123456</strong> atau password akun).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="pin-input" className="block text-[11px] font-bold text-slate-700 mb-1">
                      Atur PIN Baru (4–8 Digit Angka):
                    </label>
                    <input
                      id="pin-input"
                      type="password"
                      maxLength={8}
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Masukkan PIN baru"
                      className="w-full text-xs font-mono font-bold tracking-wider py-2 px-3 rounded-xl border border-slate-300 focus:border-[#f05a22] focus:ring-1 focus:ring-orange-100"
                    />
                  </div>

                  <div>
                    <label htmlFor="pin-confirm-input" className="block text-[11px] font-bold text-slate-700 mb-1">
                      Konfirmasi Ulang PIN Baru:
                    </label>
                    <input
                      id="pin-confirm-input"
                      type="password"
                      maxLength={8}
                      value={pinConfirm}
                      onChange={(e) => setPinConfirm(e.target.value)}
                      placeholder="Ketik ulang PIN baru"
                      className="w-full text-xs font-mono font-bold tracking-wider py-2 px-3 rounded-xl border border-slate-300 focus:border-[#f05a22] focus:ring-1 focus:ring-orange-100"
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="submit"
                  id="btn-save-signature-settings"
                  disabled={
                    isSubmitting ||
                    (!(signatureMode === 'draw' && hasDrawnSignature) &&
                      !(signatureMode === 'upload' && selectedFile) &&
                      !pin)
                  }
                  className="px-6 py-2.5 rounded-xl text-white font-bold text-xs bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-white" />
                      <span>Menyimpan Pengaturan...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 text-white" />
                      <span>Simpan Tanda Tangan & PIN</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Bagian Full-Width Khusus Super Admin: Manajemen & Import Master Aset TI */}
      {isSuperAdmin && (
        <section className="w-full bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="border-l-4 border-[#0b2046] px-6 py-4 bg-white border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-[#0b2046] uppercase tracking-wider flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#f05a22]" />
                  Manajemen &amp; Import Master Aset TI
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-[#0b2046] border border-blue-200">
                  Khusus Super Admin
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Kelola basis data Master Aset TI, unduh template, atau import file CSV / XLSX / JSON.
              </p>
            </div>

            <div className="shrink-0">
              <MasterImportActions
                module="assets"
                label="Master Aset"
                onImported={(res) => {
                  setSuccessMsg(res?.message || 'Data Master Aset berhasil diimport ke sistem.');
                  loadMasterAssets(assetSearch);
                }}
              />
            </div>
          </div>

          <div className="p-6 space-y-4">
                {/* 1. Pill Filter Status CI */}
                <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100/80 rounded-2xl border border-slate-200/80">
                  <span className="text-[11px] font-bold text-slate-500 px-2 py-1 flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5 text-slate-400" />
                    <span>Status CI:</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setAssetStatusFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      assetStatusFilter === 'all'
                        ? 'bg-[#0b2046] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    Semua ({statusCounts.all})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetStatusFilter('Deployed')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      assetStatusFilter === 'Deployed'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-emerald-800 hover:bg-emerald-50'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Deployed ({statusCounts.deployed})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetStatusFilter('End of Life')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      assetStatusFilter === 'End of Life'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-amber-800 hover:bg-amber-50'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    <span>End of Life ({statusCounts.eol})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetStatusFilter('In Inventory')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      assetStatusFilter === 'In Inventory'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-sky-800 hover:bg-sky-50'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                    <span>In Inventory ({statusCounts.inventory})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetStatusFilter('In Repair')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      assetStatusFilter === 'In Repair'
                        ? 'bg-orange-600 text-white shadow-xs'
                        : 'text-orange-800 hover:bg-orange-50'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                    <span>In Repair ({statusCounts.repair})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetStatusFilter('On Loan')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      assetStatusFilter === 'On Loan'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-purple-800 hover:bg-purple-50'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                    <span>On Loan ({statusCounts.on_loan})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetStatusFilter('Destroyed')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      assetStatusFilter === 'Destroyed'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-rose-700 hover:bg-rose-50'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    <span>Destroyed ({statusCounts.destroyed})</span>
                  </button>
                </div>

                {/* 2. Filter Bar: Pencarian, Dropdown Jenis, Dropdown Lokasi/Site, dan Tombol Reset */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                  <div className="md:col-span-5 relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={assetSearch}
                      onChange={(e) => setAssetSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          loadMasterAssets(assetSearch);
                        }
                      }}
                      placeholder="Cari CI ID, nama aset, merk/tipe, SN, atau lokasi..."
                      className="w-full pl-9 pr-8 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-[#f05a22]"
                    />
                    {assetSearch && (
                      <button
                        type="button"
                        onClick={() => setAssetSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="md:col-span-3">
                    <select
                      value={assetTypeFilter}
                      onChange={(e) => setAssetTypeFilter(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-[#f05a22] text-slate-700 font-medium"
                    >
                      <option value="all">Semua Jenis / Tier 1</option>
                      <option value="Fisik">Fisik (Hardware)</option>
                      <option value="Jaringan">Jaringan (Network)</option>
                      <option value="Informasi">Informasi (Software / Lisensi)</option>
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <select
                      value={assetSiteFilter}
                      onChange={(e) => setAssetSiteFilter(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-[#f05a22] text-slate-700 font-medium"
                    >
                      <option value="all">Semua Lokasi / Site ({uniqueSites.length})</option>
                      {uniqueSites.map((site) => (
                        <option key={site} value={site}>
                          {site}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-1 flex items-center gap-1.5 justify-end">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetAssetFilters}
                        title="Reset Semua Filter"
                        className="p-2 text-slate-500 hover:text-rose-600 bg-white border border-slate-200 hover:border-rose-300 rounded-xl transition-colors"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => loadMasterAssets(assetSearch)}
                      disabled={isLoadingAssets}
                      title="Segarkan Data dari Server"
                      className="p-2 text-slate-700 hover:text-[#0b2046] bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                    >
                      <RefreshCw className={`w-4 h-4 ${isLoadingAssets ? 'animate-spin text-[#f05a22]' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* 3. Baris Ringkasan Hasil Filter */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-700">
                      Menampilkan <strong className="text-slate-900">{filteredAssetsList.length}</strong> dari {assetsList.length} master aset
                    </span>
                    {hasActiveFilters && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        Filter aktif
                      </span>
                    )}
                  </div>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetAssetFilters}
                      className="text-[11px] font-semibold text-[#f05a22] hover:underline"
                    >
                      Reset filter
                    </button>
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="max-h-[460px] overflow-auto">
                    <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                      <thead className="bg-[#eef2f7] text-slate-600 font-bold border-b border-slate-200 text-[11px] uppercase tracking-wide sticky top-0 z-10">
                        <tr>
                          <th className="py-3 px-3.5 w-12 text-center">No</th>
                          <th className="py-3 px-3.5">CI ID</th>
                          <th className="py-3 px-3.5">Nama Aset</th>
                          <th className="py-3 px-3.5">Manufacturer</th>
                          <th className="py-3 px-3.5">Serial Number</th>
                          <th className="py-3 px-3.5">Status CI</th>
                          <th className="py-3 px-3.5">Kategori</th>
                          <th className="py-3 px-3.5">Tier 2</th>
                          <th className="py-3 px-3.5">Tier 3</th>
                          <th className="py-3 px-3.5">Perusahaan</th>
                          <th className="py-3 px-3.5">Site / Lokasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {isLoadingAssets ? (
                          <tr>
                            <td colSpan={11} className="py-8 text-center text-slate-400">
                              Memuat data Master Aset...
                            </td>
                          </tr>
                        ) : assetsList.length === 0 ? (
                          <tr>
                            <td colSpan={11} className="py-8 text-center text-slate-400">
                              Belum ada data Master Aset atau tidak ditemukan. Silakan gunakan tombol <strong>Import Master Aset</strong> di atas.
                            </td>
                          </tr>
                        ) : filteredAssetsList.length === 0 ? (
                          <tr>
                            <td colSpan={11} className="py-8 text-center text-slate-400 space-y-2">
                              <div>Tidak ada data aset yang cocok dengan filter yang dipilih.</div>
                              <button
                                type="button"
                                onClick={resetAssetFilters}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#f05a22] bg-orange-50 border border-orange-200 rounded-lg hover:bg-orange-100"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reset Semua Filter</span>
                              </button>
                            </td>
                          </tr>
                        ) : (
                          filteredAssetsList
                            .map((asset, idx) => (
                              <tr key={asset.id || idx} className="hover:bg-slate-50/80">
                                <td className="py-2.5 px-3 text-center text-slate-400 font-bold">{idx + 1}</td>
                                <td className="py-2.5 px-3 font-mono font-bold text-[#0b2046] whitespace-nowrap">
                                  {asset.ci_id || '-'}
                                </td>
                                <td className="py-2.5 px-3 font-semibold text-slate-800">
                                  {asset.product_name || '-'}
                                </td>
                                <td className="py-2.5 px-3 text-slate-700">
                                  {asset.manufacturer || '-'}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-slate-700">
                                  {asset.serial_number || '-'}
                                </td>
                                <td className="py-2.5 px-3">
                                  {(() => {
                                    const badge = getStatusCiBadge(asset.status_ci, asset.is_destroyed);
                                    return (
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] border whitespace-nowrap inline-flex items-center gap-1.5 ${badge.badgeClass}`}
                                      >
                                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                                        {badge.label}
                                      </span>
                                    );
                                  })()}
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 whitespace-nowrap">
                                    {asset.tier_1_display}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-slate-600">
                                  {asset.tier_2 || '-'}
                                </td>
                                <td className="py-2.5 px-3 text-slate-600">
                                  {asset.tier_3 || '-'}
                                </td>
                                <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                                  {asset.company || '-'}
                                </td>
                                <td className="py-2.5 px-3 text-slate-700 font-medium whitespace-nowrap">
                                  {asset.site || '-'}
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>
          )}
    </div>
  );
}
