import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  Plus,
  Database,
  Search,
  Trash2,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Lock,
  PenTool,
  Eraser,
  KeyRound,
  Send,
  Info,
  Edit3,
  Upload,
  X,
  Layers,
} from 'lucide-react';
import { api } from '../services/api';
import DocumentImportActions from '../components/DocumentImportActions';
import MasterImportActions from '../components/MasterImportActions';
import { normalizeMasterAsset, getStatusCiBadge } from '../components/MasterAssetPickerModal';
import Dsp01PullModal from '../components/Dsp01PullModal';

// Class util agar konsisten dengan form pemusnahan & BAST Aplikasi
const underlineInput =
  'flex-1 px-2 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium text-black';
const boxInput =
  'w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:outline-none focus:border-black text-black';

const todayIso = () => new Date().toISOString().split('T')[0];

const newItemRow = (n = 1) => ({
  id: Date.now() + Math.floor(Math.random() * 1000),
  nama_barang: '',
  brand_series: '',
  no_inventaris: `INV-${String(n).padStart(3, '0')}`,
  serial_number: '',
  keterangan: 'Kondisi baik',
});

const mapDocItem = (it, idx) => ({
  id: it.id || idx + 1,
  nama_barang: it.nama_barang || it.nama || it.nama_aset || '',
  brand_series: it.brand_series || it.brand || '',
  no_inventaris: it.no_inventaris || it.nomor_inventaris || it.id_aset || '',
  serial_number: it.serial_number || it.serial_nomor || '',
  keterangan: it.keterangan || '',
});

export default function BastBarangFormPage({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isEditMode = Boolean(id);

  // ---------- STATE ----------
  const [isLoadingDoc, setIsLoadingDoc] = useState(isEditMode);
  const [existingDoc, setExistingDoc] = useState(null);
  const [isLockedNonDraft, setIsLockedNonDraft] = useState(false);

  // Kop dokumen (tampilan saja, tidak dikirim ke backend)
  const [kop, setKop] = useState({
    nomor: 'FR.SM/TI/011.002/10-2020',
    tanggal_terbit: '12 Oktober 2020',
    status_revisi: '02-2020',
    halaman: '1 dari 1',
    judul: 'FORMULIR BERITA ACARA SERAH TERIMA BARANG',
  });

  // Multi-Permohonan Merging states
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [mergedParentIds, setMergedParentIds] = useState([]);
  const [mergedParentDocs, setMergedParentDocs] = useState([]);

  const [generalData, setGeneralData] = useState({
    business_area: 'B060',
    tanggal_serah_terima: todayIso(),
    tempat_serah_terima: '',
    nama_unit: '',
    wilayah: '',
  });

  const [penyerah, setPenyerah] = useState({
    nama: user?.name || user?.nama || '',
    nipp: user?.nip || '',
    jabatan: user?.roleLabel || user?.jabatan || 'Staff Unit TI',
    tempat_kedudukan: user?.location || user?.unit_kerja || 'Daop 6 Yogyakarta',
    personal_area: user?.location || user?.unit_kerja || 'PA01',
  });

  const [penerima, setPenerima] = useState({
    nama: '',
    nipp: '',
    jabatan: '',
    tempat_kedudukan: '',
    personal_area: '',
    owner_responsible: '',
    custodian: '',
  });

  const [penyerahUserId, setPenyerahUserId] = useState(25); // penandatangan kedua
  const [items, setItems] = useState([
    {
      id: 1,
      nama_barang: 'Laptop Dell',
      brand_series: 'Latitude 5440',
      no_inventaris: 'INV-001',
      serial_number: 'SN-001',
      keterangan: 'Kondisi baik',
    },
  ]);
  const [note, setNote] = useState('');

  const [apiUsers, setApiUsers] = useState([]);

  // Tanda tangan pembuat
  const [signaturePin, setSignaturePin] = useState('');
  const [isAgreementChecked, setIsAgreementChecked] = useState(false);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [signatureMode, setSignatureMode] = useState('draw'); // 'draw' | 'upload' | 'saved'
  const [hasDrawnSignature, setHasDrawnSignature] = useState(false);
  const [selectedSignatureFile, setSelectedSignatureFile] = useState(null);
  const [signatureUploadPreview, setSignatureUploadPreview] = useState(null);
  const [hasServerSignature, setHasServerSignature] = useState(false);
  const [serverSignatureUrl, setServerSignatureUrl] = useState(null);
  const [signatureError, setSignatureError] = useState(null);
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);

  // Modal SAP
  const [isSapModalOpen, setIsSapModalOpen] = useState(false);
  const [sapAssets, setSapAssets] = useState([]);
  const [isLoadingAssets, setIsLoadingAssets] = useState(false);
  const [selectedSapIds, setSelectedSapIds] = useState([]);
  const [sapSearchTerm, setSapSearchTerm] = useState('');

  // Modal NIPP
  const [isSearchNippModalOpen, setIsSearchNippModalOpen] = useState(false);
  const [nippSearchQuery, setNippSearchQuery] = useState('');

  // Pratinjau PDF
  const [isPreviewPdfModalOpen, setIsPreviewPdfModalOpen] = useState(false);
  const [previewPdfBlobUrl, setPreviewPdfBlobUrl] = useState(null);
  const [isLoadingPreviewPdf, setIsLoadingPreviewPdf] = useState(false);
  const [previewPdfError, setPreviewPdfError] = useState(null);
  const blobUrlRef = useRef(null);

  // Submit
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState(null);
  const [submitSuccess, setSubmitSuccess] = useState(null);
  const [submitError, setSubmitError] = useState(null);

  const isRevisionMode =
    isEditMode && ['rejected', 'ditolak'].includes(String(existingDoc?.status || '').toLowerCase());

  // ---------- EFFECTS ----------
  useEffect(() => {
    return () => {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (user && !id) {
      setPenyerah((prev) => ({
        ...prev,
        nama: prev.nama || user.name || user.nama || '',
        nipp: prev.nipp || user.nip || '',
        jabatan: prev.jabatan || user.roleLabel || user.jabatan || 'Staff Unit TI',
        tempat_kedudukan: prev.tempat_kedudukan || user.location || user.unit_kerja || 'Daop 6 Yogyakarta',
        personal_area: prev.personal_area || user.location || user.unit_kerja || 'PA01',
      }));
    }
  }, [user, id]);

  // Muat dokumen saat mode edit
  useEffect(() => {
    if (!id) return;
    async function loadDraftDoc() {
      setIsLoadingDoc(true);
      try {
        const res = await api.getDocument(id);
        const doc = res?.data || res;
        const data = doc?.data || {};
        setExistingDoc(doc);

        const status = (doc?.status || '').toLowerCase();
        if (status && !['draft', 'draf', 'rejected', 'ditolak'].includes(status)) {
          setIsLockedNonDraft(true);
        }

        if (data.business_area || data.tanggal_serah_terima || data.tempat_serah_terima || data.nama_unit || data.wilayah) {
          setGeneralData({
            business_area: data.business_area || 'B060',
            tanggal_serah_terima: data.tanggal_serah_terima || '',
            tempat_serah_terima: data.tempat_serah_terima || '',
            nama_unit: data.nama_unit || '',
            wilayah: data.wilayah || '',
          });
        }
        if (data.penyerah) setPenyerah((prev) => ({ ...prev, ...data.penyerah }));
        if (data.penerima) {
          setPenerima({
            nama: data.penerima.nama || '',
            nipp: data.penerima.nipp || '',
            jabatan: data.penerima.jabatan || '',
            tempat_kedudukan: data.penerima.tempat_kedudukan || '',
            personal_area: data.penerima.personal_area || '',
            owner_responsible: data.penerima.owner_responsible || '',
            custodian: data.penerima.custodian || '',
          });
        }
        const secondPartyId = doc.penyerah_user_id || data.penyerah_user_id || doc.approver_id;
        if (secondPartyId) setPenyerahUserId(Number(secondPartyId));

        const docItems = doc.items || data.items;
        if (Array.isArray(docItems) && docItems.length > 0) setItems(docItems.map(mapDocItem));
      } catch (err) {
        console.error('Failed to load draft document for edit:', err);
        setSubmitError('Gagal memuat dokumen draf: ' + (err.message || 'Dokumen tidak ditemukan'));
      } finally {
        setIsLoadingDoc(false);
      }
    }
    loadDraftDoc();
  }, [id]);

  // Auto-load preselected approved permohonan (from Tab 1 checkboxes or URL query ?merge_ids=1,2)
  useEffect(() => {
    if (isEditMode) return;
    const stateMergeDocs = location.state?.mergedDocs;
    const searchParams = new URLSearchParams(location.search);
    const mergeIdsParam = searchParams.get('merge_ids');

    if (Array.isArray(stateMergeDocs) && stateMergeDocs.length > 0) {
      const ids = stateMergeDocs.map((d) => d.id);
      const allItems = stateMergeDocs.flatMap((d) => {
        const raw = d.items || d.data?.items || [];
        if (raw.length > 0) return raw;
        return [
          {
            nama_barang: d.nama_barang || d.category_label || 'Perangkat TI',
            brand_series: '-',
            no_inventaris: d.inventory_code || `AST-KAI-${d.id}`,
            serial_number: '-',
            keterangan: `Digabungkan dari Permohonan ${d.number || d.id}`,
          },
        ];
      });
      handleMergePrefill({
        parentIds: ids,
        parentDocs: stateMergeDocs.map((d) => ({
          id: d.id,
          number: d.number,
          nama_pemohon: d.penyerah_name,
          unit_kerja: d.penyerah_unit,
        })),
        headerData: stateMergeDocs[0]?.data || {},
        items: allItems,
      });
    } else if (mergeIdsParam) {
      const ids = mergeIdsParam.split(',').map((s) => s.trim()).filter(Boolean);
      if (ids.length > 0) {
        Promise.all(ids.map((docId) => api.getDocument(docId).catch(() => null))).then((results) => {
          const validDocs = results.map((r) => r?.document || r?.data || r).filter((d) => d && d.id);
          if (validDocs.length > 0) {
            const allItems = validDocs.flatMap((d) => d.items || d.data?.items || []);
            handleMergePrefill({
              parentIds: validDocs.map((d) => d.id),
              parentDocs: validDocs.map((d) => ({
                id: d.id,
                number: d.number || `BAST-${d.id}`,
                nama_pemohon: d.data?.penyerah?.nama || d.requester?.name || '-',
              })),
              headerData: validDocs[0]?.data || {},
              items: allItems,
            });
          }
        });
      }
    }
  }, [isEditMode, location.state, location.search]);

  const handleMergePrefill = ({ parentIds: pIds, parentDocs: pDocs, headerData, items: pulledItems }) => {
    setMergedParentIds(Array.isArray(pIds) ? pIds : []);
    setMergedParentDocs(Array.isArray(pDocs) ? pDocs : []);

    if (headerData && typeof headerData === 'object') {
      setGeneralData((prev) => ({
        tanggal_serah_terima:
          headerData.tanggal_serah_terima ||
          prev.tanggal_serah_terima ||
          new Date().toISOString().split('T')[0],
        tempat_serah_terima:
          headerData.tempat_serah_terima || prev.tempat_serah_terima || 'Daop 6 Yogyakarta',
        nama_unit:
          headerData.nama_unit || prev.nama_unit || 'Unit Teknologi Informasi',
        wilayah:
          headerData.wilayah || prev.wilayah || 'Daop 6 Yogyakarta',
      }));
      if (headerData.penerima && headerData.penerima.nama) {
        setPenerima((prev) => ({
          ...prev,
          nama: headerData.penerima.nama || prev.nama,
          nipp: headerData.penerima.nipp || prev.nipp,
          jabatan: headerData.penerima.jabatan || prev.jabatan,
          tempat_kedudukan: headerData.penerima.tempat_kedudukan || prev.tempat_kedudukan,
          personal_area: headerData.penerima.personal_area || prev.personal_area,
        }));
      }
    }

    if (Array.isArray(pulledItems) && pulledItems.length > 0) {
      setItems(
        pulledItems.map((it, idx) => ({
          id: Date.now() + idx,
          nama_barang: it.nama_barang || it.nama_aset || it.nama || 'Perangkat TI',
          brand_series: it.brand_series || it.brand || '-',
          no_inventaris: it.no_inventaris || it.id_aset || `INV-00${idx + 1}`,
          serial_number: it.serial_number || it.serial_nomor || '-',
          keterangan:
            it.keterangan ||
            (it.source_doc_number
              ? `Digabung dari Permohonan ${it.source_doc_number}`
              : 'Kondisi baik'),
        }))
      );
    }
  };

  // Muat daftar user & tanda tangan profil
  useEffect(() => {
    async function loadInitialData() {
      try {
        const res = await api.getApprovers('all=1').catch(() => null);
        const list = Array.isArray(res) ? res : res?.data || [];
        setApiUsers(list);

        // Hanya auto-pilih penandatangan kedua pada dokumen baru
        if (!id && list.length > 0) {
          const other = list.find((u) => !user?.id || Number(u.id) !== Number(user.id));
          if (other) setPenyerahUserId(Number(other.id));
        }

        try {
          const me = await api.getMe();
          if (me?.user?.has_signature || me?.user?.signature_path) {
            setHasServerSignature(true);
            setServerSignatureUrl(api.getSignatureUrl());
            setSignatureMode('saved');
          }
        } catch {
          if (user?.has_signature) {
            setHasServerSignature(true);
            setServerSignatureUrl(api.getSignatureUrl());
            setSignatureMode('saved');
          }
        }
      } catch (err) {
        console.error('Failed to load initial data:', err);
      }
    }
    loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Siapkan kanvas saat modal tanda tangan dibuka
  useEffect(() => {
    if (isSignatureModalOpen && signatureMode === 'draw') {
      const t = setTimeout(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#0a192f';
        ctx.lineWidth = 2.5;
      }, 50);
      return () => clearTimeout(t);
    }
  }, [isSignatureModalOpen, signatureMode]);

  // ---------- DERIVED ----------
  const allPegawai = useMemo(
    () =>
      apiUsers.map((u) => ({
        id: u.id,
        nipp: u.nip || `KAI-${u.id}`,
        nama: u.name || u.nama || 'Pegawai KAI',
        jabatan: typeof u.jabatan === 'object' ? u.jabatan?.nama : u.jabatan || 'Staff',
        tempat_kedudukan: u.unit_kerja || 'Daop 6 Yogyakarta',
        personal_area: 'PA02',
        unit: u.unit_kerja || 'Unit Teknologi Informasi',
      })),
    [apiUsers]
  );

  // ---------- HANDLERS: FORM ----------
  const updateKop = (field, value) => setKop((prev) => ({ ...prev, [field]: value }));
  const updateGeneral = (field, value) => setGeneralData((prev) => ({ ...prev, [field]: value }));
  const updatePenyerah = (field, value) => setPenyerah((prev) => ({ ...prev, [field]: value }));
  const updatePenerima = (field, value) => setPenerima((prev) => ({ ...prev, [field]: value }));

  const applyPegawaiToPenerima = (p) => {
    setPenerima((prev) => ({
      ...prev,
      nama: p.nama,
      nipp: p.nipp,
      jabatan: p.jabatan,
      tempat_kedudukan: p.tempat_kedudukan,
      personal_area: p.personal_area || 'PA02',
      owner_responsible: prev.owner_responsible || p.nama,
      custodian: prev.custodian || p.unit || generalData.nama_unit || '',
    }));
    if (p.id) setPenyerahUserId(Number(p.id));
  };

  const handleSelectPegawaiPenerima = (p) => {
    applyPegawaiToPenerima(p);
    setIsSearchNippModalOpen(false);
    setNippSearchQuery('');
  };

  const handleNippChange = (val) => {
    const found = allPegawai.find((p) => p.nipp && p.nipp.toLowerCase() === val.trim().toLowerCase());
    if (found) applyPegawaiToPenerima(found);
    else updatePenerima('nipp', val);
  };

  // ---------- HANDLERS: ITEMS ----------
  const handleAddItem = () => setItems((prev) => [...prev, newItemRow(prev.length + 1)]);

  const handleItemChange = (rowId, field, value) =>
    setItems((prev) => prev.map((it) => (it.id === rowId ? { ...it, [field]: value } : it)));

  const handleDeleteItem = (rowId) => {
    if (items.length <= 1) {
      setSubmitError('Dokumen BAST Barang wajib memiliki minimal 1 (satu) item barang.');
      return;
    }
    setItems((prev) => prev.filter((it) => it.id !== rowId));
  };

  const handleOpenSapModal = async () => {
    setIsSapModalOpen(true);
    setSelectedSapIds([]);
    try {
      setIsLoadingAssets(true);
      const res = await api.getAssets().catch(() => null);
      const rawList = Array.isArray(res) ? res : res?.data || [];
      if (rawList.length > 0) {
        setSapAssets(rawList.map(normalizeMasterAsset));
      } else {
        setSapAssets([
          normalizeMasterAsset({
            id: 'sap-101',
            ci_id: 'IT.045.0120.1.B060.00001',
            product_name: '8U, 19", 12U',
            manufacturer: 'IndoRack',
            serial_number: 'WM_PAM DAOP',
            status_ci: 'Deployed',
            tier_1: 'Hardware',
            tier_2: 'Data Center',
            tier_3: 'Rack Server / wallmount',
            company: 'PT Kereta Api Indonesia (Persero)',
            site: '9160 - Information Sys',
          }),
        ]);
      }
    } catch (err) {
      console.error('Error fetching assets:', err);
    } finally {
      setIsLoadingAssets(false);
    }
  };

  const handleImportSelectedSap = () => {
    const selected = sapAssets.filter((a) => selectedSapIds.includes(a.id));
    const newItems = selected.map((raw, idx) => {
      const asset = normalizeMasterAsset(raw);
      return {
        id: Date.now() + idx,
        nama_barang: asset.product_name || 'Perangkat TI',
        brand_series: asset.manufacturer || asset.tier_3 || '-',
        no_inventaris: asset.ci_id || `INV-00${items.length + idx + 1}`,
        serial_number: asset.serial_number || `SN-00${items.length + idx + 1}`,
        keterangan:
          asset.keterangan ||
          [asset.status_ci, asset.tier_2, asset.tier_3, asset.site].filter(Boolean).join(' • ') ||
          'Kondisi baik',
      };
    });
    setItems((prev) => [...prev, ...newItems]);
    setIsSapModalOpen(false);
  };

  // ---------- HANDLERS: TANDA TANGAN ----------
  const handleSignatureFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setSignatureError('Format file harus berupa gambar PNG atau JPG/JPEG.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSignatureError('Ukuran file tanda tangan maksimal 5 MB.');
      return;
    }
    setSignatureError(null);
    setSelectedSignatureFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setSignatureUploadPreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const switchSignatureMode = (mode) => {
    setSignatureMode(mode);
    setSignatureError(null);
    // Kanvas dibuat ulang saat kembali ke mode goresan, jadi status goresan direset
    if (mode === 'draw') setHasDrawnSignature(false);
  };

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
    const { x, y } = getCanvasCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
    setHasDrawnSignature(true);
    setSignatureError(null);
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
    isDrawingRef.current = false;
  };

  const handleClearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawnSignature(false);
  };

  // ---------- PAYLOAD & VALIDASI ----------
  const buildData = () => ({
    business_area: generalData.business_area || 'B060',
    tanggal_serah_terima: generalData.tanggal_serah_terima,
    tempat_serah_terima: generalData.tempat_serah_terima || generalData.wilayah || 'Daop 6 Yogyakarta',
    nama_unit: generalData.nama_unit,
    wilayah: generalData.wilayah,
    penyerah: {
      nama: penyerah.nama,
      nipp: penyerah.nipp,
      jabatan: penyerah.jabatan,
      tempat_kedudukan: penyerah.tempat_kedudukan,
      personal_area: penyerah.personal_area,
    },
    penerima: {
      nama: penerima.nama,
      nipp: penerima.nipp,
      jabatan: penerima.jabatan,
      tempat_kedudukan: penerima.tempat_kedudukan,
      personal_area: penerima.personal_area,
      owner_responsible: penerima.owner_responsible || penerima.nama,
      custodian: penerima.custodian || generalData.nama_unit,
    },
  });

  const buildItems = () =>
    items.map((it) => ({
      nama_barang: it.nama_barang,
      brand_series: it.brand_series || null,
      no_inventaris: it.no_inventaris,
      serial_number: it.serial_number || null,
      keterangan: it.keterangan || null,
    }));

  const validateForm = () => {
    const g = generalData;
    if (!g.tanggal_serah_terima || !g.nama_unit || !g.wilayah) {
      setSubmitError('Informasi umum serah terima (Tanggal, Nama Unit, dan Wilayah) wajib lengkap.');
      return false;
    }
    if (!penyerah.nama || !penyerah.nipp || !penyerah.jabatan || !penyerah.tempat_kedudukan || !penyerah.personal_area) {
      setSubmitError('Data Pihak I Penyerah wajib diisi lengkap.');
      return false;
    }
    if (!penerima.nama || !penerima.nipp || !penerima.jabatan || !penerima.tempat_kedudukan || !penerima.personal_area) {
      setSubmitError('Data Pihak II Penerima wajib diisi lengkap.');
      return false;
    }
    if (items.length === 0) {
      setSubmitError('Daftar barang serah terima (items) minimal 1 item.');
      return false;
    }
    if (items.some((it) => !it.nama_barang.trim() || !it.no_inventaris.trim())) {
      setSubmitError('Setiap baris barang wajib memiliki Nama Barang dan No. Inventaris.');
      return false;
    }
    return true;
  };

  // ---------- PRATINJAU PDF ----------
  const handleOpenPreviewPdf = async () => {
    setIsPreviewPdfModalOpen(true);
    setIsLoadingPreviewPdf(true);
    setPreviewPdfError(null);
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setPreviewPdfBlobUrl(null);

    try {
      const blob = await api.previewPdf({ type: 'ho01', data: buildData(), items: buildItems() });
      const url = URL.createObjectURL(blob);
      blobUrlRef.current = url;
      setPreviewPdfBlobUrl(url);
    } catch (err) {
      console.error('Gagal memuat pratinjau PDF:', err);
      setPreviewPdfError(err.message || 'Gagal menghasilkan pratinjau PDF dari server.');
    } finally {
      setIsLoadingPreviewPdf(false);
    }
  };

  const handleClosePreviewPdf = () => {
    setIsPreviewPdfModalOpen(false);
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setPreviewPdfBlobUrl(null);
  };

  // ---------- SIMPAN DRAF ----------
  const handleSaveDraft = async () => {
    setSubmitError(null);
    setSubmitSuccess(null);
    if (!validateForm()) return;
    setIsSavingDraft(true);
    setDraftSavedAt(null);

    const payload = {
      type: 'ho01',
      data: buildData(),
      items: buildItems(),
      submit: false,
      approver_id: Number(penyerahUserId) || 25,
    };

    try {
      if (isEditMode) {
        await api.updateDocument(id, payload);
      } else {
        const res = await api.createDocument(payload);
        const savedDoc = res?.document || res?.data || res;
        const newId = savedDoc?.id;
        if (newId) {
          setDraftSavedAt(new Date());
          setTimeout(() => navigate(`/bast-barang/${newId}/edit`), 800);
          return;
        }
      }
      setDraftSavedAt(new Date());
      setTimeout(() => setDraftSavedAt(null), 4000);
    } catch (err) {
      console.error('Save draft error:', err);
      const msg = err.errors ? Object.values(err.errors).flat().join(' | ') : err.message || 'Terjadi kesalahan';
      setSubmitError('Gagal menyimpan draf: ' + msg);
    } finally {
      setIsSavingDraft(false);
    }
  };

  // ---------- SAHKAN & TANDA TANGANI ----------
  const handleOpenSignatureModal = () => {
    setSubmitError(null);
    setSubmitSuccess(null);
    setSignatureError(null);
    if (!validateForm()) return;
    setIsSignatureModalOpen(true);
  };

  const validateSignature = () => {
    if (!signaturePin.trim()) return 'PIN tanda tangan pembuat (signature_pin) wajib diisi.';
    if (signatureMode === 'upload' && !selectedSignatureFile)
      return 'Silakan pilih berkas gambar tanda tangan (PNG/JPG) terlebih dahulu. Tanda tangan tidak boleh kosong.';
    if (signatureMode === 'draw' && !hasDrawnSignature)
      return 'Silakan goreskan tanda tangan pada bidang kanvas terlebih dahulu. Tanda tangan tidak boleh kosong.';
    if (signatureMode === 'saved' && !hasServerSignature)
      return 'Akun Anda belum memiliki tanda tangan tersimpan. Silakan pilih opsi Goresan Langsung atau Upload Gambar.';
    if (!isAgreementChecked) return 'Harap centang konfirmasi pernyataan keabsahan serah terima.';
    return null;
  };

  const handleSubmitDocument = async () => {
    if (!validateForm()) return;
    const sigErr = validateSignature();
    if (sigErr) {
      setSignatureError(sigErr);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    setSignatureError(null);

    try {
      const secondPartyId = Number(penyerahUserId) || 25;
      const pin = String(signaturePin).trim();

      // 1. Sinkronkan tanda tangan baru ke profil pengguna
      if (signatureMode === 'upload' && selectedSignatureFile) {
        const formData = new FormData();
        formData.append('signature', selectedSignatureFile);
        formData.append('pin', pin);
        await api.uploadSignature(formData);
      } else if (signatureMode === 'draw' && hasDrawnSignature && canvasRef.current) {
        const blob = await new Promise((resolve) => canvasRef.current.toBlob(resolve, 'image/png'));
        if (blob) {
          const formData = new FormData();
          formData.append('signature', blob, 'signature_draw.png');
          formData.append('pin', pin);
          await api.uploadSignature(formData);
        }
      }

      // 2. Kirim dokumen
      const data = {
        ...(mergedParentIds.length > 0 ? { merged_parent_ids: mergedParentIds.map(Number), merged_references: mergedParentDocs.map((d) => d.number), is_berita_acara: true } : {}),
        ...buildData(),
      };
      const docItems = buildItems();
      let res;
      let targetDocId = id;

      if (isEditMode) {
        if (isRevisionMode) {
          res = await api.reviseDocument(id, {
            data,
            items: docItems,
            catatan_revisi: note && note.trim() ? note.trim() : 'Telah diperbaiki sesuai catatan.',
          });
        } else {
          await api.updateDocument(id, { data, items: docItems });
          res = await api.submitDocument(id, {
            approver_id: secondPartyId,
            penyerah_user_id: secondPartyId,
            signature_pin: pin,
            note: note && note.trim() ? note.trim() : null,
          });
        }
      } else {
        res = await api.createDocument({
          type: 'ho01',
          ...(mergedParentIds.length > 0 ? { parent_id: Number(mergedParentIds[0]), parent_ids: mergedParentIds.map(Number) } : {}),
          data,
          items: docItems,
          submit: true,
          penyerah_user_id: secondPartyId,
          approver_id: secondPartyId,
          signature_pin: pin,
        });
        targetDocId = res?.document?.id || res?.data?.id || res?.id;
      }

      setIsSignatureModalOpen(false);
      setSubmitSuccess('BAST Barang berhasil ditandatangani pembuat dan status resmi diajukan (in_review)!');
      setTimeout(() => navigate(targetDocId ? `/bast-barang/${targetDocId}` : '/bast-barang'), 1500);
    } catch (err) {
      console.error('Submission error:', err);
      const msg = err.errors
        ? Object.values(err.errors).flat().join(' | ')
        : err.message || 'Gagal memproses dokumen BAST.';
      setSubmitError(msg);
      setSignatureError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ---------- RENDER ----------
  if (isLoadingDoc) {
    return (
      <div className="w-full max-w-[1050px] mx-auto py-24 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-[#f05a22]" />
        <span className="text-sm font-semibold">Memuat data draf BAST Barang...</span>
      </div>
    );
  }

  const metaRows = [
    ['Nomor', 'nomor', 'font-mono'],
    ['Tanggal Terbit', 'tanggal_terbit', ''],
    ['Status Revisi', 'status_revisi', ''],
    ['Halaman', 'halaman', ''],
  ];

  return (
    <div className="w-full max-w-[1050px] mx-auto pb-12">
      {/* Page Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            {isEditMode && (
              <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded-md text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                {isRevisionMode ? 'Mode Revisi' : 'Mode Edit Draf'}
              </span>
            )}
          </div>
          <h1 className="text-3xl font-extrabold text-[#0b2046] tracking-tight mb-1">
            {isRevisionMode
              ? `Revisi BAST Serah Terima Barang #${id}`
              : isEditMode
                ? `Edit Draf BAST Barang #${id}`
                : 'Formulir BAST Serah Terima Barang'}
          </h1>
          <p className="text-sm text-slate-500">
            Berita Acara Serah Terima Barang / Perangkat Keras TI antar pegawai PT Kereta Api Indonesia (Persero).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <DocumentImportActions
            type="ho01"
            mode="form"
            onPreviewData={(importedData, importedItems) => {
              if (importedData && typeof importedData === 'object') {
                setGeneralData((prev) => ({
                  tanggal_serah_terima: importedData.tanggal_serah_terima || prev.tanggal_serah_terima,
                  tempat_serah_terima: importedData.tempat_serah_terima || prev.tempat_serah_terima,
                  nama_unit: importedData.nama_unit || prev.nama_unit,
                  wilayah: importedData.wilayah || prev.wilayah,
                }));
                if (importedData.penyerah) setPenyerah((prev) => ({ ...prev, ...importedData.penyerah }));
                if (importedData.penerima) setPenerima((prev) => ({ ...prev, ...importedData.penerima }));
              }
              if (Array.isArray(importedItems) && importedItems.length > 0) {
                setItems(importedItems.map((it, idx) => ({ ...mapDocItem(it, idx), id: Date.now() + idx })));
              }
              setSubmitSuccess('Data hasil import berhasil dimuat ke dalam formulir HO-01.');
            }}
            onDraftCreated={(doc) => {
              const newId = doc?.id || doc?.document?.id;
              navigate(newId ? `/bast-barang/${newId}` : '/bast-barang');
            }}
          />
          <button
            type="button"
            onClick={() => setIsMergeModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-orange-50 hover:bg-orange-100 text-[#f05a22] border border-orange-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4 text-[#f05a22]" />
            <span>Gabungkan Permohonan Disetujui (Multi-Select)</span>
          </button>
          <button
            type="button"
            onClick={handleOpenPreviewPdf}
            className="px-4 py-2 border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-sky-600" />
            Pratinjau PDF
          </button>
          <button
            type="button"
            onClick={() => navigate(isEditMode ? `/bast-barang/${id}` : '/bast-barang')}
            className="px-4 py-2 border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-lg text-xs font-semibold transition-colors"
          >
            ← {isEditMode ? 'Kembali ke Dokumen' : 'Kembali ke Daftar'}
          </button>
        </div>
      </div>

      {/* Info Banner */}
      <div className="border rounded-xl p-4 flex flex-col md:flex-row md:items-center gap-4 mb-6 shadow-xs bg-[#f4f7fa] border-[#e2e8f0]">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full animate-pulse bg-orange-600"></span>
          <span className="text-sm font-bold text-[#0b2046]">Mode Aktif: Serah Terima Barang [HO - 01]</span>
        </div>
        <div className="px-2.5 py-1 text-xs font-extrabold rounded tracking-wide w-fit bg-blue-100 text-[#0b2046]">
          ALUR DUA PIHAK (TANPA APPROVAL)
        </div>
        <div className="md:ml-auto flex items-center gap-2 text-xs text-slate-600">
          <Info className="w-4 h-4 text-[#f05a22] shrink-0" />
          <span>
            Setelah ditandatangani pembuat, status menjadi <strong>in_review</strong> menunggu tanda tangan pihak kedua.
          </span>
        </div>
      </div>

      {/* Multi-Permohonan Merged Badge */}
      {mergedParentDocs.length > 0 && (
        <div className="p-3.5 mb-6 bg-blue-50/90 border border-blue-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#0b2046] text-white text-[10px] font-bold uppercase">
              {mergedParentDocs.length > 1
                ? `Gabungan ${mergedParentDocs.length} Permohonan BAST Barang`
                : 'Terhubung ke Permohonan BAST Barang'}
            </span>
            {mergedParentDocs.map((pDoc, i) => (
              <span
                key={pDoc.id || i}
                className="px-2 py-0.5 bg-white border border-blue-200 rounded font-mono font-bold text-[#0b2046] text-[11px]"
              >
                {pDoc.number}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setIsMergeModalOpen(true)}
            className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
          >
            + Tambah / Ganti Permohonan
          </button>
        </div>
      )}

      {/* Non-draft lock */}
      {isLockedNonDraft && (
        <div className="mb-6 p-4 bg-amber-50 border-2 border-amber-300 text-amber-900 rounded-xl text-xs font-medium flex items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              <strong>Perhatian:</strong> Dokumen BAST ini tidak lagi berstatus draf (Status:{' '}
              <strong className="uppercase">{existingDoc?.status || 'in_review'}</strong>) sehingga tidak dapat diubah.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/bast-barang/${id}`)}
            className="px-3.5 py-1.5 bg-[#0b2046] hover:bg-[#122b52] text-white rounded-lg font-bold shrink-0 transition-colors"
          >
            Buka Dokumen
          </button>
        </div>
      )}

      {/* Notifications */}
      {submitSuccess && (
        <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="font-semibold">{submitSuccess}</span>
          </div>
          <button type="button" onClick={() => setSubmitSuccess(null)} aria-label="Tutup pesan" className="text-emerald-700">
            ✕
          </button>
        </div>
      )}
      {submitError && (
        <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <span className="font-medium">{submitError}</span>
          </div>
          <button type="button" onClick={() => setSubmitError(null)} aria-label="Tutup pesan" className="text-rose-700">
            ✕
          </button>
        </div>
      )}
      {draftSavedAt && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl flex items-center gap-2 text-xs">
          <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Draf berhasil disimpan pada{' '}
            <strong>
              {draftSavedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </strong>
            . Anda dapat melanjutkan pengeditan.
          </span>
        </div>
      )}

      {/* === SHEET KERTAS FORMULIR (HO-01) === */}
      <div className="w-full bg-white border border-slate-300 shadow-md p-6 sm:p-10 font-sans text-slate-900 rounded-none md:rounded-lg">
        {/* 1. KOP RESMI KAI (4-ROW GRID SESUAI FR.SM/TI/011.002/10-2020) */}
        <table className="w-full border-collapse border border-black text-black">
          <tbody>
            <tr>
              <td rowSpan={2} className="w-[21%] border-r border-b border-black p-2.5 text-center align-middle bg-white">
                <img
                  src="/images/kai_logo.png"
                  alt="Logo PT Kereta Api Indonesia (Persero)"
                  className="h-10 sm:h-11 w-auto object-contain mx-auto"
                />
              </td>
              <td rowSpan={2} className="w-[43%] border-r border-b border-black p-2.5 text-center align-middle bg-white">
                <div className="font-extrabold text-xs sm:text-sm tracking-wide text-black uppercase leading-tight">
                  PT KERETA API INDONESIA
                </div>
                <div className="font-extrabold text-xs sm:text-sm tracking-wide text-black uppercase leading-tight">
                  (PERSERO)
                </div>
                <div className="font-extrabold text-xs sm:text-sm tracking-wide text-black uppercase leading-tight">
                  SISTEM INFORMASI
                </div>
              </td>
              <td className="w-[14%] border-b border-black px-2 py-1 text-[11px] font-medium whitespace-nowrap">Nomor</td>
              <td className="w-[22%] border-b border-black px-1.5 py-0.5 text-[11px]">
                <div className="flex items-center gap-1">
                  <span>:</span>
                  <input
                    type="text"
                    value={kop.nomor}
                    onChange={(e) => updateKop('nomor', e.target.value)}
                    aria-label="Nomor"
                    className="w-full bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-black text-[11px] font-mono px-0.5"
                  />
                </div>
              </td>
            </tr>
            <tr>
              <td className="border-b border-black px-2 py-1 text-[11px] font-medium whitespace-nowrap">Tanggal Terbit</td>
              <td className="border-b border-black px-1.5 py-0.5 text-[11px]">
                <div className="flex items-center gap-1">
                  <span>:</span>
                  <input
                    type="text"
                    value={kop.tanggal_terbit}
                    onChange={(e) => updateKop('tanggal_terbit', e.target.value)}
                    aria-label="Tanggal Terbit"
                    className="w-full bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-black text-[11px] px-0.5"
                  />
                </div>
              </td>
            </tr>
            <tr>
              <td rowSpan={2} className="border-r border-black p-2 text-center align-middle bg-white">
                <span className="inline-block border-2 border-yellow-400 text-yellow-500 font-extrabold text-xs px-4 py-1 tracking-wider uppercase">
                  TERBATAS
                </span>
              </td>
              <td rowSpan={2} className="border-r border-black p-2 text-center align-middle bg-white">
                <input
                  type="text"
                  value={kop.judul}
                  onChange={(e) => updateKop('judul', e.target.value)}
                  aria-label="Judul formulir"
                  className="w-full text-center bg-transparent border-0 font-extrabold text-xs sm:text-sm tracking-wide text-black uppercase focus:outline-none focus:ring-1 focus:ring-black"
                />
              </td>
              <td className="border-b border-black px-2 py-1 text-[11px] font-medium whitespace-nowrap">Versi</td>
              <td className="border-b border-black px-1.5 py-0.5 text-[11px]">
                <div className="flex items-center gap-1">
                  <span>:</span>
                  <input
                    type="text"
                    value={kop.status_revisi}
                    onChange={(e) => updateKop('status_revisi', e.target.value)}
                    aria-label="Versi"
                    className="w-full bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-black text-[11px] px-0.5"
                  />
                </div>
              </td>
            </tr>
            <tr>
              <td className="px-2 py-1 text-[11px] font-medium whitespace-nowrap">Halaman</td>
              <td className="px-1.5 py-0.5 text-[11px]">
                <div className="flex items-center gap-1">
                  <span>:</span>
                  <input
                    type="text"
                    value={kop.halaman}
                    onChange={(e) => updateKop('halaman', e.target.value)}
                    aria-label="Halaman"
                    className="w-full bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-black text-[11px] px-0.5"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* 2. KOTAK NO. REF, TANGGAL, BUSINESS AREA */}
        <div className="my-4 w-full sm:w-[46%]">
          <table className="w-full border-collapse border border-black text-xs text-black bg-white">
            <tbody>
              <tr className="border-b border-black">
                <td className="w-32 px-2 py-1 font-medium whitespace-nowrap">No. Ref</td>
                <td className="w-4 px-1 py-1 text-center">:</td>
                <td className="px-2 py-1 font-mono text-slate-600">
                  {existingDoc?.number || existingDoc?.data?.nomor_referensi || 'Otomatis (0001/MM/YYYY)'}
                </td>
              </tr>
              <tr className="border-b border-black">
                <td className="px-2 py-1 font-medium whitespace-nowrap">Tanggal *</td>
                <td className="px-1 py-1 text-center">:</td>
                <td className="px-2 py-0.5">
                  <input
                    type="date"
                    value={generalData.tanggal_serah_terima}
                    onChange={(e) => updateGeneral('tanggal_serah_terima', e.target.value)}
                    className="w-full bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-black text-xs font-medium text-black"
                  />
                </td>
              </tr>
              <tr>
                <td className="px-2 py-1 font-medium whitespace-nowrap">Business Area</td>
                <td className="px-1 py-1 text-center">:</td>
                <td className="px-2 py-0.5">
                  <input
                    type="text"
                    value={generalData.business_area}
                    onChange={(e) => updateGeneral('business_area', e.target.value)}
                    placeholder="B060"
                    className="w-full bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-black text-xs font-mono font-medium text-black"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 3. PEMBUKA & PIHAK I (PENYERAH) */}
        <div className="px-2 sm:px-7 my-4 text-xs text-black space-y-3 bg-white">
          <div className="leading-relaxed">
            Pada hari ini,{' '}
            <span className="inline-block min-w-[90px] border-b border-dotted border-black px-2 font-medium text-center">
              {generalData.tanggal_serah_terima
                ? new Date(`${generalData.tanggal_serah_terima}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'long' })
                : '...............'}
            </span>{' '}
            tanggal{' '}
            <span className="inline-block min-w-[140px] border-b border-dotted border-black px-2 font-medium text-center">
              {generalData.tanggal_serah_terima
                ? new Date(`${generalData.tanggal_serah_terima}T00:00:00`).toLocaleDateString('id-ID', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })
                : '.........................'}
            </span>
          </div>

          <div className="max-w-xl space-y-1.5 pt-1">
            {[
              ['Nama Lengkap *', 'nama', 'Nama lengkap penyerah', false],
              ['Nipp *', 'nipp', 'NIPP penyerah', true],
              ['Jabatan *', 'jabatan', 'Jabatan penyerah', false],
              ['Tempat Kedudukan *', 'tempat_kedudukan', 'Misal: Daop 6 Yogyakarta', false],
              ['Personal Area *', 'personal_area', 'Misal: PA01', true],
            ].map(([label, field, placeholder, isMono]) => (
              <div key={field} className="grid grid-cols-12 items-center gap-1">
                <span className="col-span-4 font-normal text-black">{label}</span>
                <div className="col-span-8 flex items-center gap-2">
                  <span>:</span>
                  <input
                    type="text"
                    value={penyerah[field]}
                    onChange={(e) => updatePenyerah(field, e.target.value)}
                    placeholder={placeholder}
                    className={`flex-1 px-1.5 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium text-black ${isMono ? 'font-mono' : ''}`}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 text-black">Menyerahkan barang-barang sebagai berikut:</div>
        </div>

        {/* 4. TABEL BARANG */}
        <div className="overflow-x-auto px-1 sm:px-3 my-2">
          <table className="w-full text-left text-xs border-collapse border border-black">
            <thead className="bg-white text-black border-b border-black text-center text-xs">
              <tr>
                <th className="w-10 border border-black p-2 align-top font-normal">No</th>
                <th className="border border-black p-2 align-top font-normal min-w-[180px]">Nama Barang</th>
                <th className="border border-black p-2 align-top font-normal min-w-[140px]">Brand /<br />Series</th>
                <th className="w-40 border border-black p-2 align-top font-normal">No. Inventaris</th>
                <th className="w-40 border border-black p-2 align-top font-normal">Serial Number</th>
                <th className="border border-black p-2 align-top font-normal min-w-[160px]">Keterangan</th>
                <th className="w-12 border border-black p-2 align-top font-normal text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="border border-black p-1.5 text-center text-black align-middle">{idx + 1}</td>
                  <td className="border border-black p-1.5 align-middle">
                    <input
                      type="text"
                      value={item.nama_barang}
                      onChange={(e) => handleItemChange(item.id, 'nama_barang', e.target.value)}
                      placeholder="Contoh: Laptop Dell"
                      className={`${boxInput} font-medium`}
                    />
                  </td>
                  <td className="border border-black p-1.5 align-middle">
                    <input
                      type="text"
                      value={item.brand_series}
                      onChange={(e) => handleItemChange(item.id, 'brand_series', e.target.value)}
                      placeholder="Contoh: Latitude 5440"
                      className={boxInput}
                    />
                  </td>
                  <td className="border border-black p-1.5 align-middle">
                    <input
                      type="text"
                      value={item.no_inventaris}
                      onChange={(e) => handleItemChange(item.id, 'no_inventaris', e.target.value)}
                      placeholder="INV-001"
                      className={`${boxInput} font-mono`}
                    />
                  </td>
                  <td className="border border-black p-1.5 align-middle">
                    <input
                      type="text"
                      value={item.serial_number}
                      onChange={(e) => handleItemChange(item.id, 'serial_number', e.target.value)}
                      placeholder="SN-001"
                      className={`${boxInput} font-mono`}
                    />
                  </td>
                  <td className="border border-black p-1.5 align-middle">
                    <input
                      type="text"
                      value={item.keterangan}
                      onChange={(e) => handleItemChange(item.id, 'keterangan', e.target.value)}
                      placeholder="Kondisi baik"
                      className={boxInput}
                    />
                  </td>
                  <td className="border border-black p-1.5 text-center align-middle">
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      aria-label="Hapus baris"
                      title="Hapus baris"
                      className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 mx-auto" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap justify-end items-center gap-2 mt-2 px-1 sm:px-3">
          <span className="mr-auto text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-300 px-2 py-0.5 rounded-full">
            {items.length} Item
          </span>
          <button
            type="button"
            onClick={handleOpenSapModal}
            className="px-3 py-1.5 border border-slate-400 bg-blue-50 text-[#0b2046] hover:bg-blue-100 font-bold text-xs rounded shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-[#f05a22]" /> Pilih dari Inventaris SAP
          </button>
          <button
            type="button"
            onClick={handleAddItem}
            className="px-4 py-1.5 bg-[#f05a22] hover:bg-[#d94a18] text-white font-bold text-xs rounded shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Tambah Baris
          </button>
        </div>

        {/* 5. KEPADA (PIHAK II / PENERIMA) */}
        <div className="px-2 sm:px-7 mt-5 text-xs text-black space-y-2.5 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-black">Kepada :</div>
            <button
              type="button"
              onClick={() => setIsSearchNippModalOpen(true)}
              className="px-3 py-1.5 border border-slate-400 bg-blue-50 text-[#0b2046] hover:bg-blue-100 font-bold text-xs rounded shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[#f05a22]" /> Cari berdasarkan NIPP
            </button>
          </div>

          <div className="max-w-xl space-y-1.5">
            <div className="grid grid-cols-12 items-center gap-1">
              <span className="col-span-4 text-black">Nama Lengkap *</span>
              <div className="col-span-8 flex items-center gap-2">
                <span>:</span>
                <input
                  type="text"
                  value={penerima.nama}
                  onChange={(e) => updatePenerima('nama', e.target.value)}
                  placeholder="Nama lengkap penerima"
                  className="flex-1 px-1.5 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium text-black"
                />
              </div>
            </div>
            <div className="grid grid-cols-12 items-center gap-1">
              <span className="col-span-4 text-black">Nipp *</span>
              <div className="col-span-8 flex items-center gap-2">
                <span>:</span>
                <input
                  type="text"
                  list="penerima-nipp-suggestions"
                  value={penerima.nipp}
                  onChange={(e) => handleNippChange(e.target.value)}
                  placeholder="Ketik NIPP..."
                  className="flex-1 px-1.5 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-mono font-medium text-black"
                />
                <datalist id="penerima-nipp-suggestions">
                  {allPegawai.slice(0, 200).map((p) => (
                    <option key={p.id || p.nipp} value={p.nipp}>
                      {p.nama} - {p.jabatan}
                    </option>
                  ))}
                </datalist>
              </div>
            </div>
            {[
              ['Jabatan *', 'jabatan', 'Jabatan penerima', false],
              ['Tempat Kedudukan *', 'tempat_kedudukan', 'Misal: Daop 6 Yogyakarta', false],
              ['Personal Area *', 'personal_area', 'Misal: PA02', true],
              ['Owner Responsible', 'owner_responsible', 'Nama penanggung jawab (opsional)', false],
              ['Custodian', 'custodian', 'Unit pengelola / custodian (opsional)', false],
            ].map(([label, field, placeholder, isMono]) => (
              <div key={field} className="grid grid-cols-12 items-center gap-1">
                <span className="col-span-4 text-black">{label}</span>
                <div className="col-span-8 flex items-center gap-2">
                  <span>:</span>
                  <input
                    type="text"
                    value={penerima[field]}
                    onChange={(e) => updatePenerima(field, e.target.value)}
                    placeholder={placeholder}
                    className={`flex-1 px-1.5 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium text-black ${isMono ? 'font-mono' : ''}`}
                  />
                </div>
              </div>
            ))}
          </div>

          {penyerahUserId ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-800 bg-emerald-50/80 border border-emerald-200 rounded px-3 py-1.5">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                Penandatangan kedua terhubung otomatis: <strong>{penerima.nama || 'Pegawai'}</strong>
                {penerima.nipp ? ` (NIPP: ${penerima.nipp})` : ''}
              </span>
              <span className="font-mono text-[10px] font-semibold bg-white border border-emerald-200 px-2 py-0.5 rounded">
                User ID: #{penyerahUserId}
              </span>
            </div>
          ) : null}

          {/* 6. PARAGRAF PERNYATAAN (INLINE NAMA UNIT & WILAYAH SESUAI TEMPLATE) */}
          <div className="pt-4 text-xs text-black leading-7">
            Dipergunakan untuk alat bantu kerja{' '}
            <input
              type="text"
              value={generalData.nama_unit}
              onChange={(e) => updateGeneral('nama_unit', e.target.value)}
              placeholder="<Nama Unit>"
              className="inline-block w-52 px-1.5 py-0.5 border-b border-red-400 focus:border-black focus:outline-none bg-red-50/30 font-semibold text-black placeholder:text-red-600 placeholder:italic"
            />{' '}
            di wilayah{' '}
            <input
              type="text"
              value={generalData.wilayah}
              onChange={(e) => {
                updateGeneral('wilayah', e.target.value);
                updateGeneral('tempat_serah_terima', e.target.value);
              }}
              placeholder="<Kantor Pusat/Daop/Divre/Balaiyasa>"
              className="inline-block w-64 px-1.5 py-0.5 border-b border-red-400 focus:border-black focus:outline-none bg-red-50/30 font-semibold text-black placeholder:text-red-600 placeholder:italic"
            />{' '}
            dan selanjutnya barang tersebut menjadi tanggung jawab penerima sepenuhnya serta wajib dirawat dengan penuh tanggung jawab.
          </div>

          {/* 7. TANDA TANGAN DUA PIHAK */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-6 pb-2 text-center text-xs text-black">
            <div className="flex flex-col items-center">
              <div>Yang Menyerahkan</div>
              <div className="h-20 flex items-center justify-center my-1">
                {hasServerSignature && serverSignatureUrl ? (
                  <img src={serverSignatureUrl} alt="Tanda tangan penyerah" className="h-14 mx-auto object-contain" />
                ) : (
                  <span className="text-[10px] italic text-slate-400">Dibubuhkan saat Sahkan &amp; Tanda Tangani</span>
                )}
              </div>
              <div className="min-w-[160px] border-b border-black font-bold px-3 pb-0.5">
                {penyerah.nama || '\u00A0'}
              </div>
              <div className="mt-1 font-mono text-[11px]">NIPP. {penyerah.nipp || '-'}</div>
            </div>

            <div className="flex flex-col items-center">
              <div>Yang Menerima</div>
              <div className="h-20 flex items-center justify-center my-1">
                <span className="text-[10px] italic text-slate-400">Menunggu tanda tangan pihak penerima</span>
              </div>
              <div className="min-w-[160px] border-b border-black font-bold px-3 pb-0.5">
                {penerima.nama || '\u00A0'}
              </div>
              <div className="mt-1 font-mono text-[11px]">NIPP. {penerima.nipp || '-'}</div>
            </div>
          </div>

          {/* 8. CATATAN KAKI TEMPLATE */}
          <div className="pt-4 text-xs text-black">
            *Mohon setelah di tandatangani, BAST dikembalikan ke alamat pengirim
          </div>

          {/* Catatan Pengantar Opsional (di luar cetak resmi) */}
          <div className="pt-4 border-t border-dashed border-slate-300 mt-4">
            <label className="block font-semibold text-[11px] text-slate-600 mb-1">
              Catatan Pengantar untuk Pihak Penerima (opsional, tidak tercetak pada BAST):
            </label>
            <textarea
              rows={2}
              value={note}
              maxLength={1000}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Mohon ditandatangani pihak penerima"
              className="w-full p-2 bg-slate-50/50 border border-slate-200 rounded text-xs text-black focus:outline-none focus:border-black resize-none"
            />
          </div>
        </div>

        {/* 7. TOMBOL AKSI */}
        <div className="flex flex-wrap justify-end items-center gap-3 mt-8 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => navigate(isEditMode ? `/bast-barang/${id}` : '/bast-barang')}
            className="px-6 py-2 bg-[#e03131] hover:bg-[#c92a2a] text-white font-bold text-xs rounded-md shadow-xs transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleOpenPreviewPdf}
            className="px-5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-md shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-sky-600" /> Pratinjau
          </button>
          <button
            type="button"
            disabled={isSavingDraft || isSubmitting || isLockedNonDraft}
            onClick={handleSaveDraft}
            className="px-5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSavingDraft ? 'Menyimpan...' : draftSavedAt ? 'Draf Tersimpan' : 'Simpan Draf'}
          </button>
          <button
            type="button"
            disabled={isSubmitting || isSavingDraft || isLockedNonDraft}
            onClick={handleOpenSignatureModal}
            className="px-6 py-2 bg-[#2b8a3e] hover:bg-[#237032] text-white font-bold text-xs rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <PenTool className="w-4 h-4" />}
            {isRevisionMode ? 'Perbarui & Tanda Tangani' : 'Sahkan & Tanda Tangani Langsung'}
          </button>
        </div>
      </div>

      {/* ================= MODAL: TANDA TANGAN PEMBUAT ================= */}
      {isSignatureModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
            <div className="bg-[#0b2046] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#f05a22] flex items-center justify-center">
                  <PenTool className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Tanda Tangan Langsung Pembuat BAST</h3>
                  <p className="text-[11px] text-slate-300">Langsung mengesahkan dan mengirim ke pihak penandatangan kedua</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSignatureModalOpen(false)}
                aria-label="Tutup"
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                <div className="flex justify-between items-center text-slate-500 font-medium">
                  <span>Tanggal Serah Terima:</span>
                  <span className="text-slate-800 font-bold">{generalData.tanggal_serah_terima}</span>
                </div>
                <div className="flex justify-between items-center text-slate-500 font-medium">
                  <span>Pihak Penyerah:</span>
                  <span className="text-slate-800 font-bold">{penyerah.nama} ({penyerah.nipp})</span>
                </div>
                <div className="flex justify-between items-center text-slate-500 font-medium">
                  <span>Pihak Penerima:</span>
                  <span className="text-slate-800 font-bold">{penerima.nama} ({penerima.nipp})</span>
                </div>
                <div className="flex justify-between items-center text-slate-500 font-medium">
                  <span>Pihak Penandatangan Kedua:</span>
                  <span className="text-[#f05a22] font-bold">User ID #{penyerahUserId}</span>
                </div>
                <div className="flex justify-between items-center text-slate-500 font-medium pt-1 border-t border-slate-200">
                  <span>Jumlah Barang Diserahkan:</span>
                  <span className="text-slate-900 font-bold">{items.length} Unit Item</span>
                </div>
              </div>

              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-600" />
                  <label htmlFor="bast-barang-pin" className="font-bold text-slate-800 block">
                    PIN Tanda Tangan Pembuat *
                  </label>
                </div>
                <input
                  id="bast-barang-pin"
                  type="password"
                  autoComplete="off"
                  value={signaturePin}
                  onChange={(e) => setSignaturePin(e.target.value)}
                  placeholder="Masukkan PIN tanda tangan"
                  className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-slate-900 font-mono tracking-widest font-bold focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                <p className="text-[10px] text-amber-800 leading-tight">
                  Wajib diisi untuk memvalidasi tanda tangan digital resmi pembuat BAST.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 block">Metode Tanda Tangan Digital Pembuat *</label>
                  <div className="flex gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => switchSignatureMode('draw')}
                      className={`px-2 py-0.5 rounded-md transition-all ${signatureMode === 'draw' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                        }`}
                    >
                      Goreskan Langsung
                    </button>
                    <button
                      type="button"
                      onClick={() => switchSignatureMode('upload')}
                      className={`px-2 py-0.5 rounded-md transition-all ${signatureMode === 'upload' ? 'bg-white text-[#f05a22] font-bold shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                        }`}
                    >
                      Unggah File PNG
                    </button>
                    {hasServerSignature && (
                      <button
                        type="button"
                        onClick={() => switchSignatureMode('saved')}
                        className={`px-2 py-0.5 rounded-md transition-all ${signatureMode === 'saved' ? 'bg-white text-emerald-700 font-bold shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                          }`}
                      >
                        TTD Profil
                      </button>
                    )}
                  </div>
                </div>

                {signatureMode === 'draw' && (
                  <div>
                    <div className="relative border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 hover:bg-white transition-colors">
                      <canvas
                        ref={canvasRef}
                        width={520}
                        height={160}
                        onPointerDown={startDrawing}
                        onPointerMove={draw}
                        onPointerUp={stopDrawing}
                        onPointerLeave={stopDrawing}
                        onPointerCancel={stopDrawing}
                        className="w-full h-40 cursor-crosshair touch-none"
                      />
                      {!hasDrawnSignature && (
                        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center text-slate-400 gap-1">
                          <PenTool className="w-5 h-5 text-slate-300" />
                          <span className="text-[11px] font-medium">
                            Goreskan tanda tangan di area ini menggunakan mouse atau layar sentuh
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex justify-between items-center mt-1.5">
                      <span className="text-[10px] text-slate-400 font-medium">
                        {hasDrawnSignature ? '✓ Tanda tangan tergores & siap diunggah' : 'Wajib menggambar tanda tangan'}
                      </span>
                      <button
                        type="button"
                        onClick={handleClearSignature}
                        className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:text-rose-800 font-semibold py-0.5 px-2 rounded hover:bg-rose-50"
                      >
                        <Eraser className="w-3 h-3" />
                        Hapus / Ulangi
                      </button>
                    </div>
                  </div>
                )}

                {signatureMode === 'upload' && (
                  <div className="space-y-2">
                    <div className="relative border-2 border-dashed border-slate-300 hover:border-[#f05a22] rounded-xl bg-slate-50 p-4 flex items-center justify-center min-h-32">
                      {signatureUploadPreview ? (
                        <div className="space-y-2 w-full">
                          <img
                            src={signatureUploadPreview}
                            alt="Preview TTD Upload"
                            className="h-24 max-w-full object-contain mx-auto border border-slate-200 rounded-lg p-2 bg-white"
                          />
                          <div className="flex items-center justify-center gap-2">
                            <span className="text-[11px] font-semibold text-emerald-700">
                              ✓ {selectedSignatureFile?.name || 'File tanda tangan terpilih'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSignatureFile(null);
                                setSignatureUploadPreview(null);
                              }}
                              className="text-[10px] text-rose-600 hover:underline font-bold"
                            >
                              Ganti
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label className="cursor-pointer flex flex-col items-center gap-2 w-full py-2">
                          <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-[#f05a22]">
                            <Upload className="w-5 h-5" />
                          </div>
                          <div className="text-center">
                            <span className="text-xs font-bold text-[#f05a22] hover:underline">
                              Klik untuk pilih file Tanda Tangan PNG / JPG
                            </span>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              Format didukung: PNG transparan, JPG, JPEG (Maksimal 5 MB)
                            </p>
                          </div>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/jpg,image/webp"
                            onChange={handleSignatureFileChange}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Tips: gunakan file <strong>.PNG transparan</strong> agar tanda tangan menyatu rapi pada dokumen.
                    </p>
                  </div>
                )}

                {signatureMode === 'saved' && (
                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 flex flex-col items-center justify-center min-h-36">
                    {serverSignatureUrl ? (
                      <div className="text-center space-y-2">
                        <img src={serverSignatureUrl} alt="Tanda Tangan Tersimpan" className="h-24 max-w-full object-contain mx-auto" />
                        <p className="text-[11px] text-emerald-700 font-semibold">
                          ✓ Menggunakan Tanda Tangan Resmi Profil Pegawai
                        </p>
                      </div>
                    ) : (
                      <p className="text-slate-400">Tidak ada tanda tangan tersimpan di profil akun Anda.</p>
                    )}
                  </div>
                )}
              </div>

              <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAgreementChecked}
                  onChange={(e) => setIsAgreementChecked(e.target.checked)}
                  className="mt-0.5 rounded text-[#f05a22] focus:ring-0"
                />
                <span className="text-[11px] text-slate-600 leading-snug">
                  Saya menyatakan dengan sesungguhnya bahwa Berita Acara Serah Terima Barang ini telah dibuat dengan benar, dan saya menandatanganinya secara digital dengan kesadaran penuh.
                </span>
              </label>

              {signatureError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{signatureError}</span>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsSignatureModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSubmitting || !signaturePin || !isAgreementChecked || (signatureMode === 'draw' && !hasDrawnSignature)}
                onClick={handleSubmitDocument}
                className="px-5 py-2 text-xs font-bold text-white bg-[#2b8a3e] hover:bg-[#237032] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors flex items-center gap-1.5"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Tanda Tangani & Kirim ke Pihak Kedua
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: CARI NIPP ================= */}
      {isSearchNippModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="bg-[#0b2046] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Search className="w-5 h-5 text-[#f05a22]" />
                <div>
                  <h3 className="font-bold text-sm">Pilih Pihak Penerima Berdasarkan NIPP</h3>
                  <p className="text-[10px] text-slate-300">Pencarian pegawai master SDM PT KAI</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSearchNippModalOpen(false)}
                aria-label="Tutup"
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={nippSearchQuery}
                onChange={(e) => setNippSearchQuery(e.target.value)}
                placeholder="Ketik NIPP atau nama pegawai..."
                className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#f05a22]"
              />
            </div>
            <div className="p-3 max-h-80 overflow-y-auto space-y-1.5">
              {allPegawai
                .filter((p) => {
                  const q = nippSearchQuery.toLowerCase();
                  return (
                    !q ||
                    p.nama.toLowerCase().includes(q) ||
                    p.nipp.toLowerCase().includes(q) ||
                    (p.jabatan || '').toLowerCase().includes(q)
                  );
                })
                .slice(0, 100)
                .map((p) => (
                  <div
                    key={p.nipp}
                    onClick={() => handleSelectPegawaiPenerima(p)}
                    className="p-3 rounded-lg border border-slate-200/80 hover:border-orange-300 hover:bg-orange-50/50 cursor-pointer flex items-center justify-between transition-colors group"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-[#f05a22]">{p.nama}</div>
                      <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                        NIPP: <span className="font-mono font-bold text-slate-700">{p.nipp}</span> • {p.jabatan}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {p.tempat_kedudukan} • User ID: #{p.id || 25}
                      </div>
                    </div>
                    <span className="text-[11px] bg-orange-100 group-hover:bg-[#f05a22] text-[#f05a22] group-hover:text-white font-bold px-2.5 py-1 rounded-md transition-colors">
                      Pilih
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: INVENTARIS SAP ================= */}
      {isSapModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[85vh]">
            <div className="bg-[#0b2046] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-sky-400" />
                <div>
                  <h3 className="font-bold text-sm">Pilih Aset dari Master Inventaris SAP</h3>
                  <p className="text-[11px] text-slate-300">Aset yang dipilih akan dimasukkan ke dalam daftar BAST</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSapModalOpen(false)}
                aria-label="Tutup"
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={sapSearchTerm}
                  onChange={(e) => setSapSearchTerm(e.target.value)}
                  placeholder="Cari nomor inventaris atau nama perangkat..."
                  className="w-full text-xs bg-transparent focus:outline-none text-slate-800"
                />
              </div>
              <MasterImportActions module="assets" label="Master Aset" compact onImported={() => handleOpenSapModal()} />
            </div>

            <div className="overflow-y-auto p-4 flex-1">
              {isLoadingAssets ? (
                <div className="py-12 flex flex-col items-center justify-center text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600 mb-2" />
                  <p className="text-xs">Mengambil data dari server SAP...</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {sapAssets
                    .map(normalizeMasterAsset)
                    .filter((a) => {
                      const q = sapSearchTerm.toLowerCase();
                      return (
                        !q ||
                        a.ci_id.toLowerCase().includes(q) ||
                        a.product_name.toLowerCase().includes(q) ||
                        a.manufacturer.toLowerCase().includes(q) ||
                        a.serial_number.toLowerCase().includes(q) ||
                        a.tier_1.toLowerCase().includes(q) ||
                        a.tier_2.toLowerCase().includes(q) ||
                        a.tier_3.toLowerCase().includes(q) ||
                        a.site.toLowerCase().includes(q)
                      );
                    })
                    .map((asset) => {
                      const isChecked = selectedSapIds.includes(asset.id);
                      const isDestroyed = asset.is_destroyed;
                      const badge = getStatusCiBadge(asset.status_ci, isDestroyed);
                      return (
                        <div
                          key={asset.id}
                          onClick={() => {
                            if (isDestroyed) return;
                            setSelectedSapIds((prev) =>
                              isChecked ? prev.filter((x) => x !== asset.id) : [...prev, asset.id]
                            );
                          }}
                          className={`p-3 rounded-lg border flex items-center justify-between transition-colors ${isDestroyed
                            ? 'opacity-50 bg-rose-50/30 border-rose-200 cursor-not-allowed'
                            : isChecked
                              ? 'border-blue-500 bg-blue-50/60 cursor-pointer'
                              : 'border-slate-200 hover:bg-slate-50 cursor-pointer'
                            }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isDestroyed}
                              onChange={() => { }}
                              className={`rounded text-blue-600 ${isDestroyed ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'}`}
                            />
                            <div>
                              <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                                <span>{asset.product_name || '-'}</span>
                                {asset.status_ci && (
                                  <span className={`px-2 py-0.5 rounded text-[10px] border inline-flex items-center gap-1 ${badge.badgeClass}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                                    {badge.label}
                                  </span>
                                )}
                              </div>
                              {isDestroyed ? (
                                <div className="text-[10px] font-bold text-rose-600 mt-0.5">
                                  Aset telah dimusnahkan (Destroyed) dan tidak dapat dipilih
                                </div>
                              ) : (
                                <>
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    Manufacturer: <span className="font-semibold text-slate-700">{asset.manufacturer || '-'}</span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 mt-0.5">
                                    {[asset.tier_1_display, asset.tier_2, asset.tier_3, asset.site].filter(Boolean).join(' • ')}
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold text-[#f05a22]">{asset.ci_id}</span>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">{selectedSapIds.length} item dipilih</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsSapModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs text-slate-600 hover:text-slate-800"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={selectedSapIds.length === 0}
                  onClick={handleImportSelectedSap}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#f05a22] hover:bg-[#d94e18] disabled:opacity-50 text-white rounded-lg"
                >
                  Tambahkan ke Formulir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: PRATINJAU PDF ================= */}
      {isPreviewPdfModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-2xl max-w-5xl w-full overflow-hidden border border-slate-200 flex flex-col h-[90vh]">
            <div className="bg-[#0b2046] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-sky-400" />
                <div>
                  <h3 className="font-bold text-sm">Pratinjau PDF Berita Acara Serah Terima Barang (HO-01)</h3>
                  <p className="text-[11px] text-slate-300">Format resmi langsung dari template backend SIPAKAI</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {previewPdfBlobUrl && (
                  <a
                    href={previewPdfBlobUrl}
                    download={`BAST-HO01-${generalData.wilayah || 'Draft'}.pdf`}
                    className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh PDF
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleClosePreviewPdf}
                  aria-label="Tutup pratinjau"
                  className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 p-2 sm:p-4 overflow-hidden flex items-center justify-center">
              {isLoadingPreviewPdf ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 text-slate-500">
                  <Loader2 className="w-8 h-8 text-[#f05a22] animate-spin" />
                  <p className="text-xs font-medium">Menghasilkan pratinjau dokumen dari template backend...</p>
                </div>
              ) : previewPdfError ? (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 p-6 rounded-xl max-w-md text-center space-y-2">
                  <p className="text-sm font-semibold">Gagal memuat pratinjau PDF</p>
                  <p className="text-xs text-rose-600">{previewPdfError}</p>
                  <button
                    type="button"
                    onClick={handleOpenPreviewPdf}
                    className="mt-2 px-3 py-1.5 text-xs font-medium bg-rose-600 text-white rounded-lg hover:bg-rose-700"
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : previewPdfBlobUrl ? (
                <iframe
                  src={previewPdfBlobUrl}
                  title="Pratinjau PDF BAST Barang"
                  className="w-full h-full rounded-lg border border-slate-300 shadow-sm bg-white"
                />
              ) : null}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-xs text-slate-500">
              <span>* Pratinjau dihasilkan langsung menggunakan engine DomPDF backend.</span>
              <button
                type="button"
                onClick={handleClosePreviewPdf}
                className="px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GABUNGKAN BEBERAPA PERMOHONAN BAST BARANG */}
      <Dsp01PullModal
        isOpen={isMergeModalOpen}
        onClose={() => setIsMergeModalOpen(false)}
        targetType="ho01"
        sourceType="ho01"
        onSelectPrefill={handleMergePrefill}
        customTitle="Gabungkan Beberapa Permohonan Serah Terima Barang (HO-01)"
        customSubtitle="Pilih satu atau beberapa permohonan BAST Barang yang telah disetujui untuk digabungkan ke dalam satu Berita Acara Serah Terima."
      />
    </div>
  );
}
