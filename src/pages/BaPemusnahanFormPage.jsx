import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  FileCheck2,
  Plus,
  Trash2,
  FileText,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Loader2,
  Building2,
  UserCheck,
  Calendar,
  Lock,
  ShieldCheck,
  Sparkles,
  Save,
  Check,
  Clock,
  Hammer,
  HardDrive,
  Flame,
  Scissors,
  Search,
  X,
  ExternalLink,
  Shield,
  Download,
  Eye,
  RotateCcw,
  Database,
  RefreshCw
} from 'lucide-react';
import { api } from '../services/api';
import KaiLogo from '../components/KaiLogo';
import Dsp01PullModal, {
  extractInventoryCode,
  pickNonEmptyItems,
  normalizeJenisAset,
  mapPulledItemToBaItem,
} from '../components/Dsp01PullModal';
import DocumentImportActions from '../components/DocumentImportActions';
import MasterAssetPickerModal from '../components/MasterAssetPickerModal';

// Preset metode pemusnahan KAI
const METODE_OPTIONS = [
  {
    id: 'Penghancuran fisik',
    label: 'Penghancuran Fisik & Shredder (Physical Shredding & Crushing)',
    desc: 'Penghancuran mekanis menggunakan shredder industri & mesin press hidrolik hingga komponen terfragmentasi total.'
  },
  {
    id: 'Degaussing magnetik',
    label: 'Degaussing Magnetik & Sanitasi Media Penyimpanan',
    desc: 'Demagnetisasi medan magnetik skala tinggi (minimal 10.000 Gauss) untuk memastikan data sensitif terhapus permanen.'
  },
  {
    id: 'Scrap dismantling',
    label: 'Scrap Dismantling & Pemotongan Logam (Cutting)',
    desc: 'Pembongkaran rangka rak, casing server, dan pemotongan sasis logam menjadi scrap besi afval.'
  },
  {
    id: 'Pembakaran terkendali',
    label: 'Pembakaran Terkendali (High-Temperature Incineration)',
    desc: 'Pemusnahan material non-logam tertentu melalui pembakar suhu tinggi sesuai regulasi lingkungan.'
  }
];

export default function BaPemusnahanFormPage({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isEditMode = Boolean(id);
  const isRevisiPath = location.pathname.endsWith('/revisi');

  const [isLoading, setIsLoading] = useState(isEditMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  // Parent DSP-01 & Multi-Permohonan Merging states
  const [parentId, setParentId] = useState(null);
  const [parentIds, setParentIds] = useState([]);
  const [parentDocInfo, setParentDocInfo] = useState(null);
  const [parentDocsList, setParentDocsList] = useState([]);
  const [docStatus, setDocStatus] = useState('draft');
  const [revisionData, setRevisionData] = useState(null);
  const [catatanRevisi, setCatatanRevisi] = useState('');

  // Approver / Users list from backend
  const [apiUsers, setApiUsers] = useState([]);
  const [isLoadingApprovers, setIsLoadingApprovers] = useState(false);

  // Modal Import dari DSP-01
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isMasterAssetModalOpen, setIsMasterAssetModalOpen] = useState(false);

  // Modal PDF Preview (like BAST module)
  const [isPreviewPdfModalOpen, setIsPreviewPdfModalOpen] = useState(false);
  const [previewPdfBlobUrl, setPreviewPdfBlobUrl] = useState(null);
  const [isLoadingPreviewPdf, setIsLoadingPreviewPdf] = useState(false);
  const [previewPdfError, setPreviewPdfError] = useState(null);
  const [isFetchingNumber, setIsFetchingNumber] = useState(false);

  // --- Form State ---
  // 1. Informasi Berita Acara & Header (sesuai backend DocumentSchema dsp02)
  const [formData, setFormData] = useState({
    number: '',
    business_area: 'B060',
    tanggal_pelaksanaan: new Date().toISOString().split('T')[0],
    waktu_pelaksanaan: '10:00',
    lokasi: 'Workshop TI Balai Yasa Manggarai',
    konfirmasi_backup: true,
  });

  // Ambil Nomor Referensi / Berita Acara Otomatis dari Backend
  const fetchAutoDocumentNumber = async (targetDate = formData.tanggal_pelaksanaan) => {
    try {
      setIsFetchingNumber(true);
      const res = await api.getReferenceNumber('dsp02', targetDate);
      const generated = res?.nomor_referensi || res?.reference_number || res?.number;
      if (generated) {
        setFormData((prev) => ({ ...prev, number: generated }));
      }
    } catch (err) {
      console.warn('Gagal mengambil nomor BA otomatis dari backend:', err);
    } finally {
      setIsFetchingNumber(false);
    }
  };

  useEffect(() => {
    if (!isEditMode) {
      fetchAutoDocumentNumber();
    }
  }, [isEditMode]);

  // 2. 4 Verifikator (sesuai backend DocumentSchema & dsp02.blade.php)
  const [verifikator1, setVerifikator1] = useState(''); // Tim Pemusnahan / Administrator
  const [verifikator2, setVerifikator2] = useState(''); // Pengelola Aset
  const [verifikator3, setVerifikator3] = useState(''); // Atasan Pengguna Aset
  const [verifikator4, setVerifikator4] = useState(''); // VP IT Operation / Pimpinan Unit SI

  const JENIS_ASET_OPTIONS = [
    { value: 'Fisik', label: 'Fisik (Server, Hardware, Komputer, Media)' },
    { value: 'Jaringan', label: 'Jaringan (Switch, Router, AP, Firewall)' },
    { value: 'Informasi', label: 'Informasi (Data Digital & Dokumen)' },
    { value: 'Informasi HC', label: 'Informasi HC (Hardcopy / Cetak Fisik)' },
    { value: 'Informasi SC', label: 'Informasi SC (Softcopy / Media Elektronik)' },
  ];

  // 3. Rincian Aset yang Dimusnahkan (items) - mulai dengan 1 baris kosong (tanpa dummy)
  const [items, setItems] = useState([
    {
      id: 1,
      nama_aset: '',
      jenis_aset: 'Fisik',
      id_aset: '',
      jumlah: 1,
      satuan: 'Unit',
      metode_pemusnahan: 'Penghancuran fisik',
      keterangan: '',
    },
  ]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Load registered approvers from backend
  useEffect(() => {
    async function loadApprovers() {
      setIsLoadingApprovers(true);
      try {
        const res = await api.getApprovers('all=1').catch(() => null);
        const list = Array.isArray(res) ? res : (res?.data || []);
        setApiUsers(list);

        if (list.length > 0) {
          // Smart default assignment based on roles / positions
          const v1User = list.find(u => {
            const role = (u.role || '').toLowerCase();
            const jab = (typeof u.jabatan === 'object' ? u.jabatan?.nama : u.jabatan || '').toLowerCase();
            return role === 'admin' || jab.includes('admin') || jab.includes('pelaksana') || jab.includes('spv');
          }) || list[0];

          const v2User = list.find(u => {
            const jab = (typeof u.jabatan === 'object' ? u.jabatan?.nama : u.jabatan || '').toLowerCase();
            return (jab.includes('pengelola') || jab.includes('aset') || jab.includes('fasilitas')) && u.id !== v1User?.id;
          }) || list.find(u => u.id !== v1User?.id) || list[1] || list[0];

          const v3User = list.find(u => {
            const jab = (typeof u.jabatan === 'object' ? u.jabatan?.nama : u.jabatan || '').toLowerCase();
            return (jab.includes('manager') || jab.includes('atasan') || jab.includes('asmen')) &&
              u.id !== v1User?.id && u.id !== v2User?.id;
          }) || list.find(u => u.id !== v1User?.id && u.id !== v2User?.id) || list[2] || list[0];

          const v4User = list.find(u => {
            const jab = (typeof u.jabatan === 'object' ? u.jabatan?.nama : u.jabatan || '').toLowerCase();
            return (jab.includes('vp') || jab.includes('vice') || jab.includes('pimpinan') || jab.includes('kdaop')) &&
              u.id !== v1User?.id && u.id !== v2User?.id && u.id !== v3User?.id;
          }) || list.find(u => u.id !== v1User?.id && u.id !== v2User?.id && u.id !== v3User?.id) || list[3] || list[0];

          if (v1User && !verifikator1) setVerifikator1(String(v1User.id));
          if (v2User && !verifikator2) setVerifikator2(String(v2User.id));
          if (v3User && !verifikator3) setVerifikator3(String(v3User.id));
          if (v4User && !verifikator4) setVerifikator4(String(v4User.id));
        }
      } catch (err) {
        console.error('Failed to load approvers:', err);
      } finally {
        setIsLoadingApprovers(false);
      }
    }
    loadApprovers();
  }, [user]);

  // Load existing document if edit mode
  useEffect(() => {
    if (!isEditMode) return;

    const loadDoc = async () => {
      setIsLoading(true);
      try {
        const res = await api.getDocument(id).catch(() => null);
        const docData = res?.document || res;
        if (docData) {
          const d = docData.data || {};
          setDocStatus(String(docData.status || 'draft').toLowerCase());
          if (docData.parent_id || docData.dsp01_id || d.parent_id || d.dsp01_id) {
            setParentId(docData.parent_id || docData.dsp01_id || d.parent_id || d.dsp01_id);
          }
          if (docData.parent_document) {
            setParentDocInfo(docData.parent_document);
          }

          if (String(docData.status || '').toLowerCase() === 'rejected' || isRevisiPath) {
            api.getDocumentRevision(id)
              .then((revRes) => setRevisionData(revRes?.data || revRes))
              .catch(() => null);
          }

          setFormData({
            number: docData.number || docData.nomor,
            nomor_referensi: d.nomor_referensi || d.nomor_dsp01 || docData.parent_document?.number || docData.ref_number || '0001/01/2026',
            nomor_referensi: d.nomor_referensi || d.nomor_dsp01 || docData.parent_document?.number || docData.ref_number || '0001/01/2026',
            business_area: d.business_area || 'B060',
            tanggal_pelaksanaan: d.tanggal_pelaksanaan || docData.created_at?.split('T')[0] || '',
            waktu_pelaksanaan: d.waktu_pelaksanaan || '10:00',
            lokasi: d.lokasi || 'Workshop Balai Yasa Manggarai',
            konfirmasi_backup: d.konfirmasi_backup ?? true,
          });

          if (d.verifikator_1_id) setVerifikator1(String(d.verifikator_1_id));
          if (d.verifikator_2_id) setVerifikator2(String(d.verifikator_2_id));
          if (d.verifikator_3_id) setVerifikator3(String(d.verifikator_3_id));
          if (d.verifikator_4_id) setVerifikator4(String(d.verifikator_4_id));

          const rawItems = docData.items || d.items;
          if (Array.isArray(rawItems) && rawItems.length > 0) {
            setItems(rawItems.map((it, idx) => ({
              id: it.id || idx + 1,
              nama_aset: it.nama_aset || it.nama || '',
              jenis_aset: normalizeJenisAset(it.jenis_aset || it.kategori),
              id_aset: it.id_aset || it.no_inventaris || '',
              jumlah: it.jumlah || 1,
              satuan: it.satuan || 'Unit',
              metode_pemusnahan: it.metode_pemusnahan || 'Penghancuran fisik',
              keterangan: it.keterangan || it.hasil_pemusnahan || '',
            })));
          }
        }
      } catch (err) {
        setErrorMessage('Gagal memuat dokumen berita acara.');
      } finally {
        setIsLoading(false);
      }
    };

    loadDoc();
  }, [id, isEditMode, isRevisiPath]);

  // Auto-load preselected approved permohonan (from Dsp01PullModal, Tab 1 checkboxes, or URL query ?merge_ids=1,2)
  useEffect(() => {
    if (isEditMode) return;
    const statePrefillResult = location.state?.prefillResult;
    if (statePrefillResult) {
      handleSelectDsp01Prefill(statePrefillResult);
      return;
    }

    const stateMergeDocs = location.state?.mergedDocs;
    const searchParams = new URLSearchParams(location.search);
    const mergeIdsParam = searchParams.get('merge_ids');

    const hasStateDocs = Array.isArray(stateMergeDocs) && stateMergeDocs.length > 0;
    const ids = hasStateDocs
      ? stateMergeDocs.map((d) => d.id).filter(Boolean)
      : (mergeIdsParam
        ? mergeIdsParam.split(',').map((s) => s.trim()).filter(Boolean)
        : []);

    if (ids.length === 0) return;

    let cancelled = false;

    const resolveFromDsp01 = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const resolvedList = await Promise.all(
          ids.map(async (docId, index) => {
            const fallbackDoc = hasStateDocs
              ? stateMergeDocs[index] || stateMergeDocs.find((d) => String(d.id) === String(docId))
              : null;
            let prefill = fallbackDoc?.dsp02_prefill || null;
            let pulledDoc = fallbackDoc || { id: docId };
            let pullRes = null;

            if (!prefill) {
              try {
                pullRes = await api.pullDocumentFromDsp01(docId, 'dsp02');
                prefill = pullRes?.dsp02_prefill || pullRes?.prefill || pullRes?.data || pullRes;
                pulledDoc = pullRes?.parent_document || pullRes?.document || pulledDoc;
              } catch {
                try {
                  const fullRes = await api.getDocument(docId);
                  pulledDoc = fullRes?.document || fullRes?.data || fullRes || pulledDoc;
                } catch {
                  // Keep fallbackDoc from location.state if offline/failed
                }
                prefill = pulledDoc?.dsp02_prefill || {
                  parent_id: pulledDoc?.id || docId,
                  data: pulledDoc?.data || {},
                  items: pulledDoc?.items || pulledDoc?.data?.items || [],
                };
              }
            }

            const headerData = prefill?.data || prefill?.header || pulledDoc?.data || {};
            const rawItems = pickNonEmptyItems(
              prefill?.items,
              prefill?.data?.items,
              pullRes?.items,
              pullRes?.data?.items,
              headerData?.items,
              pulledDoc?.items,
              pulledDoc?.data?.items,
              fallbackDoc?.items,
              fallbackDoc?.data?.items
            );

            const itemsWithFallback =
              rawItems.length > 0
                ? rawItems
                : fallbackDoc
                  ? [
                    {
                      nama_aset: fallbackDoc.category_label || fallbackDoc.nama_aset || 'Aset TI Terkait',
                      jenis_aset: fallbackDoc.jenis_aset || 'Fisik',
                      id_aset: extractInventoryCode(fallbackDoc, ''),
                      jumlah: 1,
                      satuan: 'Unit',
                      keterangan: `Dimusnahkan sesuai Permohonan ${fallbackDoc.number || fallbackDoc.id}`,
                    },
                  ]
                  : [];

            const docNumber =
              pulledDoc?.number ||
              pulledDoc?.no_dokumen ||
              fallbackDoc?.number ||
              headerData?.nomor_referensi ||
              `PMH-${docId}`;

            const taggedItems = itemsWithFallback.map((it) => ({
              ...it,
              source_doc_id: docId,
              source_doc_number: docNumber,
            }));

            return {
              parentId: docId,
              parentDoc: {
                id: docId,
                number: docNumber,
                nama_pemohon:
                  pulledDoc?.nama_pemohon ||
                  pulledDoc?.requester_name ||
                  pulledDoc?.requester?.name ||
                  fallbackDoc?.requester_name ||
                  headerData?.nama_pemohon ||
                  '-',
                unit_kerja:
                  pulledDoc?.unit_kerja ||
                  pulledDoc?.requester_unit ||
                  pulledDoc?.requester?.unit_kerja ||
                  fallbackDoc?.requester_unit ||
                  headerData?.unit_kerja ||
                  headerData?.business_area ||
                  '-',
              },
              headerData,
              items: taggedItems,
            };
          })
        );

        if (cancelled) return;

        const validResolved = resolvedList.filter((r) => r && r.parentId);
        if (validResolved.length === 0) {
          setErrorMessage('Data dokumen sumber DSP-01 tidak ditemukan atau gagal dimuat.');
          return;
        }

        const first = validResolved[0];
        const allParentIds = validResolved.map((r) => r.parentId);
        const allParentDocs = validResolved.map((r) => r.parentDoc);
        const refNums = allParentDocs.map((p) => p.number).filter(Boolean).join(', ');
        const combinedPemohon = Array.from(
          new Set(allParentDocs.map((p) => p.nama_pemohon).filter((n) => n && n !== '-'))
        ).join(', ');
        const combinedUnits = Array.from(
          new Set(allParentDocs.map((p) => p.unit_kerja).filter((u) => u && u !== '-'))
        ).join(', ');

        handleSelectDsp01Prefill({
          parentId: first.parentId,
          parentIds: allParentIds,
          parentDoc: {
            ...first.parentDoc,
            number: refNums,
            nama_pemohon: combinedPemohon || first.parentDoc.nama_pemohon,
            unit_kerja: combinedUnits || first.parentDoc.unit_kerja,
          },
          parentDocs: allParentDocs,
          headerData: {
            ...(first.headerData || {}),
            nomor_referensi: refNums,
            business_area:
              first.headerData?.business_area ||
              first.parentDoc?.unit_kerja ||
              'B060',
            lokasi:
              first.headerData?.lokasi ||
              'Workshop TI Balai Yasa Manggarai',
          },
          items: validResolved.flatMap((r) => r.items),
        });
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(err?.message || 'Gagal menarik data permohonan DSP-01 dari backend.');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    resolveFromDsp01();

    return () => {
      cancelled = true;
    };
  }, [isEditMode, location.state, location.search]);

  // Open DSP-01 Pull Modal
  const handleOpenImportModal = () => {
    setIsImportModalOpen(true);
  };

  const handleSelectDsp01Prefill = ({
    parentId: pId,
    parentIds: pIds,
    parentDoc,
    parentDocs,
    headerData,
    items: pulledItems,
  }) => {
    setParentId(pId);
    setParentIds(Array.isArray(pIds) && pIds.length > 0 ? pIds : pId ? [pId] : []);
    setParentDocInfo(parentDoc);
    setParentDocsList(Array.isArray(parentDocs) && parentDocs.length > 0 ? parentDocs : parentDoc ? [parentDoc] : []);

    setFormData(prev => ({
      ...prev,
      business_area:
        headerData?.business_area ||
        prev.business_area ||
        'B060',
      lokasi:
        headerData?.lokasi ||
        headerData?.business_area ||
        prev.lokasi,
    }));

    if (Array.isArray(pulledItems) && pulledItems.length > 0) {
      const mappedItems = pulledItems.map((it, idx) =>
        mapPulledItemToBaItem(it, idx)
      );
      setItems(mappedItems);
    }

    const countMerged = Array.isArray(pIds) ? pIds.length : 1;
    showToast(
      countMerged > 1
        ? `Berhasil menggabungkan ${countMerged} permohonan disetujui (${parentDoc?.number}) ke dalam 1 Berita Acara!`
        : `Data aset & referensi berhasil ditarik dari DSP-01 (${parentDoc?.number || pId})`
    );
  };

  const handleImportPreviewData = (importedData, importedItems) => {
    if (importedData && typeof importedData === 'object') {
      setFormData(prev => ({
        ...prev,
        nomor_referensi: importedData.nomor_referensi || prev.nomor_referensi,
        business_area: importedData.business_area || prev.business_area || 'B060',
        tanggal_pelaksanaan: importedData.tanggal_pelaksanaan || prev.tanggal_pelaksanaan,
        waktu_pelaksanaan: importedData.waktu_pelaksanaan || prev.waktu_pelaksanaan,
        lokasi: importedData.lokasi || prev.lokasi,
      }));
    }
    if (Array.isArray(importedItems) && importedItems.length > 0) {
      setItems(
        importedItems.map((it, idx) => ({
          id: Date.now() + idx,
          nama_aset: it.nama_aset || it.nama_barang || it.nama || '',
          jenis_aset: normalizeJenisAset(it.jenis_aset || it.kategori),
          id_aset: it.id_aset || it.no_inventaris || '',
          jumlah: Number(it.jumlah) || 1,
          satuan: it.satuan || 'Unit',
          metode_pemusnahan: it.metode_pemusnahan || 'Penghancuran fisik',
          keterangan: it.keterangan || 'Dimusnahkan',
        }))
      );
    }
    showToast('Data hasil import berhasil dimuat ke dalam form DSP-02.');
  };

  // Build Payload according to Backend Schema
  const buildPayload = (submitNow = true) => {
    const primaryApproverId = verifikator1
      ? Number(verifikator1)
      : (verifikator2 ? Number(verifikator2) : (verifikator3 ? Number(verifikator3) : (verifikator4 ? Number(verifikator4) : null)));

    return {
      type: 'dsp02',
      submit: submitNow,
      ...(parentId ? { parent_id: Number(parentId), dsp01_id: Number(parentId) } : {}),
      ...(parentIds.length > 0 ? { parent_ids: parentIds.map(Number) } : {}),
      approver_id: submitNow ? primaryApproverId : undefined,
      status: submitNow ? 'pending' : 'draft',
      number: formData.number,
      data: {
        ...(parentId ? { parent_id: Number(parentId), dsp01_id: Number(parentId) } : {}),
        ...(parentIds.length > 0 ? { merged_parent_ids: parentIds.map(Number) } : {}),
        ...(parentDocsList.length > 0 ? { merged_references: parentDocsList.map(d => d.number) } : {}),
        nomor_referensi: formData.number,
        business_area: formData.business_area,
        tanggal_pelaksanaan: formData.tanggal_pelaksanaan,
        waktu_pelaksanaan: formData.waktu_pelaksanaan,
        lokasi: formData.lokasi,
        konfirmasi_backup: Boolean(formData.konfirmasi_backup),
        verifikator_1_id: verifikator1 ? Number(verifikator1) : null,
        verifikator_2_id: verifikator2 ? Number(verifikator2) : null,
        verifikator_3_id: verifikator3 ? Number(verifikator3) : null,
        verifikator_4_id: verifikator4 ? Number(verifikator4) : null,
        approval_chain: [
          verifikator1 ? Number(verifikator1) : null,
          verifikator2 ? Number(verifikator2) : null,
          verifikator3 ? Number(verifikator3) : null,
          verifikator4 ? Number(verifikator4) : null,
        ].filter(Boolean),
      },
      items: items.map(it => ({
        nama_aset: it.nama_aset,
        jenis_aset: normalizeJenisAset(it.jenis_aset),
        id_aset: it.id_aset || '-',
        jumlah: Number(it.jumlah) || 1,
        satuan: it.satuan || 'Unit',
        metode_pemusnahan: it.metode_pemusnahan || 'Penghancuran fisik',
        keterangan: it.keterangan || 'Dimusnahkan',
      }))
    };
  };

  // Preview PDF Modal Handler (similar to BAST module)
  const handleOpenPreviewPdf = async () => {
    if (items.some(it => !it.nama_aset.trim())) {
      setErrorMessage('Mohon lengkapi nama semua aset yang dimusnahkan sebelum melakukan pratinjau.');
      return;
    }

    setIsPreviewPdfModalOpen(true);
    setIsLoadingPreviewPdf(true);
    setPreviewPdfError(null);

    if (previewPdfBlobUrl) {
      URL.revokeObjectURL(previewPdfBlobUrl);
      setPreviewPdfBlobUrl(null);
    }

    try {
      const payload = buildPayload(false);
      const blob = await api.previewPdf(payload);
      const url = URL.createObjectURL(blob);
      setPreviewPdfBlobUrl(url);
    } catch (err) {
      console.error('Gagal memuat pratinjau PDF:', err);
      setPreviewPdfError(err.message || 'Gagal menghasilkan pratinjau PDF dari server SIPAKAI.');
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

  // Handle Item Changes
  const handleAddItem = () => {
    setItems(prev => [
      ...prev,
      {
        id: Date.now(),
        nama_aset: '',
        jenis_aset: 'Fisik',
        id_aset: '',
        jumlah: 1,
        satuan: 'Unit',
        metode_pemusnahan: 'Penghancuran fisik',
        keterangan: 'Pemusnahan fisik & sanitasi data',
      }
    ]);
  };

  const handleItemChange = (idx, field, val) => {
    setItems(prev => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: val };
      return copy;
    });
  };

  const handleRemoveItem = (idx) => {
    if (items.length <= 1) {
      alert('Minimal wajib ada 1 item aset yang dimusnahkan.');
      return;
    }
    setItems(prev => prev.filter((_, i) => i !== idx));
  };

  // Handle Submission
  const handleSubmit = async (submitNow = true) => {
    if (!formData.number || !formData.number.trim()) {
      setErrorMessage('No. Referensi / Nomor Berita Acara wajib diisi atau digenerate dari backend.');
      window.scrollTo({ top: 100, behavior: 'smooth' });
      return;
    }

    if (items.some(it => !it.nama_aset.trim())) {
      setErrorMessage('Mohon lengkapi nama semua aset yang dimusnahkan.');
      window.scrollTo({ top: 300, behavior: 'smooth' });
      return;
    }

    if (!formData.tanggal_pelaksanaan) {
      setErrorMessage('Hari & Tanggal pelaksanaan wajib diisi.');
      return;
    }

    if (!formData.lokasi.trim()) {
      setErrorMessage('Lokasi / Unit Kerja pelaksanaan wajib diisi.');
      return;
    }

    if (submitNow && !verifikator1) {
      setErrorMessage('Pilih minimal Pejabat Verifikator Tahap 1 (Saksi Tim) sebelum mengajukan Berita Acara.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const payload = buildPayload(submitNow);

    try {
      let resDoc = null;
      const isRevisingRejected = isEditMode && (docStatus === 'rejected' || isRevisiPath);

      if (isRevisingRejected && submitNow) {
        resDoc = await api.reviseDocument(id, {
          data: payload.data,
          items: payload.items,
          catatan_revisi: catatanRevisi.trim() || 'Telah diperbaiki sesuai catatan verifikator.',
          ...(parentId ? { parent_id: Number(parentId), dsp01_id: Number(parentId) } : {}),
        });
      } else if (isEditMode) {
        resDoc = await api.updateDocument(id, payload);
      } else {
        resDoc = await api.createDocument(payload);
      }

      const createdDocId = resDoc?.document?.id || resDoc?.data?.id || resDoc?.id || id;

      showToast(
        isRevisingRejected && submitNow
          ? 'Revisi Berita Acara Pemusnahan berhasil diajukan kembali ke Verifikator 1!'
          : submitNow
            ? 'Berita Acara Pemusnahan berhasil diterbitkan dan diajukan ke sistem!'
            : 'Draf Berita Acara berhasil disimpan di sistem.'
      );

      setTimeout(() => {
        navigate(createdDocId ? `/berita-acara-pemusnahan/${createdDocId}` : '/berita-acara-pemusnahan');
      }, 1000);

    } catch (err) {
      console.error('Gagal memproses Berita Acara:', err);
      let errMsg = err.message || 'Terjadi kesalahan saat memproses Berita Acara ke server SIPAKAI.';
      if (err.errors && typeof err.errors === 'object') {
        const detail = Object.values(err.errors).flat().join(', ');
        if (detail) errMsg += `: ${detail}`;
      }
      setErrorMessage(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getApproverDetail = (userId) => {
    if (!userId) return null;
    return apiUsers.find(u => String(u.id) === String(userId));
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-[#003580] mb-2" />
        <p className="text-xs font-semibold">Memuat data Berita Acara Pemusnahan...</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-28 select-none">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 p-4 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl shadow-lg flex items-center gap-3 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate('/berita-acara-pemusnahan')}
            className="p-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl transition-colors shadow-2xs"
            title="Kembali ke Daftar"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-[#003580]/10 text-[#003580] text-xs font-bold border border-[#003580]/20 font-mono">
                DSP-02
              </span>
              <span className="text-xs text-slate-400 font-medium font-mono">
                FR.SM/TI/011.006/10-2020
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight mt-1">
              {isEditMode ? 'Edit Berita Acara Pemusnahan Aset' : 'Buat Berita Acara Pemusnahan Aset TI'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <DocumentImportActions
            type="dsp02"
            mode="form"
            parentId={parentId}
            onPreviewData={handleImportPreviewData}
            onDraftCreated={(doc) => {
              const newId = doc?.id || doc?.document?.id;
              navigate(newId ? `/berita-acara-pemusnahan/${newId}` : '/berita-acara-pemusnahan');
            }}
          />
          <button
            type="button"
            onClick={handleOpenImportModal}
            className="px-4 py-2 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-2xs cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-sky-600" />
            <span>Gabungkan Permohonan DSP-01 (Multi-Select)</span>
          </button>
        </div>
      </div>

      {/* Parent DSP-01 / Multi-Permohonan Merged Badge */}
      {(parentId || parentDocInfo || parentDocsList.length > 0) && (
        <div className="p-3.5 bg-blue-50/80 border border-blue-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#003580] text-white text-[10px] font-bold uppercase">
              {parentDocsList.length > 1
                ? `Gabungan ${parentDocsList.length} Permohonan DSP-01`
                : 'Terhubung ke Permohonan DSP-01'}
            </span>
            {parentDocsList.length > 1 ? (
              parentDocsList.map((pDoc, i) => (
                <span
                  key={pDoc.id || i}
                  className="px-2 py-0.5 bg-white border border-blue-200 rounded font-mono font-bold text-[#003580] text-[11px]"
                >
                  {pDoc.number}
                </span>
              ))
            ) : (
              <span className="font-mono font-bold text-[#003580]">
                {parentDocInfo?.number || formData.nomor_referensi}
              </span>
            )}
            {parentDocInfo?.nama_pemohon && (
              <span className="text-slate-600">
                • Pemohon: <strong>{parentDocInfo.nama_pemohon}</strong>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleOpenImportModal}
            className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
          >
            + Tambah / Ganti Permohonan DSP-01
          </button>
        </div>
      )}

      {/* Revision Banner when editing a rejected document */}
      {(docStatus === 'rejected' || isRevisiPath) && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl space-y-3">
          <div className="flex items-start gap-3">
            <RotateCcw className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-red-900">
                Mode Revisi Dokumen (DSP-02 Ditolak)
              </h3>
              {revisionData?.rejection && (
                <p className="text-xs text-red-800 mt-1">
                  <strong>Alasan Penolakan ({revisionData.rejection.approver_name || 'Verifikator'} - Tahap {revisionData.rejection.step || 1}):</strong>{' '}
                  {revisionData.rejection.note}
                </p>
              )}
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-red-900 mb-1">
              Catatan Perbaikan Revisi <span className="text-red-600">*</span>
            </label>
            <textarea
              rows={2}
              value={catatanRevisi}
              onChange={(e) => setCatatanRevisi(e.target.value)}
              placeholder="Jelaskan perbaikan yang dilakukan pada Berita Acara Pemusnahan ini..."
              className="w-full px-3 py-2 bg-white border border-red-300 rounded-xl text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-red-400"
            />
          </div>
        </div>
      )}

      {/* Error Alert */}
      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-medium flex items-center gap-3 animate-in fade-in">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <div className="flex-1">{errorMessage}</div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-500 hover:text-rose-800 font-bold ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* SECTION 1: Informasi Dokumen & Pelaksanaan */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-[#003580]/10 text-[#003580] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">1. Informasi Referensi &amp; Pelaksanaan Eksekusi</h2>
            <p className="text-xs text-slate-500">Nomor rujukan disposisi permohonan pemusnahan dan data lokasi fisik.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* No. Referensi / Berita Acara */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700">
                No. Referensi / Berita Acara <span className="text-rose-500">*</span>
              </label>
              <button
                type="button"
                onClick={() => fetchAutoDocumentNumber(formData.tanggal_pelaksanaan)}
                disabled={isFetchingNumber}
                className="inline-flex items-center gap-1 text-[11px] text-[#003580] font-bold hover:underline disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${isFetchingNumber ? 'animate-spin' : ''}`} />
                <span>{isFetchingNumber ? 'Mengambil...' : 'Generate Baru'}</span>
              </button>
            </div>
            <input
              type="text"
              placeholder={isFetchingNumber ? 'Mengambil nomor dari backend...' : 'Otomatis dari backend'}
              value={formData.number}
              onChange={(e) => setFormData(prev => ({ ...prev, number: e.target.value }))}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#003580]"
            />
          </div>

          {/* Business Area */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Business Area / Unit Kerja <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Contoh: B060 (Daop 6 Yogyakarta)"
              value={formData.business_area}
              onChange={(e) => setFormData(prev => ({ ...prev, business_area: e.target.value }))}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#003580]"
            />
          </div>

          {/* Tanggal Pelaksanaan */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Hari &amp; Tanggal Pelaksanaan <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="date"
                value={formData.tanggal_pelaksanaan}
                onChange={(e) => setFormData(prev => ({ ...prev, tanggal_pelaksanaan: e.target.value }))}
                className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#003580]"
              />
            </div>
          </div>

          {/* Waktu Pelaksanaan */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Waktu / Jam Pelaksanaan <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="10:00"
                value={formData.waktu_pelaksanaan}
                onChange={(e) => setFormData(prev => ({ ...prev, waktu_pelaksanaan: e.target.value }))}
                className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#003580]"
              />
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block">Format jam 24 jam (JJ:MM)</span>
          </div>

          {/* Lokasi Fisik */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Lokasi / Workshop Pemusnahan <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Contoh: Workshop TI Balai Yasa Manggarai"
              value={formData.lokasi}
              onChange={(e) => setFormData(prev => ({ ...prev, lokasi: e.target.value }))}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#003580]"
            />
          </div>
        </div>
      </div>

      {/* SECTION 2: Klausul Wajib Konfirmasi Backup Data */}
      <div className="bg-amber-50/70 border border-amber-200/90 rounded-2xl p-5 shadow-2xs">
        <label className="flex items-start gap-3.5 cursor-pointer">
          <input
            type="checkbox"
            checked={formData.konfirmasi_backup}
            onChange={(e) => setFormData(prev => ({ ...prev, konfirmasi_backup: e.target.checked }))}
            className="mt-1 w-4 h-4 text-[#f05a22] border-amber-300 rounded focus:ring-[#f05a22]"
          />
          <div className="space-y-1">
            <span className="text-xs font-bold text-amber-950 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-700" />
              Klausul Sanitasi &amp; Konfirmasi Backup Data (SOP Resmi KAI)
            </span>
            <p className="text-xs text-amber-900/80 leading-relaxed">
              "Sebelumnya, telah dilakukan backup terhadap Informasi yang termuat pada aset dan lisensi yang terkait telah dipindahkan / dihapuskan."
            </p>
          </div>
        </label>
      </div>

      {/* SECTION 3: Rincian Aset yang Dimusnahkan */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#f05a22] flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">2. Rincian Objek &amp; Perangkat TI yang Dimusnahkan</h2>
              <p className="text-xs text-slate-500">Daftar item perangkat keras atau media penyimpanan data yang dieksekusi.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setIsMasterAssetModalOpen(true)}
              className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-[#003580] border border-blue-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs"
            >
              <Database className="w-3.5 h-3.5 text-[#f05a22]" />
              <span>Pilih dari Master Aset</span>
            </button>
            <button
              type="button"
              onClick={handleAddItem}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Aset</span>
            </button>
          </div>
        </div>

        {/* Table of Items */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap min-w-[850px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500 font-bold">
              <tr>
                <th className="px-3.5 py-3 w-10 text-center">No</th>
                <th className="px-3.5 py-3 min-w-[200px]">Nama Aset</th>
                <th className="px-3.5 py-3 min-w-[150px]">Jenis Aset</th>
                <th className="px-3.5 py-3 min-w-[130px]">ID / No. Inventaris</th>
                <th className="px-3.5 py-3 w-24">Jumlah</th>
                <th className="px-3.5 py-3 w-24">Satuan</th>
                <th className="px-3.5 py-3 min-w-[180px]">Metode Pemusnahan</th>
                <th className="px-3.5 py-3 min-w-[180px]">Keterangan Hasil</th>
                <th className="px-3.5 py-3 w-12 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it, idx) => (
                <tr key={it.id || idx} className="hover:bg-slate-50/50">
                  <td className="px-3.5 py-2.5 text-center text-slate-400 font-bold">
                    {idx + 1}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <input
                      type="text"
                      placeholder="Nama & tipe aset..."
                      value={it.nama_aset}
                      onChange={(e) => handleItemChange(idx, 'nama_aset', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-[#003580]"
                    />
                  </td>
                  <td className="px-3.5 py-2.5">
                    <select
                      value={normalizeJenisAset(it.jenis_aset)}
                      onChange={(e) => handleItemChange(idx, 'jenis_aset', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-[#003580]"
                    >
                      {JENIS_ASET_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <input
                      type="text"
                      placeholder="Contoh: IT-XXXX"
                      value={it.id_aset}
                      onChange={(e) => handleItemChange(idx, 'id_aset', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-[#003580]"
                    />
                  </td>
                  <td className="px-3.5 py-2.5">
                    <input
                      type="number"
                      min="1"
                      value={it.jumlah}
                      onChange={(e) => handleItemChange(idx, 'jumlah', Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-[#003580]"
                    />
                  </td>
                  <td className="px-3.5 py-2.5">
                    <input
                      type="text"
                      value={it.satuan}
                      onChange={(e) => handleItemChange(idx, 'satuan', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-[#003580]"
                    />
                  </td>
                  <td className="px-3.5 py-2.5">
                    <select
                      value={it.metode_pemusnahan}
                      onChange={(e) => handleItemChange(idx, 'metode_pemusnahan', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-[#003580]"
                    >
                      <option value="Penghancuran fisik">Penghancuran Fisik & Shredder</option>
                      <option value="Degaussing magnetik">Degaussing Magnetik</option>
                      <option value="Scrap dismantling">Scrap Dismantling & Cutting</option>
                      <option value="Pembakaran terkendali">Pembakaran Terkendali</option>
                    </select>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <input
                      type="text"
                      placeholder="Contoh: Piringan hancur shredder"
                      value={it.keterangan}
                      onChange={(e) => handleItemChange(idx, 'keterangan', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-[#003580]"
                    />
                  </td>
                  <td className="px-3.5 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                      title="Hapus baris aset"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION 4: Tim Verifikator & Para Pihak Penandatangan */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">3. Tim Otorisasi &amp; 4 Verifikator Pengesahan</h2>
            <p className="text-xs text-slate-500">Para saksi dan pejabat otorisator yang menandatangani Berita Acara secara elektronik (BSrE).</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* 1. Tim Pemusnahan / Administrator */}
          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-[#003580] text-white flex items-center justify-center text-[10px] font-bold">1</span>
                Administrator / Tim Pemusnahan
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100/70 text-blue-900">
                Pihak 1
              </span>
            </div>
            <select
              value={verifikator1}
              onChange={(e) => setVerifikator1(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#003580]"
            >
              <option value="">-- Pilih Tim Pemusnahan / Admin --</option>
              {apiUsers.map(u => (
                <option key={u.id} value={u.id}>
                  {u.name || u.nama} ({u.nip || 'NIP -'}) &bull; {typeof u.jabatan === 'object' ? u.jabatan?.nama : (u.jabatan || 'Staf')}
                </option>
              ))}
            </select>
            {getApproverDetail(verifikator1) && (
              <div className="text-[11px] text-slate-500 bg-white p-2.5 rounded-lg border border-slate-100 flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-[#003580] text-white flex items-center justify-center font-bold text-[9px]">
                  {(getApproverDetail(verifikator1).name || 'U').substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="font-bold text-slate-800">{getApproverDetail(verifikator1).name}</div>
                  <div className="text-[10px] text-slate-400">{getApproverDetail(verifikator1).unit_kerja || 'Unit Kerja TI'}</div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Pengelola Aset */}
          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-[#003580] text-white flex items-center justify-center text-[10px] font-bold">2</span>
                Pengelola Aset
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100/70 text-blue-900">
                Pihak 2
              </span>
            </div>
            <select
              value={verifikator2}
              onChange={(e) => setVerifikator2(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#003580]"
            >
              <option value="">-- Pilih Pengelola Aset --</option>
              {apiUsers.map(u => (
                <option key={u.id} value={u.id}>
                  {u.name || u.nama} ({u.nip || 'NIP -'}) &bull; {typeof u.jabatan === 'object' ? u.jabatan?.nama : (u.jabatan || 'Staf')}
                </option>
              ))}
            </select>
            {getApproverDetail(verifikator2) && (
              <div className="text-[11px] text-slate-500 bg-white p-2.5 rounded-lg border border-slate-100 flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-[#003580] text-white flex items-center justify-center font-bold text-[9px]">
                  {(getApproverDetail(verifikator2).name || 'U').substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="font-bold text-slate-800">{getApproverDetail(verifikator2).name}</div>
                  <div className="text-[10px] text-slate-400">{getApproverDetail(verifikator2).unit_kerja || 'Unit Kerja TI'}</div>
                </div>
              </div>
            )}
          </div>

          {/* 3. Atasan Pengguna Aset */}
          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-[#003580] text-white flex items-center justify-center text-[10px] font-bold">3</span>
                Atasan Pengguna Aset
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                Pihak 3
              </span>
            </div>
            <select
              value={verifikator3}
              onChange={(e) => setVerifikator3(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#003580]"
            >
              <option value="">-- Pilih Atasan Pengguna Aset --</option>
              {apiUsers.map(u => (
                <option key={u.id} value={u.id}>
                  {u.name || u.nama} ({u.nip || 'NIP -'}) &bull; {typeof u.jabatan === 'object' ? u.jabatan?.nama : (u.jabatan || 'Staf')}
                </option>
              ))}
            </select>
            {getApproverDetail(verifikator3) && (
              <div className="text-[11px] text-slate-500 bg-white p-2.5 rounded-lg border border-slate-100 flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-[#003580] text-white flex items-center justify-center font-bold text-[9px]">
                  {(getApproverDetail(verifikator3).name || 'U').substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="font-bold text-slate-800">{getApproverDetail(verifikator3).name}</div>
                  <div className="text-[10px] text-slate-400">{getApproverDetail(verifikator3).unit_kerja || 'Unit Kerja TI'}</div>
                </div>
              </div>
            )}
          </div>

          {/* 4. VP IT Operation / Pimpinan Unit SI Daerah */}
          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-[#003580] text-white flex items-center justify-center text-[10px] font-bold">4</span>
                VP IT Operation / Pimpinan Unit SI Daerah
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">
                Penyetuju Akhir
              </span>
            </div>
            <select
              value={verifikator4}
              onChange={(e) => setVerifikator4(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#003580]"
            >
              <option value="">-- Pilih VP IT Operation / Pimpinan SI --</option>
              {apiUsers.map(u => (
                <option key={u.id} value={u.id}>
                  {u.name || u.nama} ({u.nip || 'NIP -'}) &bull; {typeof u.jabatan === 'object' ? u.jabatan?.nama : (u.jabatan || 'Staf')}
                </option>
              ))}
            </select>
            {getApproverDetail(verifikator4) && (
              <div className="text-[11px] text-slate-500 bg-white p-2.5 rounded-lg border border-slate-100 flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-[#003580] text-white flex items-center justify-center font-bold text-[9px]">
                  {(getApproverDetail(verifikator4).name || 'U').substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="font-bold text-slate-800">{getApproverDetail(verifikator4).name}</div>
                  <div className="text-[10px] text-slate-400">{getApproverDetail(verifikator4).unit_kerja || 'Unit Kerja TI'}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-4 py-3 shadow-lg">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/berita-acara-pemusnahan')}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors"
          >
            Batal
          </button>

          <div className="flex items-center gap-3">
            {/* PRATINJAU PDF (seperti modul BAST) */}
            <button
              type="button"
              onClick={handleOpenPreviewPdf}
              className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-2xs"
            >
              <Eye className="w-4 h-4 text-sky-600" />
              <span>Pratinjau PDF</span>
            </button>

            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={isSubmitting}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-2"
            >
              <Save className="w-4 h-4 text-slate-500" />
              <span>Simpan Draf</span>
            </button>

            <button
              type="button"
              onClick={() => handleSubmit(true)}
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-[#f05a22] hover:bg-[#d94e1b] text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-md shadow-[#f05a22]/20 transform active:scale-95"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memproses...</span>
                </>
              ) : (
                <>
                  <FileCheck2 className="w-4 h-4" />
                  <span>Terbitkan &amp; Ajukan Berita Acara</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* MODAL: Tarik dari Permohonan DSP-01 (Approved) */}
      <Dsp01PullModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        targetType="dsp02"
        onSelectPrefill={handleSelectDsp01Prefill}
      />

      {/* MODAL: Pratinjau Dokumen Backend DomPDF (seperti modul BAST) */}
      {isPreviewPdfModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl max-w-5xl w-full overflow-hidden border border-slate-200 flex flex-col h-[90vh]">
            <div className="bg-[#0a192f] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-sky-400" />
                <div>
                  <h3 className="font-bold text-sm">Pratinjau PDF Berita Acara Pemusnahan (DSP-02)</h3>
                  <p className="text-[11px] text-slate-300">Format resmi langsung dari template backend SIPAKAI</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {previewPdfBlobUrl && (
                  <a
                    href={previewPdfBlobUrl}
                    download={`BAP-DSP02-${formData.business_area.replace(/\s+/g, '_') || 'Draft'}.pdf`}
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
                  title="Pratinjau PDF Berita Acara Pemusnahan"
                  className="w-full h-full rounded-lg border border-slate-300 shadow-sm bg-white"
                />
              ) : null}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-xs text-slate-500">
              <span>* Pratinjau dihasilkan langsung menggunakan engine DomPDF backend SIPAKAI.</span>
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

      <MasterAssetPickerModal
        isOpen={isMasterAssetModalOpen}
        onClose={() => setIsMasterAssetModalOpen(false)}
        onSelectAssets={(chosen) => {
          const mapped = chosen.map((a, idx) => ({
            id: Date.now() + idx,
            nama_aset: [a.product_name, a.manufacturer ? `(${a.manufacturer})` : '', a.tier_3 ? `- ${a.tier_3}` : ''].filter(Boolean).join(' ') || 'Aset TI',
            jenis_aset: normalizeJenisAset(a.jenis_aset || a.tier_1),
            id_aset: a.ci_id || a.serial_number || '-',
            jumlah: 1,
            satuan: 'Unit',
            metode_pemusnahan: 'Penghancuran fisik',
            keterangan: [a.serial_number ? `SN: ${a.serial_number}` : '', a.status_ci ? `Status: ${a.status_ci}` : '', a.tier_2, a.site].filter(Boolean).join(' • ') || 'Dimusnahkan sesuai SOP',
          }));
          setItems((prev) => [...prev, ...mapped]);
        }}
      />
    </div>
  );
}
