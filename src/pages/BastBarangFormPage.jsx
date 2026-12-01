import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  Laptop,
  Monitor,
  Plus,
  Database,
  Search,
  Trash2,
  Eye,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Save,
  Check,
  X,
  Lock,
  ArrowLeft,
  Loader2,
  Building2,
  UserCheck,
  PenTool,
  Calendar,
  Eraser,
  KeyRound,
  Send,
  Info,
  Edit3,
  FileEdit,
  Upload,
  Image,
  Layers,
  Sparkles
} from 'lucide-react';
import { api } from '../services/api';
import DocumentImportActions from '../components/DocumentImportActions';
import MasterImportActions from '../components/MasterImportActions';
import { normalizeMasterAsset, getStatusCiBadge } from '../components/MasterAssetPickerModal';
import Dsp01PullModal from '../components/Dsp01PullModal';
// Default master pegawai list (can be extended later)
const DEFAULT_MASTER_PEGAWAI = [];

const DEFAULT_ITEMS = [
  {
    id: 1,
    nama_barang: 'Laptop Dell',
    brand_series: 'Latitude 5440',
    no_inventaris: 'INV-001',
    serial_number: 'SN-001',
    keterangan: 'Kondisi baik',
  },
];

export default function BastBarangFormPage({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isEditMode = Boolean(id);

  const [isLoadingDoc, setIsLoadingDoc] = useState(isEditMode);
  const [existingDoc, setExistingDoc] = useState(null);
  const [isLockedNonDraft, setIsLockedNonDraft] = useState(false);

  // Multi-Permohonan Merging states
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [mergedParentIds, setMergedParentIds] = useState([]);
  const [mergedParentDocs, setMergedParentDocs] = useState([]);


  // --- 4. Penandatangan Kedua (penyerah_user_id) ---
  const [penyerahUserId, setPenyerahUserId] = useState(25);

  // Note field removed as per requirement

  // --- 6. PIN Tanda Tangan Pembuat (signature_pin) ---
  const [signaturePin, setSignaturePin] = useState('123456');

  // --- 7. Daftar Barang (items) ---
  const [items, setItems] = useState(DEFAULT_ITEMS);

  // --- User list from API / Master ---
  const [apiUsers, setApiUsers] = useState([]);

  // --- Modals State ---
  const [isSapModalOpen, setIsSapModalOpen] = useState(false);
  const [sapAssets, setSapAssets] = useState([]);
  const [isLoadingAssets, setIsLoadingAssets] = useState(false);
  const [selectedSapIds, setSelectedSapIds] = useState([]);
  const [sapSearchTerm, setSapSearchTerm] = useState('');

  const [isSearchNippModalOpen, setIsSearchNippModalOpen] = useState(false);
  const [nippSearchQuery, setNippSearchQuery] = useState('');

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  const [isPreviewPdfModalOpen, setIsPreviewPdfModalOpen] = useState(false);
  const [previewPdfBlobUrl, setPreviewPdfBlobUrl] = useState(null);
  const [isLoadingPreviewPdf, setIsLoadingPreviewPdf] = useState(false);
  const [previewPdfError, setPreviewPdfError] = useState(null);

  const handleOpenPreviewPdf = async () => {
    setIsPreviewPdfModalOpen(true);
    setIsLoadingPreviewPdf(true);
    setPreviewPdfError(null);
    if (previewPdfBlobUrl) {
      URL.revokeObjectURL(previewPdfBlobUrl);
      setPreviewPdfBlobUrl(null);
    }

    try {
      const payload = {
        type: 'ho01',
        data: {
          ...generalData,
          penyerah,
          penerima,
        },
        items: items.map((it) => ({
          nama_barang: it.nama_barang,
          brand_series: it.brand_series || null,
          no_inventaris: it.no_inventaris,
          serial_number: it.serial_number || null,
          keterangan: it.keterangan || null,
        })),
      };

      const blob = await api.previewPdf(payload);
      const url = URL.createObjectURL(blob);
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
    if (previewPdfBlobUrl) {
      URL.revokeObjectURL(previewPdfBlobUrl);
      setPreviewPdfBlobUrl(null);
    }
  };

  // --- Tanda Tangan Langsung (Direct Signature Modal) ---
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [note, setNote] = useState('');
  // --- 1. Field Data: Informasi Serah Terima (manual input) ---
  const [generalData, setGeneralData] = useState({
    tanggal_serah_terima: '',
    tempat_serah_terima: '',
    nama_unit: '',
    wilayah: ''
  });
  // --- 2. Field Data: Penyerah (auto dari user login) ---
  const [penyerah, setPenyerah] = useState({
    nama: user?.name || user?.nama || '',
    nipp: user?.nip || '',
    jabatan: user?.roleLabel || user?.jabatan || 'Staff Unit TI',
    tempat_kedudukan: user?.location || user?.unit_kerja || 'Daop 6 Yogyakarta',
    personal_area: user?.location || user?.unit_kerja || 'PA01'
  });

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
  // --- 3. Field Data: Penerima (manual input) ---
  const [penerima, setPenerima] = useState({
    nama: '',
    nipp: '',
    jabatan: '',
    tempat_kedudukan: '',
    personal_area: ''
  });
  const [signatureMode, setSignatureMode] = useState('draw'); // 'draw' | 'upload' | 'saved'
  const [hasDrawnSignature, setHasDrawnSignature] = useState(false);
  const [selectedSignatureFile, setSelectedSignatureFile] = useState(null);
  const [signatureUploadPreview, setSignatureUploadPreview] = useState(null);
  const [hasServerSignature, setHasServerSignature] = useState(false);
  const [serverSignatureUrl, setServerSignatureUrl] = useState(null);
  const [isAgreementChecked, setIsAgreementChecked] = useState(true);
  const [signatureError, setSignatureError] = useState(null);

  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);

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
    reader.onload = (ev) => {
      setSignatureUploadPreview(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  // --- Submission State ---
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState(null); // timestamp of last successful draft save
  const [submitSuccess, setSubmitSuccess] = useState(null);
  const [submitError, setSubmitError] = useState(null);


  // Fetch draft document when in Edit Mode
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
        if (status && status !== 'draft' && status !== 'draf' && status !== 'rejected' && status !== 'ditolak') {
          setIsLockedNonDraft(true);
        }

        if (data.tanggal_serah_terima || data.tempat_serah_terima || data.nama_unit || data.wilayah) {
          setGeneralData({
            tanggal_serah_terima: data.tanggal_serah_terima || '',
            tempat_serah_terima: data.tempat_serah_terima || '',
            nama_unit: data.nama_unit || '',
            wilayah: data.wilayah || '',
          });
        }
        if (data.penyerah) {
          setPenyerah({
            nama: data.penyerah.nama || '',
            nipp: data.penyerah.nipp || '',
            jabatan: data.penyerah.jabatan || '',
            tempat_kedudukan: data.penyerah.tempat_kedudukan || '',
            personal_area: data.penyerah.personal_area || '',
          });
        }
        if (data.penerima) {
          setPenerima({
            nama: data.penerima.nama || '',
            nipp: data.penerima.nipp || '',
            jabatan: data.penerima.jabatan || '',
            tempat_kedudukan: data.penerima.tempat_kedudukan || '',
            personal_area: data.penerima.personal_area || '',
          });
        }
        const secondPartyId = doc.penyerah_user_id || data.penyerah_user_id || doc.approver_id;
        if (secondPartyId) setPenyerahUserId(Number(secondPartyId));

        const docItems = doc.items || data.items;
        if (Array.isArray(docItems) && docItems.length > 0) {
          setItems(docItems.map((it, idx) => ({
            id: it.id || idx + 1,
            nama_barang: it.nama_barang || it.nama || '',
            brand_series: it.brand_series || it.brand || '',
            no_inventaris: it.no_inventaris || it.nomor_inventaris || '',
            serial_number: it.serial_number || '',
            keterangan: it.keterangan || '',
          })));
        }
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

  // Load registered users and user signature
  useEffect(() => {
    async function loadInitialData() {
      try {
        const res = await api.getApprovers('all=1').catch(() => null);
        const list = Array.isArray(res) ? res : (res?.data || []);
        setApiUsers(list);

        // Auto-select valid second party who is not the current user
        if (list.length > 0) {
          const other = list.find((u) => !user?.id || Number(u.id) !== Number(user.id));
          if (other) {
            setPenyerahUserId(Number(other.id));
          }
        }

        // Check user profile for registered signature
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
  }, [user]);

  // Combined master list of searchable pegawai
  const allPegawai = useMemo(() => {
    const list = [...DEFAULT_MASTER_PEGAWAI];
    apiUsers.forEach((u) => {
      const nip = u.nip || `KAI-${u.id}`;
      if (!list.some((p) => p.nipp === nip || Number(p.id) === Number(u.id))) {
        list.push({
          id: u.id,
          nipp: nip,
          nama: u.name || u.nama || 'Pegawai KAI',
          jabatan: typeof u.jabatan === 'object' ? u.jabatan?.nama : (u.jabatan || 'Staff'),
          tempat_kedudukan: u.unit_kerja || 'Daop 6 Yogyakarta',
          personal_area: 'PA02',
          unit: u.unit_kerja || 'Unit Teknologi Informasi'
        });
      }
    });
    return list;
  }, [apiUsers]);

  // Handle Select Pegawai from NIPP Search
  const handleSelectPegawaiPenerima = (pegawai) => {
    setPenerima({
      nama: pegawai.nama,
      nipp: pegawai.nipp,
      jabatan: pegawai.jabatan,
      tempat_kedudukan: pegawai.tempat_kedudukan,
      personal_area: pegawai.personal_area || 'PA02',
    });
    // Set penandatangan kedua ke user id pegawai ini jika ada
    if (pegawai.id) {
      setPenyerahUserId(Number(pegawai.id));
    }
    setIsSearchNippModalOpen(false);
    setNippSearchQuery('');
  };

  // Canvas Signature Handlers
  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0a192f';
    ctx.lineWidth = 2.5;
  };

  useEffect(() => {
    if (isSignatureModalOpen && signatureMode === 'draw') {
      setTimeout(() => initCanvas(), 50);
    }
  }, [isSignatureModalOpen, signatureMode]);

  const getCanvasCoords = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height)
    };
  };

  const startDrawing = (e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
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
    e.preventDefault();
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
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawnSignature(false);
  };

  // Load SAP Master Assets
  const handleOpenSapModal = async () => {
    setIsSapModalOpen(true);
    setSelectedSapIds([]);
    try {
      setIsLoadingAssets(true);
      const res = await api.getAssets().catch(() => null);
      const rawList = Array.isArray(res) ? res : (res?.data || []);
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

  // Add empty manual asset row
  const handleAddManualAsset = () => {
    const newItem = {
      id: Date.now(),
      nama_barang: '',
      brand_series: '',
      no_inventaris: `INV-00${items.length + 1}`,
      serial_number: '',
      keterangan: 'Kondisi baik',
    };
    setEditingItem(newItem);
    setIsEditModalOpen(true);
  };

  const handleSaveEditedItem = (saved) => {
    if (!saved.nama_barang || !saved.nama_barang.trim()) {
      alert('Nama barang wajib diisi');
      return;
    }
    if (!saved.no_inventaris || !saved.no_inventaris.trim()) {
      alert('Nomor inventaris wajib diisi');
      return;
    }
    setItems((prev) => {
      const exists = prev.some((it) => it.id === saved.id);
      if (exists) {
        return prev.map((it) => (it.id === saved.id ? saved : it));
      }
      return [...prev, saved];
    });
    setIsEditModalOpen(false);
    setEditingItem(null);
  };

  const handleDeleteItem = (id) => {
    if (items.length <= 1) {
      alert('Dokumen BAST Barang wajib memiliki minimal 1 (satu) item barang.');
      return;
    }
    setItems(items.filter((it) => it.id !== id));
  };

  // Validate form prior to submit or draft
  const validateForm = () => {
    if (!generalData.tanggal_serah_terima || !generalData.tempat_serah_terima || !generalData.nama_unit || !generalData.wilayah) {
      setSubmitError('Informasi umum serah terima (Tanggal, Tempat, Nama Unit, Wilayah) wajib lengkap.');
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

    return true;
  };

  // -----------------------------------------------------------------------
  // handleSaveDraft: simpan/update draft tanpa submit, lalu refresh state
  // -----------------------------------------------------------------------
  const handleSaveDraft = async () => {
    if (!validateForm()) return;
    setIsSavingDraft(true);
    setSubmitError(null);
    setDraftSavedAt(null);

    const payload = {
      type: 'ho01',
      data: {
        tanggal_serah_terima: generalData.tanggal_serah_terima,
        tempat_serah_terima: generalData.tempat_serah_terima,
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
          owner_responsible: penerima.nama,
          custodian: generalData.nama_unit,
        },
      },
      items: items.map((it) => ({
        id: it.id,
        nama_barang: it.nama_barang,
        brand_series: it.brand_series || null,
        no_inventaris: it.no_inventaris,
        serial_number: it.serial_number || null,
        keterangan: it.keterangan || null,
      })),
      submit: false,
      approver_id: Number(penyerahUserId) || 25,
    };

    try {
      let savedDoc;
      if (isEditMode) {
        // Update existing draft — kirim seluruh form terbaru
        const res = await api.updateDocument(id, payload);
        console.log('Update draft response:', res);
        savedDoc = res?.document || res?.data || res;
      } else {
        // Buat draft baru
        const res = await api.createDocument(payload);
        savedDoc = res?.document || res?.data || res;
        // Redirect ke edit route agar URL mendapat ID
        const newId = savedDoc?.id;
        if (newId) {
          setIsSavingDraft(false);
          setDraftSavedAt(new Date());
          setTimeout(() => navigate(`/bast-barang/${newId}/edit`), 800);
          return;
        }
      }

      // Refresh state dari respons server (pakai data terbaru yang tersimpan)
      const doc = savedDoc || {};
      const data = doc?.data || {};

      if (data.tanggal_serah_terima || data.tempat_serah_terima || data.nama_unit || data.wilayah) {
        setGeneralData({
          tanggal_serah_terima: data.tanggal_serah_terima || generalData.tanggal_serah_terima,
          tempat_serah_terima: data.tempat_serah_terima || generalData.tempat_serah_terima,
          nama_unit: data.nama_unit || generalData.nama_unit,
          wilayah: data.wilayah || generalData.wilayah,
        });
      }
      if (data.penyerah) {
        setPenyerah((prev) => ({
          nama: data.penyerah.nama || prev.nama,
          nipp: data.penyerah.nipp || prev.nipp,
          jabatan: data.penyerah.jabatan || prev.jabatan,
          tempat_kedudukan: data.penyerah.tempat_kedudukan || prev.tempat_kedudukan,
          personal_area: data.penyerah.personal_area || prev.personal_area,
        }));
      }
      if (data.penerima) {
        setPenerima((prev) => ({
          nama: data.penerima.nama || prev.nama,
          nipp: data.penerima.nipp || prev.nipp,
          jabatan: data.penerima.jabatan || prev.jabatan,
          tempat_kedudukan: data.penerima.tempat_kedudukan || prev.tempat_kedudukan,
          personal_area: data.penerima.personal_area || prev.personal_area,
        }));
      }
      // Note handling removed (state no longer exists)
      const secondPartyId = doc.penyerah_user_id || data.penyerah_user_id || doc.approver_id;
      if (secondPartyId) setPenyerahUserId(Number(secondPartyId));
      const docItems = doc.items || data.items;
      if (Array.isArray(docItems) && docItems.length > 0) {
        setItems(docItems.map((it, idx) => ({
          id: it.id || idx + 1,
          nama_barang: it.nama_barang || it.nama || 'Perangkat TI',
          brand_series: it.brand_series || it.brand || '',
          no_inventaris: it.no_inventaris || it.nomor_inventaris || '',
          serial_number: it.serial_number || '',
          keterangan: it.keterangan || '',
        })));
      }

      setDraftSavedAt(new Date());
      // Auto-hide success badge setelah 4 detik
      setTimeout(() => setDraftSavedAt(null), 4000);
    } catch (err) {
      console.error('Save draft error:', err);
      setSubmitError('Gagal menyimpan draf: ' + (err.message || 'Terjadi kesalahan'));
    } finally {
      setIsSavingDraft(false);
    }
  };

  // Triggered when user clicks "Sahkan & Tanda Tangani Langsung"
  const handleOpenSignatureModal = () => {
    setSubmitError(null);
    setSubmitSuccess(null);
    if (!validateForm()) return;
    setIsSignatureModalOpen(true);
  };

  // Execute Submission
  const handleSubmitDocument = async (submitNow) => {
    if (!validateForm()) return;

    if (submitNow) {
      if (!signaturePin || !signaturePin.trim()) {
        setSignatureError('PIN tanda tangan pembuat (signature_pin) wajib diisi.');
        return;
      }
      if (signatureMode === 'upload' && !selectedSignatureFile) {
        setSignatureError('Silakan pilih berkas gambar tanda tangan (PNG/JPG) terlebih dahulu. Tanda tangan tidak boleh kosong.');
        return;
      }
      if (signatureMode === 'draw' && !hasDrawnSignature) {
        setSignatureError('Silakan goreskan tanda tangan pada bidang kanvas terlebih dahulu. Tanda tangan tidak boleh kosong.');
        return;
      }
      if (signatureMode === 'saved' && !hasServerSignature) {
        setSignatureError('Akun Anda belum memiliki tanda tangan tersimpan. Silakan pilih opsi Goresan Langsung atau Upload Gambar.');
        return;
      }
      if (!isAgreementChecked) {
        setSignatureError('Harap centang konfirmasi pernyataan keabsahan serah terima.');
        return;
      }
    }

    setIsSubmitting(true);
    setSubmitError(null);
    setSignatureError(null);

    try {
      const secondPartyId = Number(penyerahUserId) || 25;

      // 1. Jika submitNow dan mode upload atau draw, upload tanda tangan ke profil user di backend terlebih dahulu
      if (submitNow) {
        if (signatureMode === 'upload' && selectedSignatureFile) {
          const formData = new FormData();
          formData.append('signature', selectedSignatureFile);
          formData.append('pin', String(signaturePin).trim());
          await api.uploadSignature(formData);
        } else if (signatureMode === 'draw' && hasDrawnSignature && canvasRef.current) {
          const canvas = canvasRef.current;
          const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
          if (blob) {
            const formData = new FormData();
            formData.append('signature', blob, 'signature_draw.png');
            formData.append('pin', String(signaturePin).trim());
            await api.uploadSignature(formData);
          }
        }
      }

      // 2. Struktur payload sesuai format spesifikasi BAST Barang (HO-01)
      let payload = {
        type: 'ho01',
        ...(mergedParentIds.length > 0 ? { parent_id: Number(mergedParentIds[0]), parent_ids: mergedParentIds.map(Number) } : {}),
        data: {
          ...(mergedParentIds.length > 0 ? { merged_parent_ids: mergedParentIds.map(Number), merged_references: mergedParentDocs.map((d) => d.number), is_berita_acara: true } : {}),
          tanggal_serah_terima: generalData.tanggal_serah_terima,
          tempat_serah_terima: generalData.tempat_serah_terima,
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
            owner_responsible: penerima.nama,
            custodian: generalData.nama_unit,
          },
        },
        items: items.map((it) => ({
          nama_barang: it.nama_barang,
          brand_series: it.brand_series || null,
          no_inventaris: it.no_inventaris,
          serial_number: it.serial_number || null,
          keterangan: it.keterangan || null,
        })),
        submit: submitNow,
      };

      if (submitNow) {
        payload.penyerah_user_id = secondPartyId;
        payload.approver_id = secondPartyId;
        payload.signature_pin = String(signaturePin).trim();
        // Note omitted from payload (state removed)
      } else {
        payload.approver_id = secondPartyId;
      }

      let res;
      let targetDocId = id;

      if (isEditMode) {
        const isRejectedDoc = String(existingDoc?.status || '').toLowerCase() === 'rejected';
        if (isRejectedDoc && submitNow) {
          res = await api.reviseDocument(id, {
            data: payload.data,
            items: payload.items,
            catatan_revisi: note && note.trim() ? note.trim() : 'Telah diperbaiki sesuai catatan.',
          });
        } else {
          // A. Perbarui data formulir draf terlebih dahulu
          await api.updateDocument(id, {
            data: payload.data,
            items: payload.items,
          });

          // B. Jika user mengesahkan & tanda tangan langsung, panggil endpoint submit agar status resmi menjadi in_review
          if (submitNow) {
            res = await api.submitDocument(id, {
              approver_id: secondPartyId,
              penyerah_user_id: secondPartyId,
              signature_pin: String(signaturePin).trim(),
              note: note && note.trim() ? note.trim() : null,
            });
          }
        }
      } else {
        // Buat dokumen baru di server
        res = await api.createDocument(payload);
        targetDocId = res?.document?.id || res?.data?.id || res?.id;
      }

      setIsSignatureModalOpen(false);
      setSubmitSuccess(
        submitNow
          ? 'BAST Barang berhasil ditandatangani pembuat dan status resmi diajukan (in_review)!'
          : (isEditMode ? 'Perubahan draf BAST Barang berhasil disimpan!' : 'Draf BAST Barang baru berhasil disimpan!')
      );

      setTimeout(() => {
        if (targetDocId) {
          navigate(`/bast-barang/${targetDocId}`);
        } else {
          navigate('/bast-barang');
        }
      }, 1500);
    } catch (err) {
      console.error('Submission error:', err);
      const msg = err.message || (err.errors ? Object.values(err.errors).flat().join(', ') : 'Gagal memproses dokumen BAST.');
      setSubmitError(msg);
      if (isSignatureModalOpen) {
        setSignatureError(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingDoc) {
    return (
      <div className="w-full max-w-4xl mx-auto py-24 text-center space-y-4">
        <Loader2 className="w-8 h-8 text-[#f05a22] animate-spin mx-auto" />
        <p className="text-sm font-semibold text-slate-700">Memuat data draf BAST Barang...</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 pb-24 select-none">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate(isEditMode ? `/bast-barang/${id}` : '/bast-barang')}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 font-medium mb-1 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {isEditMode ? 'Kembali ke Pratinjau Dokumen' : 'Kembali ke Daftar BAST'}
          </button>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {isEditMode ? `Edit Draf BAST Barang #${id}` : 'Formulir BAST Serah Terima Barang (HO-01)'}
            </h1>
            {isEditMode ? (
              <span className="text-[11px] font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1 shadow-2xs">
                <Edit3 className="w-3 h-3 text-amber-700" />
                MODE EDIT DRAF
              </span>
            ) : (
              <span className="text-[11px] font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                ALUR DUA PIHAK (TANPA APPROVAL)
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-4xl leading-relaxed">
            {isEditMode
              ? 'Anda sedang mengedit berkas draf BAST. Perubahan data dapat disimpan kembali sebagai draf atau langsung disahkan & ditandatangani secara digital.'
              : 'Berita Acara Serah Terima Barang / Perangkat Keras TI antar pegawai PT Kereta Api Indonesia (Persero). Dokumen langsung ditandatangani oleh pembuat dan diteruskan langsung ke pihak penandatangan kedua tanpa alur approval bertingkat.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
                if (importedData.penyerah) {
                  setPenyerah((prev) => ({ ...prev, ...importedData.penyerah }));
                }
                if (importedData.penerima) {
                  setPenerima((prev) => ({ ...prev, ...importedData.penerima }));
                }
              }
              if (Array.isArray(importedItems) && importedItems.length > 0) {
                setItems(
                  importedItems.map((it, idx) => ({
                    id: Date.now() + idx,
                    nama_barang: it.nama_barang || it.nama_aset || '',
                    brand_series: it.brand_series || it.brand || '',
                    no_inventaris: it.no_inventaris || it.id_aset || '',
                    serial_number: it.serial_number || it.serial_nomor || '',
                    keterangan: it.keterangan || '',
                  }))
                );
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
        </div>
      </div>

      {/* Multi-Permohonan Merged Badge */}
      {mergedParentDocs.length > 0 && (
        <div className="p-3.5 bg-blue-50/90 border border-blue-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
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

      {/* Non-Draft Lock Notice */}
      {isLockedNonDraft && (
        <div className="p-4 bg-amber-50 border-2 border-amber-300 text-amber-900 rounded-xl text-xs font-medium flex items-center justify-between gap-4 shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              <strong>Perhatian:</strong> Dokumen BAST ini tidak lagi berstatus draf (Status: <strong className="uppercase">{existingDoc?.status || 'in_review'}</strong>). Dokumen yang sudah ditandatangani atau dalam proses penandatanganan pihak kedua tidak dapat diedit kembali.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/bast-barang/${id}`)}
            className="px-3.5 py-1.5 bg-[#0a192f] hover:bg-[#122b52] text-white rounded-lg font-bold shrink-0 transition-colors"
          >
            Buka Dokumen
          </button>
        </div>
      )}

      {/* Notification Banner */}
      {submitSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-sm font-semibold flex items-center justify-between shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{submitSuccess} Mengalihkan ke halaman utama...</span>
          </div>
          <button type="button" onClick={() => setSubmitSuccess(null)} className="text-emerald-700 hover:text-emerald-900">
            ✕
          </button>
        </div>
      )}

      {submitError && (
        <div className="p-4 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl text-sm font-semibold flex items-center justify-between shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{submitError}</span>
          </div>
          <button type="button" onClick={() => setSubmitError(null)} className="text-rose-700 hover:text-rose-900">
            ✕
          </button>
        </div>
      )}

      {/* SECTION 1: INFORMASI SERAH TERIMA */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="bg-[#0a192f] text-white p-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center text-white">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs font-bold tracking-tight">1. Informasi Serah Terima</h2>
              <p className="text-[10px] text-slate-300">Waktu, tempat, unit kerja, dan wilayah kedinasan</p>
            </div>
          </div>
          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-white/15 text-white">
            DATA BAST
          </span>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Tanggal Serah Terima *
            </label>
            <input
              type="date"
              value={generalData.tanggal_serah_terima}
              onChange={(e) => setGeneralData({ ...generalData, tanggal_serah_terima: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-semibold focus:ring-1 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Tempat Serah Terima *
            </label>
            <input
              type="text"
              value={generalData.tempat_serah_terima}
              onChange={(e) => setGeneralData({ ...generalData, tempat_serah_terima: e.target.value })}
              placeholder="Contoh: Daop 6 Yogyakarta"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Nama Unit Pengelola *
            </label>
            <input
              type="text"
              value={generalData.nama_unit}
              onChange={(e) => setGeneralData({ ...generalData, nama_unit: e.target.value })}
              placeholder="Contoh: Unit Teknologi Informasi"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Wilayah Kedinasan *
            </label>
            <input
              type="text"
              value={generalData.wilayah}
              onChange={(e) => setGeneralData({ ...generalData, wilayah: e.target.value })}
              placeholder="Contoh: Daop 6 Yogyakarta"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* SECTION 2: IDENTITAS DUA PIHAK (PENYERAH & PENERIMA) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-md bg-[#0a192f] text-white flex items-center justify-center text-xs font-bold shadow-xs">
              2
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Identitas Dua Pihak</h2>
              <p className="text-xs text-slate-500">
                Pihak yang menyerahkan dan pihak penerima yang bertanggung jawab langsung atas barang.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#f05a22] bg-orange-50 px-2.5 py-1 rounded-full border border-orange-200">
            <RotateCcw className="w-3.5 h-3.5" />
            <span>LANGSUNG ANTAR PIHAK</span>
          </div>
        </div>

        {/* Two Cards Container */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* PIHAK I: PENYERAH */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between">
            <div>
              <div className="bg-[#0a192f] text-white p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center text-white">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold tracking-tight">Pihak I — Pihak Penyerah</h3>
                    <p className="text-[10px] text-slate-300">Pengelola / Pemegang Barang</p>
                  </div>
                </div>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-white/15 text-white">
                  PENYERAH
                </span>
              </div>

              <div className="p-4 space-y-3.5 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700">Nama Lengkap Penyerah *</label>
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-medium bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                      <Lock className="w-2.5 h-2.5" /> Terverifikasi SSO
                    </span>
                  </div>
                  <input
                    type="text"
                    value={penyerah.nama}
                    onChange={(e) => setPenyerah({ ...penyerah, nama: e.target.value })}
                    placeholder="Budi Santoso"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">NIPP *</label>
                    <input
                      type="text"
                      value={penyerah.nipp}
                      onChange={(e) => setPenyerah({ ...penyerah, nipp: e.target.value })}
                      placeholder="P001"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Jabatan *</label>
                    <input
                      type="text"
                      value={penyerah.jabatan}
                      onChange={(e) => setPenyerah({ ...penyerah, jabatan: e.target.value })}
                      placeholder="Manager"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Tempat Kedudukan *</label>
                    <input
                      type="text"
                      value={penyerah.tempat_kedudukan}
                      onChange={(e) => setPenyerah({ ...penyerah, tempat_kedudukan: e.target.value })}
                      placeholder="Yogyakarta"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Personal Area *</label>
                    <input
                      type="text"
                      value={penyerah.personal_area}
                      onChange={(e) => setPenyerah({ ...penyerah, personal_area: e.target.value })}
                      placeholder="PA01"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono font-semibold focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-slate-50/80 border-t border-slate-100 px-4 py-2.5 flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-medium text-slate-600">Pihak I Pembuat BAST</span>
              <span className="font-semibold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded shadow-2xs font-mono">
                {penyerah.personal_area}
              </span>
            </div>
          </div>

          {/* PIHAK II: PENERIMA */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between">
            <div>
              <div className="bg-[#f05a22] text-white p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center text-white">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold tracking-tight">Pihak II — Pihak Penerima</h3>
                    <p className="text-[10px] text-white/90">Penanggung Jawab Langsung Barang</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsSearchNippModalOpen(true)}
                    className="inline-flex items-center gap-1 bg-white hover:bg-slate-100 text-[#f05a22] text-[11px] px-2.5 py-1 rounded-md font-bold transition-all shadow-xs active:scale-95"
                  >
                    <Search className="w-3 h-3 stroke-[2.5]" />
                    Cari berdasarkan NIPP
                  </button>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-white/20 text-white">
                    PENERIMA
                  </span>
                </div>
              </div>

              <div className="p-4 space-y-3.5 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700">Nama Lengkap Penerima *</label>
                    <span className="text-[10px] text-slate-400">Pilih dari NIPP atau ketik langsung</span>
                  </div>
                  <input
                    type="text"
                    value={penerima.nama}
                    onChange={(e) => setPenerima({ ...penerima, nama: e.target.value })}
                    placeholder=""
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-semibold focus:ring-1 focus:ring-[#f05a22] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">NIPP Penerima *</label>
                    <input
                      type="text"
                      list="penerima-nipp-suggestions"
                      value={penerima.nipp}
                      onChange={(e) => {
                        const val = e.target.value;
                        const found = allPegawai.find(
                          (p) => p.nipp && p.nipp.toLowerCase() === val.trim().toLowerCase()
                        );
                        if (found) {
                          setPenerima({
                            nama: found.nama,
                            nipp: found.nipp,
                            jabatan: found.jabatan,
                            tempat_kedudukan: found.tempat_kedudukan,
                            personal_area: found.personal_area || 'PA02',
                          });
                          if (found.id) setPenyerahUserId(Number(found.id));
                        } else {
                          setPenerima({ ...penerima, nipp: val });
                        }
                      }}
                      placeholder="Ketik NIPP (misal: P002)..."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono font-bold focus:ring-1 focus:ring-[#f05a22] focus:outline-none"
                    />
                    <datalist id="penerima-nipp-suggestions">
                      {allPegawai.map((p) => (
                        <option key={p.id || p.nipp} value={p.nipp}>
                          {p.nama} - {p.jabatan}
                        </option>
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Jabatan Penerima *</label>
                    <input
                      type="text"
                      value={penerima.jabatan}
                      onChange={(e) => setPenerima({ ...penerima, jabatan: e.target.value })}
                      placeholder="Staff"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-medium focus:ring-1 focus:ring-[#f05a22] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Tempat Kedudukan *</label>
                    <input
                      type="text"
                      value={penerima.tempat_kedudukan}
                      onChange={(e) => setPenerima({ ...penerima, tempat_kedudukan: e.target.value })}
                      placeholder="Yogyakarta"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-medium focus:ring-1 focus:ring-[#f05a22] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Personal Area *</label>
                    <input
                      type="text"
                      value={penerima.personal_area}
                      onChange={(e) => setPenerima({ ...penerima, personal_area: e.target.value })}
                      placeholder="PA02"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono font-semibold focus:ring-1 focus:ring-[#f05a22] focus:outline-none"
                    />
                  </div>
                </div>

                              </div>
            </div>

            {penyerahUserId ? (
              <div className="bg-emerald-50/80 border-t border-emerald-100 px-4 py-2.5 flex items-center justify-between text-[11px] text-emerald-800">
                <span className="font-medium flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                  Penerima Terhubung Otomatis: <strong>{penerima.nama || 'Pegawai'}</strong> (NIPP: {penerima.nipp})
                </span>
                <span className="font-semibold text-emerald-700 bg-white border border-emerald-200 px-2 py-0.5 rounded shadow-2xs font-mono text-[10px]">
                  User ID: #{penyerahUserId}
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* SECTION 3: DAFTAR BARANG YANG DISERAHKAN (items) */}
      <div className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-md bg-[#0a192f] text-white flex items-center justify-center text-xs font-bold shadow-xs">
              3
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Daftar Barang (items)
                </h2>
                <span className="text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-300 px-2 py-0.5 rounded-full">
                  {items.length} Item
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Nama barang, brand/series, no_inventaris, serial_number, dan keterangan kondisi fisik.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddManualAsset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Baris Barang
            </button>
            <button
              type="button"
              onClick={handleOpenSapModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0a192f] hover:bg-[#122b52] text-white text-xs font-semibold transition-colors shadow-xs"
            >
              <Database className="w-3.5 h-3.5 text-sky-400" />
              Pilih dari Inventaris SAP
            </button>
          </div>
        </div>

        {/* Table of Items */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-b border-slate-200">
                  <th className="py-3 px-4 w-12 text-center">NO</th>
                  <th className="py-3 px-4 min-w-[200px]">NAMA BARANG</th>
                  <th className="py-3 px-4 min-w-[180px]">BRAND / SERIES</th>
                  <th className="py-3 px-4 min-w-[150px]">NO. INVENTARIS</th>
                  <th className="py-3 px-4 min-w-[140px]">SERIAL NUMBER</th>
                  <th className="py-3 px-4 min-w-[200px]">KETERANGAN</th>
                  <th className="py-3 px-4 w-20 text-center">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => (
                  <tr key={item.id || idx} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 text-center font-bold text-slate-400">
                      {String(idx + 1).padStart(2, '0')}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0 text-blue-600">
                          <Laptop className="w-4 h-4" />
                        </div>
                        <div className="font-bold text-slate-900 leading-snug">
                          {item.nama_barang || 'Barang Baru'}
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-700">{item.brand_series || '-'}</div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center font-mono font-bold text-[11px] text-[#f05a22] bg-orange-50 border border-orange-200 px-2 py-0.5 rounded">
                        #{item.no_inventaris}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px] font-medium border border-slate-200">
                        {item.serial_number || '-'}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="text-slate-600 font-medium">
                        {item.keterangan || '-'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem({ ...item });
                            setIsEditModalOpen(true);
                          }}
                          title="Edit Rincian"
                          className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id)}
                          title="Hapus Baris"
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* SECTION 4: CATATAN TAMBAHAN (note) */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="flex items-center gap-2 mb-2">
          <span className="w-6 h-6 rounded-md bg-[#0a192f] text-white flex items-center justify-center text-xs font-bold shadow-xs">
            4
          </span>
          <h2 className="text-sm font-bold text-slate-900">Catatan Dokumen (`note`)</h2>
        </div>

        <div className="text-xs">
          <label className="font-semibold text-slate-700 block mb-1">
            Catatan Tambahan (Maksimal 1000 Karakter)
          </label>
          <input
            type="text"
            value={note}
            maxLength={1000}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Contoh: Mohon ditandatangani pihak penyerah"
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
          />
          <p className="text-[10px] text-slate-400 mt-1">
            Catatan pesan pengantar untuk pihak penandatangan kedua.
          </p>
        </div>
      </div>

      {/* FOOTER ACTIONS BAR */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Draft saved banner */}
        {draftSavedAt && (
          <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center gap-2 text-xs text-emerald-800 font-semibold animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Draf berhasil disimpan pada{' '}
              <strong>
                {draftSavedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </strong>
              . Anda dapat melanjutkan pengeditan.
            </span>
          </div>
        )}

        <div className="p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
            <Info className="w-4 h-4 text-blue-600" />
            <span>Status setelah tanda tangan pembuat: <strong className="text-blue-700 font-bold">in_review</strong> (menunggu tanda tangan pihak kedua).</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate(isEditMode ? `/bast-barang/${id}` : '/bast-barang')}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Batal
            </button>

            {/* ---- SAVE DRAFT BUTTON ---- */}
            <button
              type="button"
              disabled={isSavingDraft || isSubmitting || isLockedNonDraft}
              onClick={handleSaveDraft}
              className="px-4 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
            >
              {isSavingDraft ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : draftSavedAt ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {isSavingDraft
                ? 'Menyimpan Draf...'
                : draftSavedAt
                ? 'Draf Tersimpan'
                : isEditMode
                ? 'Simpan Draf'
                : 'Simpan sebagai Draf'}
            </button>

            <button
              type="button"
              onClick={handleOpenPreviewPdf}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0a192f] hover:bg-[#122b52] rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
            >
              <FileText className="w-3.5 h-3.5 text-sky-400" />
              Pratinjau PDF
            </button>

            <button
              type="button"
              disabled={isSubmitting || isSavingDraft || isLockedNonDraft}
              onClick={handleOpenSignatureModal}
              className="px-5 py-2 text-xs font-bold text-white bg-[#f05a22] hover:bg-[#d94e18] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-all flex items-center gap-1.5 shadow-sm active:scale-98"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <PenTool className="w-4 h-4 stroke-[2.5]" />
              )}
              Sahkan & Tanda Tangani Langsung
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* --- MODAL 1: TANDA TANGAN LANGSUNG PEMBUAT (SIGNATURE MODAL) --- */}
      {/* ========================================================================= */}
      {isSignatureModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
            <div className="bg-[#0a192f] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#f05a22] flex items-center justify-center text-white">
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
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Summary Pill */}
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

              {/* PIN Tanda Tangan Pembuat (signature_pin) */}
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-600" />
                  <label className="font-bold text-slate-800 block">
                    PIN Tanda Tangan Pembuat (`signature_pin`) *
                  </label>
                </div>
                <input
                  type="password"
                  value={signaturePin}
                  onChange={(e) => setSignaturePin(e.target.value)}
                  placeholder="Masukkan PIN tanda tangan (contoh: 123456)"
                  className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-slate-900 font-mono tracking-widest font-bold focus:ring-1 focus:ring-amber-500 focus:outline-none"
                />
                <p className="text-[10px] text-amber-800 leading-tight">
                  Wajib diisi saat <code>submit=true</code> untuk memvalidasi tanda tangan digital resmi pembuat BAST.
                </p>
              </div>

              {/* Opsi Metode Tanda Tangan */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 block">
                    Metode Tanda Tangan Digital Pembuat *
                  </label>
                  <div className="flex gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setSignatureMode('draw')}
                      className={`px-2 py-0.5 rounded-md transition-all ${
                        signatureMode === 'draw'
                          ? 'bg-white text-slate-900 shadow-2xs font-bold'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Goreskan Langsung
                    </button>
                    <button
                      type="button"
                      onClick={() => setSignatureMode('upload')}
                      className={`px-2 py-0.5 rounded-md transition-all ${
                        signatureMode === 'upload'
                          ? 'bg-white text-[#f05a22] shadow-2xs font-bold'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Unggah File PNG
                    </button>
                    {hasServerSignature && (
                      <button
                        type="button"
                        onClick={() => setSignatureMode('saved')}
                        className={`px-2 py-0.5 rounded-md transition-all ${
                          signatureMode === 'saved'
                            ? 'bg-white text-emerald-700 shadow-2xs font-bold'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        TTD Profil
                      </button>
                    )}
                  </div>
                </div>

                {signatureMode === 'draw' && (
                  <div>
                    <div className="relative border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 hover:bg-white transition-colors overflow-hidden group">
                      <canvas
                        ref={canvasRef}
                        width={520}
                        height={160}
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        onTouchStart={startDrawing}
                        onTouchMove={draw}
                        onTouchEnd={stopDrawing}
                        className="w-full h-40 cursor-crosshair touch-none"
                      />
                      {!hasDrawnSignature && (
                        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center text-slate-400 gap-1.5">
                          <PenTool className="w-5 h-5 text-slate-300 group-hover:scale-110 transition-transform" />
                          <span className="text-[11px] font-medium">
                            Goreskan tanda tangan digital di area ini menggunakan mouse atau layar sentuh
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
                        className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:text-rose-800 font-semibold py-0.5 px-2 rounded hover:bg-rose-50 transition-colors"
                      >
                        <Eraser className="w-3 h-3" />
                        Hapus / Ulangi
                      </button>
                    </div>
                  </div>
                )}

                {signatureMode === 'upload' && (
                  <div className="space-y-2">
                    <div className="relative border-2 border-dashed border-slate-300 hover:border-[#f05a22] rounded-xl bg-slate-50 hover:bg-white p-4 transition-colors flex flex-col items-center justify-center min-h-36 text-center">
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
                          <div>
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
                      💡 <strong>Tips:</strong> Disarankan menggunakan file <strong>.PNG transparan</strong> agar tanda tangan menyatu rapi dan resmi pada lembar berita acara BAST.
                    </p>
                  </div>
                )}

                {signatureMode === 'saved' && (
                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 flex flex-col items-center justify-center min-h-36">
                    {serverSignatureUrl ? (
                      <div className="text-center space-y-2">
                        <img
                          src={serverSignatureUrl}
                          alt="Tanda Tangan Tersimpan"
                          className="h-24 max-w-full object-contain mx-auto"
                        />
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

              {/* Agreement Checkbox */}
              <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAgreementChecked}
                  onChange={(e) => setIsAgreementChecked(e.target.checked)}
                  className="mt-0.5 rounded text-[#f05a22] focus:ring-0"
                />
                <span className="text-[11px] text-slate-600 leading-snug">
                  Saya menyatakan dengan sesungguhnya bahwa Berita Acara Serah Terima Barang ini telah dibuat dengan benar, dan saya menandatangani serta mengirimkan dokumen ini langsung ke pihak penandatangan kedua.
                </span>
              </label>

              {/* Error Message inside modal */}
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
                disabled={isSubmitting || (signatureMode === 'draw' && !hasDrawnSignature) || !signaturePin}
                onClick={() => handleSubmitDocument(true)}
                className="px-5 py-2 text-xs font-bold text-white bg-[#f05a22] hover:bg-[#d94e18] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-all flex items-center gap-2 shadow-sm"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Tanda Tangani & Kirim ke Pihak Kedua
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* --- MODAL 2: CARI BERDASARKAN NIPP (NIPP SELECTION MODAL) --- */}
      {/* ========================================================================= */}
      {isSearchNippModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="bg-[#0a192f] text-white p-4 flex items-center justify-between">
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
                placeholder="Ketik NIPP (contoh: P002) atau nama pegawai..."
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
                .map((p) => (
                  <div
                    key={p.nipp}
                    onClick={() => handleSelectPegawaiPenerima(p)}
                    className="p-3 rounded-lg border border-slate-200/80 hover:border-orange-300 hover:bg-orange-50/50 cursor-pointer flex items-center justify-between transition-colors group"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-[#f05a22]">
                        {p.nama}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                        NIPP: <span className="font-mono font-bold text-slate-700">{p.nipp}</span> • {p.jabatan}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {p.tempat_kedudukan} • User ID: #{p.id || 25}
                      </div>
                    </div>
                    <span className="text-[11px] bg-orange-100 group-hover:bg-[#f05a22] text-[#f05a22] group-hover:text-white font-bold px-2.5 py-1 rounded-md transition-colors shadow-2xs">
                      Pilih
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* --- MODAL 3: TAMBAH / EDIT BARIS BARANG MANUAL --- */}
      {/* ========================================================================= */}
      {isEditModalOpen && editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="bg-[#0a192f] text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">
                {items.some((i) => i.id === editingItem.id) ? 'Edit Rincian Barang' : 'Tambah Baris Barang'}
              </h3>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 text-xs max-h-[75vh] overflow-y-auto">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Nama Barang *</label>
                <input
                  type="text"
                  value={editingItem.nama_barang}
                  onChange={(e) => setEditingItem({ ...editingItem, nama_barang: e.target.value })}
                  placeholder="Contoh: Laptop Dell"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Brand / Series</label>
                <input
                  type="text"
                  value={editingItem.brand_series || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, brand_series: e.target.value })}
                  placeholder="Contoh: Latitude 5440"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Nomor Inventaris *</label>
                  <input
                    type="text"
                    value={editingItem.no_inventaris}
                    onChange={(e) => setEditingItem({ ...editingItem, no_inventaris: e.target.value })}
                    placeholder="Contoh: INV-001"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-bold text-[#f05a22]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Serial Number (SN)</label>
                  <input
                    type="text"
                    value={editingItem.serial_number || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, serial_number: e.target.value })}
                    placeholder="Contoh: SN-001"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Keterangan Barang</label>
                <input
                  type="text"
                  value={editingItem.keterangan || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, keterangan: e.target.value })}
                  placeholder="Contoh: Kondisi baik"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:text-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleSaveEditedItem(editingItem)}
                className="px-4 py-1.5 text-xs font-semibold bg-[#0a192f] hover:bg-[#122b52] text-white rounded-lg"
              >
                Simpan Barang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* --- MODAL 4: PILIH DARI MASTER INVENTARIS SAP --- */}
      {/* ========================================================================= */}
      {isSapModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[85vh]">
            <div className="bg-[#0a192f] text-white p-4 flex items-center justify-between">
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
              <MasterImportActions
                module="assets"
                label="Master Aset"
                compact
                onImported={() => handleOpenSapModal()}
              />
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
                              isChecked ? prev.filter((id) => id !== asset.id) : [...prev, asset.id]
                            );
                          }}
                          className={`p-3 rounded-lg border flex items-center justify-between transition-colors ${
                            isDestroyed
                              ? 'opacity-50 bg-rose-50/30 border-rose-200 cursor-not-allowed select-none'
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
                              onChange={() => {}}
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
                                    Manufacturer: <span className="font-semibold text-slate-700">{asset.manufacturer || '-'}</span> • SN: <span className="font-mono">{asset.serial_number || '-'}</span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 mt-0.5">
                                    {[asset.tier_1_display, asset.tier_2, asset.tier_3, asset.site].filter(Boolean).join(' • ')}
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold text-[#f05a22]">
                            {asset.ci_id}
                          </span>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                {selectedSapIds.length} item dipilih
              </span>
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
                  className="px-4 py-1.5 text-xs font-semibold bg-[#f05a22] hover:bg-[#d94e18] disabled:opacity-50 text-white rounded-lg shadow-xs"
                >
                  Tambahkan ke Formulir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* --- MODAL 5: PRATINJAU FORMAT CETAK BAST (PDF A4) --- */}
      {/* ========================================================================= */}
      {/* MODAL 5: Pratinjau Dokumen Backend DomPDF */}
      {/* ========================================================================= */}
      {isPreviewPdfModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl max-w-5xl w-full overflow-hidden border border-slate-200 flex flex-col h-[90vh]">
            <div className="bg-[#0a192f] text-white p-4 flex items-center justify-between">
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
                    className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1 shadow-xs transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh PDF
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleClosePreviewPdf}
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
