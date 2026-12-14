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
import { syncIsoDateWithRef } from '../utils/referenceDate';
import Dsp01PullModal, {
  extractInventoryCode,
  pickNonEmptyItems,
  normalizeJenisAset,
  mapPulledItemToBaItem,
} from '../components/Dsp01PullModal';
import DocumentImportActions from '../components/DocumentImportActions';
import MasterAssetPickerModal, {
  normalizeMasterAsset,
  getStatusCiBadge,
} from '../components/MasterAssetPickerModal';

const BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const HARI_ID = [
  'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu',
];

function formatTanggalID(dateStr) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return dateStr;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (Number.isNaN(year) || Number.isNaN(monthIdx) || Number.isNaN(day) || !BULAN_ID[monthIdx]) {
    return dateStr;
  }
  return `${day} ${BULAN_ID[monthIdx]} ${year}`;
}

function formatHariTanggalID(dateStr) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return dateStr;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return formatTanggalID(dateStr);
  return `${HARI_ID[dt.getDay()]}, ${formatTanggalID(dateStr)}`;
}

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
    lokasi: '',
    konfirmasi_backup: true,
    tempat_pengesahan: 'Yogyakarta',
  });

  // Editable KOP Dokumen Resmi PT KAI (FR.SM/TI/011.006/10-2020)
  const [kopNomor, setKopNomor] = useState('FR.SM/TI/011.006/10-2020');
  const [kopTanggal, setKopTanggal] = useState('12 Oktober 2020');
  const [kopVersi, setKopVersi] = useState('002-2020');
  const [kopHalaman, setKopHalaman] = useState('1 dari 1');
  const [kopJudul, setKopJudul] = useState('FORMULIR BERITA ACARA PEMUSNAHAN\nASET/PERANGKAT');

  // Master Aset untuk Auto-Suggest & Daftar Lokasi (Site+) murni dari database
  const [masterAssets, setMasterAssets] = useState([]);
  const [availableSites, setAvailableSites] = useState([]);
  const [activeSuggest, setActiveSuggest] = useState(null); // { idx, field }

  useEffect(() => {
    let active = true;
    api.getAssets({ per_page: 1000 })
      .then((res) => {
        if (!active) return;
        const rawList = Array.isArray(res) ? res : (res?.data || res?.assets || []);
        const normalized = rawList.map(normalizeMasterAsset);
        setMasterAssets(normalized);

        const uniqueSites = Array.from(
          new Set(
            normalized
              .map((a) => (a.lokasi || a.site || '').trim())
              .filter((s) => s && s !== '-')
          )
        ).sort((a, b) => a.localeCompare(b));
        setAvailableSites(uniqueSites);
      })
      .catch((err) => {
        console.warn('Gagal memuat master aset / daftar lokasi:', err);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('[data-suggest-container="true"]')) {
        setActiveSuggest(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getFilteredSuggestions = (query) => {
    const q = (query || '').trim().toLowerCase();
    if (!q) return masterAssets.slice(0, 8);
    return masterAssets
      .filter((a) =>
        (a.nama || '').toLowerCase().includes(q) ||
        (a.kode_aset || '').toLowerCase().includes(q) ||
        (a.nomor_seri || '').toLowerCase().includes(q) ||
        (a.merk_tipe || '').toLowerCase().includes(q) ||
        (a.lokasi || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  };

  const handleSelectSuggest = (idx, asset) => {
    setItems((prev) => {
      const copy = [...prev];
      const existing = copy[idx] || {};
      copy[idx] = {
        ...existing,
        nama_aset: asset.nama || existing.nama_aset,
        jenis_aset: normalizeJenisAset(asset.tipe || asset.tier_1 || existing.jenis_aset),
        id_aset: asset.kode_aset || asset.nomor_seri || existing.id_aset,
      };
      return copy;
    });
    setActiveSuggest(null);
  };

  // Ambil Nomor Referensi / Berita Acara Otomatis dari Backend berdasarkan bulan & tahun tanggal
  const fetchAutoDocumentNumber = async (targetDate = formData.tanggal_pelaksanaan) => {
    try {
      setIsFetchingNumber(true);
      const res = await api.getReferenceNumber('dsp02', targetDate);
      const generated = res?.nomor_referensi || res?.reference_number || res?.number;
      if (generated) {
        setFormData((prev) => ({
          ...prev,
          number: generated,
          tanggal_pelaksanaan: syncIsoDateWithRef(prev.tanggal_pelaksanaan, generated),
        }));
      }
    } catch (err) {
      console.warn('Gagal mengambil nomor BA otomatis dari backend:', err);
    } finally {
      setIsFetchingNumber(false);
    }
  };

  const baYearMonth = (formData.tanggal_pelaksanaan || '').slice(0, 7);
  useEffect(() => {
    if (!isEditMode && formData.tanggal_pelaksanaan) {
      fetchAutoDocumentNumber(formData.tanggal_pelaksanaan);
    }
  }, [isEditMode, baYearMonth]);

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
            number: docData.number || docData.nomor || '',
            nomor_referensi: d.nomor_referensi || d.nomor_dsp01 || docData.parent_document?.number || docData.ref_number || '',
            business_area: d.business_area || 'B060',
            tanggal_pelaksanaan: d.tanggal_pelaksanaan || docData.created_at?.split('T')[0] || '',
            waktu_pelaksanaan: d.waktu_pelaksanaan || '10:00',
            lokasi: d.lokasi || '',
            konfirmasi_backup: d.konfirmasi_backup ?? true,
            tempat_pengesahan: d.tempat_pengesahan || 'Yogyakarta',
          });
          if (d.kop_nomor) setKopNomor(d.kop_nomor);
          if (d.kop_tanggal) setKopTanggal(d.kop_tanggal);
          if (d.kop_versi) setKopVersi(d.kop_versi);
          if (d.kop_halaman) setKopHalaman(d.kop_halaman);
          if (d.kop_judul) setKopJudul(d.kop_judul);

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
          setErrorMessage('Data dokumen sumber Permohonan Pemusnahan tidak ditemukan atau gagal dimuat.');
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
            lokasi: first.headerData?.lokasi || '',
          },
          items: validResolved.flatMap((r) => r.items),
        });
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(err?.message || 'Gagal menarik data permohonan pemusnahan dari backend.');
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
        : `Data aset & referensi berhasil ditarik dari Permohonan (${parentDoc?.number || pId})`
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
    showToast('Data hasil import berhasil dimuat ke dalam formulir Berita Acara Pemusnahan.');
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
        tempat_pengesahan: formData.tempat_pengesahan || 'Yogyakarta',
        kop_nomor: kopNomor,
        kop_tanggal: kopTanggal,
        kop_versi: kopVersi,
        kop_halaman: kopHalaman,
        kop_judul: kopJudul,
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
    <div className="w-full max-w-5xl mx-auto space-y-5 pb-16">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 p-4 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl shadow-lg flex items-center gap-3 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-[#003580]/10 text-[#003580] text-xs font-bold border border-[#003580]/20">
              Berita Acara
            </span>
            <span className="text-xs text-slate-400 font-medium font-mono">
              FR.SM/TI/011.006/10-2020
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#0b2046] tracking-tight mt-1">
            {isEditMode ? 'Edit Berita Acara Pemusnahan Aset' : 'Buat Berita Acara Pemusnahan Aset TI'}
          </h1>
        </div>

        <div className="flex items-center self-start md:self-center shrink-0">
          <button
            type="button"
            onClick={() => navigate('/berita-acara-pemusnahan')}
            className="px-4 py-2 border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-xl text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
          >
            ← Kembali ke Daftar
          </button>
        </div>
      </div>

      {/* Parent DSP-01 / Multi-Permohonan Merged Badge */}
      {(parentId || parentDocInfo || parentDocsList.length > 0) && (
        <div className="p-3.5 bg-blue-50/80 border border-blue-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#003580] text-white text-[10px] font-bold uppercase">
              {parentDocsList.length > 1
                ? `Gabungan ${parentDocsList.length} Permohonan Pemusnahan`
                : 'Terhubung ke Permohonan Pemusnahan'}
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
            + Tambah / Ganti Permohonan Pemusnahan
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
                Mode Revisi Dokumen (Berita Acara Ditolak)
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

      {/* LEMBAR DOKUMEN RESMI PT KAI — FR.SM/TI/011.006/10-2020 */}
      <div className="bg-white border border-slate-300 rounded-xl shadow-sm p-6 md:p-10 text-black font-sans">
        {/* 1. KOP DOKUMEN RESMI PT KAI */}
        <table className="w-full border-collapse border border-black text-[11px] leading-tight mb-5">
          <tbody>
            <tr>
              {/* Kiri Atas: Logo KAI */}
              <td
                rowSpan={2}
                className="w-[20%] border border-black p-2 text-center align-middle"
              >
                <img
                  src="/images/kai_logo.png"
                  alt="Logo PT KAI"
                  className="h-9 w-auto mx-auto object-contain"
                />
              </td>

              {/* Tengah Atas: PT KAI & SISTEM INFORMASI */}
              <td
                rowSpan={2}
                className="w-[45%] border border-black px-3 py-2 text-center align-middle"
              >
                <div className="font-bold text-[12px] tracking-wide uppercase text-black">
                  PT KERETA API INDONESIA (PERSERO)
                </div>
                <div className="font-bold text-[11px] tracking-wide uppercase text-black mt-0.5">
                  SISTEM INFORMASI
                </div>
              </td>

              {/* Kanan Baris 1: Nomor */}
              <td className="w-[12%] border border-black px-2 py-1 font-normal text-black">
                Nomor
              </td>
              <td className="w-[23%] border border-black px-2 py-1">
                <input
                  type="text"
                  value={kopNomor}
                  onChange={(e) => setKopNomor(e.target.value)}
                  className="w-full bg-transparent text-[11px] text-black focus:outline-hidden focus:bg-amber-50/60"
                />
              </td>
            </tr>
            <tr>
              {/* Kanan Baris 2: Tanggal */}
              <td className="border border-black px-2 py-1 font-normal text-black">
                Tanggal
              </td>
              <td className="border border-black px-2 py-1">
                <input
                  type="text"
                  value={kopTanggal}
                  onChange={(e) => setKopTanggal(e.target.value)}
                  className="w-full bg-transparent text-[11px] text-black focus:outline-hidden focus:bg-amber-50/60"
                />
              </td>
            </tr>
            <tr>
              {/* Kiri Bawah: Badge TERBATAS kotak kuning */}
              <td
                rowSpan={2}
                className="border border-black p-2 text-center align-middle"
              >
                <span className="inline-block border-[3px] border-yellow-400 text-yellow-400 font-extrabold text-[12px] tracking-widest px-3 py-0.5 uppercase">
                  TERBATAS
                </span>
              </td>

              {/* Tengah Bawah: Judul Formulir */}
              <td
                rowSpan={2}
                className="border border-black px-3 py-1.5 text-center align-middle"
              >
                <textarea
                  rows={2}
                  value={kopJudul}
                  onChange={(e) => setKopJudul(e.target.value)}
                  className="w-full bg-transparent text-center font-bold text-[11.5px] leading-snug uppercase text-black resize-none focus:outline-hidden focus:bg-amber-50/60"
                />
              </td>

              {/* Kanan Baris 3: Versi */}
              <td className="border border-black px-2 py-1 font-normal text-black">
                Versi
              </td>
              <td className="border border-black px-2 py-1">
                <input
                  type="text"
                  value={kopVersi}
                  onChange={(e) => setKopVersi(e.target.value)}
                  className="w-full bg-transparent text-[11px] text-black focus:outline-hidden focus:bg-amber-50/60"
                />
              </td>
            </tr>
            <tr>
              {/* Kanan Baris 4: Halaman */}
              <td className="border border-black px-2 py-1 font-normal text-black">
                Halaman
              </td>
              <td className="border border-black px-2 py-1">
                <input
                  type="text"
                  value={kopHalaman}
                  onChange={(e) => setKopHalaman(e.target.value)}
                  className="w-full bg-transparent text-[11px] text-black focus:outline-hidden focus:bg-amber-50/60"
                />
              </td>
            </tr>
          </tbody>
        </table>

        {/* 2. KOTAK PARAMETER (No. Ref, Tanggal, Business Area) */}
        <div className="w-full sm:w-[46%] mb-5">
          <table className="w-full border-collapse border border-black text-[11.5px]">
            <tbody>
              <tr className="border-b border-black">
                <td className="w-[34%] px-2.5 py-1.5 text-black whitespace-nowrap">
                  No. Ref
                </td>
                <td className="w-[4%] py-1.5 text-center text-black">:</td>
                <td className="px-2 py-1">
                  <input
                    type="text"
                    value={formData.number}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData((prev) => ({
                        ...prev,
                        number: val,
                        tanggal_pelaksanaan: syncIsoDateWithRef(prev.tanggal_pelaksanaan, val),
                      }));
                    }}
                    placeholder={isFetchingNumber ? 'Memuat No. Ref...' : 'No. Referensi'}
                    className="w-full bg-transparent border-b border-dotted border-slate-400 focus:border-black text-[11.5px] font-mono text-black focus:outline-hidden py-0.5"
                  />
                </td>
              </tr>
              <tr className="border-b border-black">
                <td className="px-2.5 py-1.5 text-black whitespace-nowrap">
                  Tanggal
                </td>
                <td className="py-1.5 text-center text-black">:</td>
                <td className="px-2 py-1">
                  <input
                    type="date"
                    value={formData.tanggal_pelaksanaan}
                    onChange={(e) => setFormData((prev) => ({ ...prev, tanggal_pelaksanaan: e.target.value }))}
                    className="w-full bg-transparent border-b border-dotted border-slate-400 focus:border-black text-[11.5px] text-black focus:outline-hidden py-0.5"
                  />
                </td>
              </tr>
              <tr>
                <td className="px-2.5 py-1.5 text-black whitespace-nowrap">
                  Business Area
                </td>
                <td className="py-1.5 text-center text-black">:</td>
                <td className="px-2 py-1">
                  <input
                    type="text"
                    value={formData.business_area}
                    onChange={(e) => setFormData((prev) => ({ ...prev, business_area: e.target.value }))}
                    placeholder="B060"
                    className="w-full bg-transparent border-b border-dotted border-slate-400 focus:border-black text-[11.5px] font-medium text-black focus:outline-hidden py-0.5"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 3. BLOK PELAKSANAAN (Hari & Tanggal, Waktu, Lokasi) */}
        <div className="pl-2 sm:pl-4 mb-4 space-y-2 text-[12px]">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
            <label className="w-36 text-black shrink-0">Hari &amp; Tanggal</label>
            <span className="hidden sm:inline text-black">:</span>
            <div className="flex-1 max-w-md flex items-center gap-2 border-b border-black/70 pb-0.5">
              <span className="text-[12px] text-black flex-1">
                {formatHariTanggalID(formData.tanggal_pelaksanaan) || 'Pilih tanggal pelaksanaan'}
              </span>
              <input
                type="date"
                value={formData.tanggal_pelaksanaan}
                onChange={(e) => setFormData((prev) => ({ ...prev, tanggal_pelaksanaan: e.target.value }))}
                title="Ubah Hari & Tanggal Pelaksanaan"
                className="print:hidden text-[11px] text-slate-600 bg-transparent focus:outline-hidden cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
            <label className="w-36 text-black shrink-0">Waktu</label>
            <span className="hidden sm:inline text-black">:</span>
            <div className="flex-1 max-w-md border-b border-black/70 pb-0.5">
              <input
                type="text"
                value={formData.waktu_pelaksanaan}
                onChange={(e) => setFormData((prev) => ({ ...prev, waktu_pelaksanaan: e.target.value }))}
                placeholder="Contoh: 10:00 WIB"
                className="w-full bg-transparent text-[12px] text-black focus:outline-hidden"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
            <label className="w-36 text-black shrink-0">Lokasi</label>
            <span className="hidden sm:inline text-black">:</span>
            <div className="flex-1 max-w-md border-b border-black/70 pb-0.5">
              <input
                type="text"
                value={formData.lokasi}
                onChange={(e) => setFormData((prev) => ({ ...prev, lokasi: e.target.value }))}
                placeholder="Ketik lokasi / unit kerja pelaksanaan..."
                className="w-full bg-transparent text-[12px] text-black focus:outline-hidden"
              />
            </div>
          </div>
        </div>

        {/* 4. KALIMAT PENGANTAR */}
        <p className="text-[12px] text-black mb-2.5">
          Dengan ini telah dilaksanakan pemusnahan aset sebagai berikut:
        </p>

        {/* 5. TABEL ASET BERGARIS HITAM FORMAL */}
        <div className="overflow-x-visible mb-2">
          <table className="w-full border-collapse border border-black text-[11.5px]">
            <thead>
              <tr className="bg-[#d9d9d9] text-black font-bold text-center">
                <th className="border border-black px-2 py-2 w-10">No</th>
                <th className="border border-black px-2.5 py-2 min-w-[180px]">Nama Aset</th>
                <th className="border border-black px-2.5 py-2 w-[18%]">Jenis Aset</th>
                <th className="border border-black px-2.5 py-2 w-[22%]">ID Aset</th>
                <th className="border border-black px-2.5 py-2 w-[24%]">Metode Pemusnahan</th>
                <th className="print:hidden border border-black px-2 py-2 w-10">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, idx) => {
                const isSuggestNama = activeSuggest?.idx === idx && activeSuggest?.field === 'nama_aset';
                const isSuggestId = activeSuggest?.idx === idx && activeSuggest?.field === 'id_aset';
                const suggestionsNama = isSuggestNama ? getFilteredSuggestions(it.nama_aset) : [];
                const suggestionsId = isSuggestId ? getFilteredSuggestions(it.id_aset) : [];

                return (
                  <tr key={it.id || idx} className="align-top">
                    <td className="border border-black px-2 py-2 text-center text-black font-medium">
                      {idx + 1}
                    </td>

                    {/* Nama Aset + Auto-Suggest Master Aset */}
                    <td className="border border-black px-2 py-1.5 relative" data-suggest-container="true">
                      <input
                        type="text"
                        value={it.nama_aset}
                        onFocus={() => setActiveSuggest({ idx, field: 'nama_aset' })}
                        onChange={(e) => {
                          handleItemChange(idx, 'nama_aset', e.target.value);
                          setActiveSuggest({ idx, field: 'nama_aset' });
                        }}
                        placeholder="Ketik nama aset..."
                        className="w-full bg-transparent border-b border-dotted border-slate-300 focus:border-black text-[11.5px] text-black focus:outline-hidden py-0.5"
                      />
                      {isSuggestNama && suggestionsNama.length > 0 && (
                        <div className="print:hidden absolute left-0 top-full z-40 mt-1 w-72 max-h-56 overflow-y-auto bg-white border border-slate-300 rounded-lg shadow-xl text-left">
                          <div className="px-2.5 py-1 bg-slate-100 border-b border-slate-200 text-[10px] font-bold text-slate-600 uppercase">
                            Saran Master Aset
                          </div>
                          {suggestionsNama.map((asset) => {
                            const badge = getStatusCiBadge(asset.status_ci);
                            return (
                              <button
                                key={asset.id || asset.kode_aset}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handleSelectSuggest(idx, asset);
                                }}
                                className="w-full text-left px-2.5 py-1.5 hover:bg-blue-50 border-b border-slate-100 last:border-b-0 transition-colors"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-slate-900 truncate">
                                    {asset.nama}
                                  </span>
                                  {badge && (
                                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${badge.className}`}>
                                      {badge.label}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] font-mono text-slate-500 truncate">
                                  {asset.kode_aset || '-'} {asset.lokasi ? `• ${asset.lokasi}` : ''}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </td>

                    {/* Jenis Aset */}
                    <td className="border border-black px-2 py-1.5">
                      <select
                        value={normalizeJenisAset(it.jenis_aset)}
                        onChange={(e) => handleItemChange(idx, 'jenis_aset', e.target.value)}
                        className="w-full bg-transparent border-b border-dotted border-slate-300 focus:border-black text-[11.5px] text-black focus:outline-hidden py-0.5"
                      >
                        {JENIS_ASET_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.value}
                          </option>
                        ))}
                      </select>
                    </td>

                    {/* ID Aset + Auto-Suggest Master Aset */}
                    <td className="border border-black px-2 py-1.5 relative" data-suggest-container="true">
                      <input
                        type="text"
                        value={it.id_aset}
                        onFocus={() => setActiveSuggest({ idx, field: 'id_aset' })}
                        onChange={(e) => {
                          handleItemChange(idx, 'id_aset', e.target.value);
                          setActiveSuggest({ idx, field: 'id_aset' });
                        }}
                        placeholder="CI ID / No. Inventaris"
                        className="w-full bg-transparent border-b border-dotted border-slate-300 focus:border-black text-[11.5px] font-mono text-black focus:outline-hidden py-0.5"
                      />
                      {isSuggestId && suggestionsId.length > 0 && (
                        <div className="print:hidden absolute left-0 top-full z-40 mt-1 w-72 max-h-56 overflow-y-auto bg-white border border-slate-300 rounded-lg shadow-xl text-left">
                          <div className="px-2.5 py-1 bg-slate-100 border-b border-slate-200 text-[10px] font-bold text-slate-600 uppercase">
                            Saran Master Aset (CI ID)
                          </div>
                          {suggestionsId.map((asset) => {
                            const badge = getStatusCiBadge(asset.status_ci);
                            return (
                              <button
                                key={asset.id || asset.kode_aset}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handleSelectSuggest(idx, asset);
                                }}
                                className="w-full text-left px-2.5 py-1.5 hover:bg-blue-50 border-b border-slate-100 last:border-b-0 transition-colors"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-mono font-bold text-[#003580] truncate">
                                    {asset.kode_aset || '-'}
                                  </span>
                                  {badge && (
                                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${badge.className}`}>
                                      {badge.label}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-600 truncate">
                                  {asset.nama} {asset.lokasi ? `• ${asset.lokasi}` : ''}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </td>

                    {/* Metode Pemusnahan */}
                    <td className="border border-black px-2 py-1.5">
                      <select
                        value={it.metode_pemusnahan}
                        onChange={(e) => handleItemChange(idx, 'metode_pemusnahan', e.target.value)}
                        className="w-full bg-transparent border-b border-dotted border-slate-300 focus:border-black text-[11.5px] text-black focus:outline-hidden py-0.5"
                      >
                        <option value="Penghancuran fisik">Penghancuran fisik</option>
                        <option value="Degaussing magnetik">Degaussing magnetik</option>
                        <option value="Scrap dismantling">Scrap dismantling</option>
                        <option value="Pembakaran terkendali">Pembakaran terkendali</option>
                        {!['Penghancuran fisik', 'Degaussing magnetik', 'Scrap dismantling', 'Pembakaran terkendali'].includes(it.metode_pemusnahan) && it.metode_pemusnahan && (
                          <option value={it.metode_pemusnahan}>{it.metode_pemusnahan}</option>
                        )}
                      </select>
                    </td>

                    {/* Aksi Hapus Baris */}
                    <td className="print:hidden border border-black px-1.5 py-1.5 text-center align-middle">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        title="Hapus baris"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Tombol Tambah Baris & Pilih Master Aset (print:hidden) */}
        <div className="print:hidden flex flex-wrap items-center justify-end gap-2 mb-6">
          <button
            type="button"
            onClick={() => setIsMasterAssetModalOpen(true)}
            className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#003580] border border-blue-200 rounded-md text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-[#f05a22]" />
            <span>Pilih dari Master Aset</span>
          </button>
          <button
            type="button"
            onClick={handleAddItem}
            className="px-3.5 py-1.5 bg-[#f59e0b] hover:bg-[#d97706] text-white rounded-md text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Baris</span>
          </button>
        </div>

        {/* 6. PERNYATAAN BACKUP & PENUTUP (sesuai PDF verbatim) */}
        <div className="space-y-3 text-[12px] text-black leading-relaxed mb-8">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.konfirmasi_backup}
              onChange={(e) => setFormData((prev) => ({ ...prev, konfirmasi_backup: e.target.checked }))}
              className="print:hidden mt-1 w-3.5 h-3.5 text-[#003580] border-slate-400 rounded shrink-0"
            />
            <span>
              Sebelumnya, telah dilakukan <em>backup</em> terhadap Informasi yang termuat pada aset dan lisensi yang terkait telah dipindahkan / dihapuskan.
            </span>
          </label>
          <p>Demikian Berita Acara Pemusnahan Aset ini dibuat.</p>
        </div>

        {/* 7. TEMPAT & TANGGAL PENGESAHAN (Rata Kanan di Atas Kolom TTD Kanan) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-3 text-[12px] text-black">
          <div className="hidden md:block" />
          <div className="text-center">
            <div className="inline-flex items-center justify-center gap-1">
              <input
                type="text"
                value={formData.tempat_pengesahan}
                onChange={(e) => setFormData((prev) => ({ ...prev, tempat_pengesahan: e.target.value }))}
                placeholder="Yogyakarta"
                className="w-28 text-right bg-transparent border-b border-dotted border-slate-400 focus:border-black text-[12px] text-black focus:outline-hidden"
              />
              <span>, {formatTanggalID(formData.tanggal_pelaksanaan) || '........................'}</span>
            </div>
          </div>
        </div>

        {/* 8. BLOK TANDA TANGAN 4 PEJABAT (Grid 2x2 sesuai FR.SM/TI/011.006/10-2020) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-10 text-[12px] text-black mt-2 mb-6">
          {[
            {
              label: 'Administrator',
              value: verifikator1,
              onChange: setVerifikator1,
              placeholder: '-- Pilih Administrator --',
            },
            {
              label: 'Pengelola Aset',
              value: verifikator2,
              onChange: setVerifikator2,
              placeholder: '-- Pilih Pengelola Aset --',
            },
            {
              label: 'Atasan Pengguna Aset',
              value: verifikator3,
              onChange: setVerifikator3,
              placeholder: '-- Pilih Atasan Pengguna Aset --',
            },
            {
              label: 'VP IT Operation/Pimpinan Unit Sistem Informasi Daerah',
              value: verifikator4,
              onChange: setVerifikator4,
              placeholder: '-- Pilih VP IT Operation / Pimpinan Unit SI --',
            },
          ].map((sig, idx) => {
            const approver = getApproverDetail(sig.value);
            return (
              <div key={idx} className="flex flex-col items-center text-center">
                <div className="min-h-[34px] flex items-end justify-center font-normal text-black px-2">
                  {sig.label}
                </div>

                {/* Dropdown pemilih pejabat (print:hidden) */}
                <div className="print:hidden w-full max-w-xs mt-2">
                  <select
                    value={sig.value}
                    onChange={(e) => sig.onChange(e.target.value)}
                    disabled={isLoadingApprovers}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-[11px] text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-[#003580]"
                  >
                    <option value="">{sig.placeholder}</option>
                    {apiUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name || u.nama} ({u.nip || 'NIP -'})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Ruang tanda tangan */}
                <div className="h-16" />

                {/* Garis & Nama Pejabat */}
                <div className="font-normal text-black">
                  ( {approver ? (
                    <span className="font-semibold underline decoration-dotted underline-offset-4 px-2">
                      {approver.name || approver.nama}
                    </span>
                  ) : (
                    <span>___________________________</span>
                  )} )
                </div>
                {approver?.nip && (
                  <div className="text-[11px] text-slate-700 mt-0.5">
                    NIPP. {approver.nip}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 9. TOMBOL AKSI BAWAH (Konsisten dengan DSP-01 & DSP-03) */}
        <div className="print:hidden mt-8 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/berita-acara-pemusnahan')}
            className="px-4 py-2 bg-[#e53935] hover:bg-[#c62828] text-white rounded-lg text-xs font-bold transition-colors shadow-2xs cursor-pointer"
          >
            Batal
          </button>

          <button
            type="button"
            onClick={handleOpenPreviewPdf}
            className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-sky-600" />
            <span>Pratinjau PDF</span>
          </button>

          <button
            type="button"
            onClick={() => handleSubmit(false)}
            disabled={isSubmitting}
            className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-slate-500" />
            <span>Simpan Draf</span>
          </button>

          <button
            type="button"
            onClick={() => handleSubmit(true)}
            disabled={isSubmitting}
            className="px-5 py-2 bg-[#2b8a3e] hover:bg-[#237032] text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Memproses...</span>
              </>
            ) : (
              <>
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>{isEditMode ? 'Perbarui Berita Acara' : 'Terbitkan & Ajukan Berita Acara'}</span>
              </>
            )}
          </button>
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
                  <h3 className="font-bold text-sm">Pratinjau PDF Berita Acara Pemusnahan</h3>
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
