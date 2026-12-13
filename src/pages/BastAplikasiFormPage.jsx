import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  Search,
  Plus,
  Trash2,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  Sparkles,
  Download,
  X,
  RotateCcw,
  Info,
  Layers,
} from 'lucide-react';
import { api } from '../services/api';
import DocumentImportActions from '../components/DocumentImportActions';
import Dsp01PullModal from '../components/Dsp01PullModal';

// Preset aplikasi KAI untuk percepat input
const KAI_APP_PRESETS = [
  'SAP S/4HANA Finance (FI/CO)',
  'SAP Materials Management (MM)',
  'SirSAK Dispatcher & Perjalanan KA',
  'e-Office Surat Dinas KAI',
  'Cisco AnyConnect VPN Dinas',
  'Portal Single Sign-On (SSO)',
  'Aplikasi Ticketing & RTS',
  'Sistem Monitoring Logistik Stasiun',
];

const BUSINESS_AREAS = [
  ['BA-0100', 'Kantor Pusat Bandung'],
  ['BA-0200', 'Daop 1 Jakarta'],
  ['BA-0300', 'Daop 2 Bandung'],
  ['BA-0400', 'Daop 3 Cirebon'],
  ['BA-0500', 'Daop 4 Semarang'],
  ['BA-0600', 'Daop 6 Yogyakarta'],
  ['BA-0700', 'Daop 7 Madiun'],
  ['BA-0800', 'Daop 8 Surabaya'],
  ['BA-0900', 'Daop 9 Jember'],
  ['BA-1000', 'Divre I Sumatera Utara'],
  ['BA-2000', 'Divre II Sumatera Barat'],
  ['BA-3000', 'Divre III Palembang'],
  ['BA-4000', 'Divre IV Tanjungkarang'],
];

const oneYearAhead = () =>
  new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

// Class util agar konsisten dengan form pemusnahan
const underlineInput =
  'flex-1 px-2 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium text-black';
const boxInput =
  'w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:outline-none focus:border-black text-black';

export default function BastAplikasiFormPage({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isEditMode = Boolean(id);

  // Multi-Permohonan Merging states
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [mergedParentIds, setMergedParentIds] = useState([]);
  const [mergedParentDocs, setMergedParentDocs] = useState([]);

  // ---------- STATE ----------
  const [isLoading, setIsLoading] = useState(isEditMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [docStatus, setDocStatus] = useState('draft');

  // Tanda tangan basah: dokumen dicetak lalu ditandatangani langsung (nilai harus sesuai in:otomatis,manual di backend)
  const metodeTtd = 'manual';

  // Kop dokumen (semua dapat diedit)
  const [docMeta, setDocMeta] = useState(() => {
    const now = new Date();
    return {
      no_dokumen: 'FR.SM/TI/011.002/10-2020',
      tanggal_terbit: '12 Oktober 2020',
      versi: '02-2020',
      halaman: '1 dari 1',
      judul: 'FORMULIR BERITA ACARA SERAH TERIMA USER APLIKASI',
      no_ref: '',
      tanggal_ref: now.toISOString().split('T')[0],
      business_area: 'B060',
      hari_pelaksanaan: now.toLocaleDateString('id-ID', { weekday: 'long' }),
      tanggal_pelaksanaan: now.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }),
      kota_pengesahan: 'Bandung',
    };
  });

  const [penyerah, setPenyerah] = useState({
    nama: user?.name || user?.nama || '',
    nipp: user?.nip || '',
    jabatan: user?.roleLabel || user?.jabatan || 'Spv Operasional Infrastruktur TI',
    tempat_kedudukan: user?.location || user?.unit_kerja || 'Unit Kantor Pusat Bandung',
    personal_area: user?.location || user?.unit_kerja || 'PA-0100 Bandung',
  });

  const [penerima, setPenerima] = useState({
    tipe_identitas: 'pegawai', // 'pegawai' | 'eksternal'
    nama: '',
    nipp: '',
    jabatan: '',
    tempat_kedudukan: '',
    personal_area: '',
    owner_responsible: 'Vice President Information Technology',
    custodian: 'Unit Operasional Sistem TI',
  });

  const [accounts, setAccounts] = useState([
    { id: 1, nama_aplikasi: 'SAP S/4HANA Finance (FI/CO)', username: 'user.sap', password: '', show_password: false },
  ]);

  const [keperluan, setKeperluan] = useState(
    'Dipergunakan sebagai sarana kerja operasional kedinasan dalam menjalankan tugas dan tanggung jawab sesuai fungsi jabatan.'
  );
  const [catatan, setCatatan] = useState('');

  const [masaAktif, setMasaAktif] = useState({
    mulai: new Date().toISOString().split('T')[0],
    sampai: oneYearAhead(),
    selesai: oneYearAhead(),
  });

  // Master pegawai & pencarian NIPP
  const [apiUsers, setApiUsers] = useState([]);
  const [isSearchNippModalOpen, setIsSearchNippModalOpen] = useState(false);
  const [nippSearchQuery, setNippSearchQuery] = useState('');

  // Pratinjau PDF (DomPDF backend)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewPdfBlobUrl, setPreviewPdfBlobUrl] = useState(null);
  const [isLoadingPreviewPdf, setIsLoadingPreviewPdf] = useState(false);
  const [previewPdfError, setPreviewPdfError] = useState(null);
  const blobUrlRef = useRef(null);

  const isRevisionMode = isEditMode && ['rejected', 'ditolak'].includes(docStatus);

  // ---------- EFFECTS ----------
  useEffect(() => {
    async function loadPegawai() {
      try {
        const res = await api.getApprovers('all=1').catch(() => null);
        setApiUsers(Array.isArray(res) ? res : res?.data || []);
      } catch (err) {
        console.warn('Gagal memuat master pegawai:', err);
      }
    }
    loadPegawai();
  }, []);

  // Bersihkan blob URL saat unmount
  useEffect(() => {
    return () => {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (user && !id) {
      setPenyerah((prev) => ({
        ...prev,
        nama: user.name || user.nama || prev.nama,
        nipp: user.nip || prev.nipp,
        jabatan: user.roleLabel || user.jabatan || prev.jabatan,
        tempat_kedudukan: user.location || user.unit_kerja || prev.tempat_kedudukan,
        personal_area: user.location || user.unit_kerja || prev.personal_area,
      }));
    }
  }, [user, id]);

  // Auto-load preselected approved permohonan (from Tab 1 checkboxes or URL query ?merge_ids=1,2)
  useEffect(() => {
    if (isEditMode) return;
    const stateMergeDocs = location.state?.mergedDocs;
    const searchParams = new URLSearchParams(location.search);
    const mergeIdsParam = searchParams.get('merge_ids');

    if (Array.isArray(stateMergeDocs) && stateMergeDocs.length > 0) {
      const ids = stateMergeDocs.map((d) => d.id);
      const refNums = stateMergeDocs.map((d) => d.number || `HO02-${d.id}`).join(', ');
      const allAccounts = stateMergeDocs.flatMap((d) => {
        const raw = d.accounts || d.items || d.data?.accounts || d.data?.items || [];
        return raw.map((acc) => ({
          nama_aplikasi: acc.nama_aplikasi || acc.aplikasi || 'Aplikasi KAI',
          username: acc.username || 'user',
          password: acc.password || '',
        }));
      });
      handleMergePrefill({
        parentIds: ids,
        parentDocs: stateMergeDocs.map((d) => ({
          id: d.id,
          number: d.number,
          nama_pemohon: d.penerima?.nama || d.penyerah?.nama || '-',
        })),
        headerData: {
          ...(stateMergeDocs[0]?.data || {}),
          no_ref: refNums,
        },
        items: allAccounts,
      });
    } else if (mergeIdsParam) {
      const ids = mergeIdsParam.split(',').map((s) => s.trim()).filter(Boolean);
      if (ids.length > 0) {
        Promise.all(ids.map((docId) => api.getDocument(docId).catch(() => null))).then((results) => {
          const validDocs = results.map((r) => r?.document || r?.data || r).filter((d) => d && d.id);
          if (validDocs.length > 0) {
            const refNums = validDocs.map((d) => d.number || `HO02-${d.id}`).join(', ');
            const allAccounts = validDocs.flatMap((d) => d.items || d.data?.accounts || []);
            handleMergePrefill({
              parentIds: validDocs.map((d) => d.id),
              parentDocs: validDocs.map((d) => ({
                id: d.id,
                number: d.number || `HO02-${d.id}`,
                nama_pemohon: d.data?.penerima?.nama || '-',
              })),
              headerData: {
                ...(validDocs[0]?.data || {}),
                no_ref: refNums,
              },
              items: allAccounts,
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
      setDocMeta((prev) => ({
        ...prev,
        no_ref:
          headerData.nomor_referensi ||
          headerData.no_ref ||
          headerData.ref_number ||
          prev.no_ref,
        business_area: headerData.business_area || prev.business_area,
      }));
      if (headerData.penerima && headerData.penerima.nama) {
        setPenerima((prev) => ({
          ...prev,
          ...headerData.penerima,
        }));
      }
      if (headerData.keperluan) {
        setKeperluan(headerData.keperluan);
      }
    }

    if (Array.isArray(pulledItems) && pulledItems.length > 0) {
      setAccounts(
        pulledItems.map((acc, idx) => ({
          id: Date.now() + idx,
          nama_aplikasi: acc.nama_aplikasi || acc.aplikasi || acc.nama_aset || 'Aplikasi KAI',
          username: acc.username || acc.id_aset || 'user.kai',
          password: acc.password || '',
          show_password: false,
        }))
      );
    }

    const countMerged = Array.isArray(pIds) ? pIds.length : 1;
    showToast(
      countMerged > 1
        ? `Berhasil menggabungkan ${countMerged} permohonan disetujui ke dalam 1 Berita Acara User Aplikasi!`
        : 'Data permohonan berhasil ditarik ke formulir BAST User Aplikasi.'
    );
  };

  useEffect(() => {
    if (!isEditMode || !id) return;
    async function loadExistingHo02() {
      setIsLoading(true);
      try {
        const res = await api.getDocument(id);
        const doc = res?.data || res?.document || res;
        if (doc) {
          setDocStatus((doc.status || 'draft').toLowerCase());
          const d = doc.data || {};
          setDocMeta((prev) => ({
            ...prev,
            no_dokumen: d.no_dokumen || prev.no_dokumen,
            tanggal_terbit: d.tanggal_terbit || prev.tanggal_terbit,
            versi: d.versi || prev.versi,
            no_ref: d.ref_number || d.no_ref || prev.no_ref,
            tanggal_ref: d.tanggal_ref || prev.tanggal_ref,
            business_area: d.business_area || prev.business_area,
            hari_pelaksanaan: d.hari_pelaksanaan || prev.hari_pelaksanaan,
            tanggal_pelaksanaan: d.tanggal_pelaksanaan || prev.tanggal_pelaksanaan,
          }));
          if (d.penyerah) setPenyerah((prev) => ({ ...prev, ...d.penyerah }));
          if (d.penerima) setPenerima((prev) => ({ ...prev, ...d.penerima }));
          if (d.keperluan) setKeperluan(d.keperluan);
          if (d.catatan) setCatatan(d.catatan);
          if (d.masa_aktif || d.masa_aktif_mulai) {
            setMasaAktif((prev) => ({
              ...prev,
              mulai: d.masa_aktif?.mulai || d.masa_aktif_mulai || prev.mulai,
              sampai: d.masa_aktif?.sampai || d.masa_aktif_sampai || prev.sampai,
              selesai: d.masa_aktif?.selesai || d.masa_aktif_selesai || d.masa_aktif_sampai || prev.selesai,
            }));
          }
          const rawAccounts = Array.isArray(doc.items) && doc.items.length > 0 ? doc.items : d.accounts;
          if (Array.isArray(rawAccounts) && rawAccounts.length > 0) {
            setAccounts(
              rawAccounts.map((acc, idx) => ({
                id: acc.id || idx + 1,
                nama_aplikasi: acc.nama_aplikasi || acc.aplikasi || '',
                username: acc.username || '',
                password: acc.password || '',
                show_password: false,
              }))
            );
          }
        }
      } catch (err) {
        console.error('Gagal memuat dokumen HO-02:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadExistingHo02();
  }, [isEditMode, id]);

  // ---------- DERIVED ----------
  const allPegawai = useMemo(
    () =>
      apiUsers.map((u) => ({
        id: u.id,
        nipp: u.nip || `KAI-${u.id}`,
        nama: u.name || u.nama || 'Pegawai KAI',
        jabatan: typeof u.jabatan === 'object' ? u.jabatan?.nama : u.jabatan || 'Staff',
        tempat_kedudukan: u.unit_kerja || 'Unit Kantor Pusat Bandung',
        personal_area: u.unit_kerja || 'PA-0100 Bandung',
        unit: u.unit_kerja || 'Unit Sistem Informasi TI',
      })),
    [apiUsers]
  );

  // ---------- HANDLERS ----------
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const updateMeta = (field, value) => setDocMeta((prev) => ({ ...prev, [field]: value }));
  const updatePenyerah = (field, value) => setPenyerah((prev) => ({ ...prev, [field]: value }));
  const updatePenerima = (field, value) => setPenerima((prev) => ({ ...prev, [field]: value }));

  const handleSelectPegawaiPenerima = (p) => {
    setPenerima((prev) => ({
      ...prev,
      tipe_identitas: 'pegawai',
      nama: p.nama,
      nipp: p.nipp,
      jabatan: p.jabatan,
      tempat_kedudukan: p.tempat_kedudukan,
      personal_area: p.personal_area || p.unit || prev.personal_area,
    }));
    setIsSearchNippModalOpen(false);
    setNippSearchQuery('');
  };

  const handleNippChange = (val) => {
    if (penerima.tipe_identitas === 'pegawai') {
      const found = allPegawai.find((p) => p.nipp && p.nipp.toLowerCase() === val.trim().toLowerCase());
      if (found) {
        setPenerima((prev) => ({
          ...prev,
          nipp: found.nipp,
          nama: found.nama,
          jabatan: found.jabatan,
          tempat_kedudukan: found.tempat_kedudukan,
          personal_area: found.personal_area || found.unit || prev.personal_area,
        }));
        return;
      }
    }
    updatePenerima('nipp', val);
  };

  const generateRandomPassword = (idx) => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    const arr = new Uint32Array(12);
    crypto.getRandomValues(arr);
    const pwd = Array.from(arr, (n) => chars[n % chars.length]).join('');
    setAccounts((prev) => prev.map((a, i) => (i === idx ? { ...a, password: pwd, show_password: true } : a)));
  };

  const newAccountRow = (nama = '') => ({
    id: Date.now() + Math.floor(Math.random() * 1000),
    nama_aplikasi: nama,
    username: '',
    password: '',
    show_password: false,
  });

  const handleAddAccount = () => setAccounts((prev) => [...prev, newAccountRow()]);

  const handleRemoveAccount = (index) => {
    if (accounts.length <= 1) {
      setErrorMessage('Minimal harus ada 1 akun user aplikasi yang diserahterimakan.');
      return;
    }
    setAccounts((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAccountChange = (index, field, value) =>
    setAccounts((prev) => prev.map((a, i) => (i === index ? { ...a, [field]: value } : a)));

  const handleApplyPreset = (preset) => {
    setAccounts((prev) => {
      const last = prev[prev.length - 1];
      if (last && !last.nama_aplikasi) {
        return prev.map((a, i) => (i === prev.length - 1 ? { ...a, nama_aplikasi: preset } : a));
      }
      return [...prev, newAccountRow(preset)];
    });
  };

  // ---------- PRATINJAU PDF ----------
  const handleOpenPreviewPdf = async () => {
    setIsPreviewOpen(true);
    setIsLoadingPreviewPdf(true);
    setPreviewPdfError(null);
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setPreviewPdfBlobUrl(null);


    try {
      const payload = {
        type: 'ho02',
        template: 'manual',
        data: {
          ...docMeta,
          penyerah,
          penerima,
          metode_ttd: metodeTtd,
          keperluan,
          catatan,
          masa_aktif_mulai: masaAktif.mulai,
          masa_aktif_sampai: masaAktif.sampai || masaAktif.selesai,
          masa_aktif: {
            mulai: masaAktif.mulai,
            sampai: masaAktif.sampai || masaAktif.selesai,
            selesai: masaAktif.selesai || masaAktif.sampai,
          },
        },
        items: accounts.map((acc) => ({
          nama_aplikasi: acc.nama_aplikasi,
          username: acc.username,
          password: acc.password || null,
        })),
      };
      const blob = await api.previewPdf(payload);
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
    setIsPreviewOpen(false);
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setPreviewPdfBlobUrl(null);
  };

  // ---------- VALIDASI & SUBMIT ----------
  const validateForm = (asDraft) => {
    if (!penerima.nama.trim()) return 'Harap isi Nama Pihak Penerima (Kepada).';
    if (!penerima.nipp.trim()) return 'Harap isi NIPP atau No Identitas Pihak Penerima.';
    if (!penerima.tempat_kedudukan.trim()) return 'Harap isi Tempat Kedudukan Pihak Penerima.';
    if (accounts.some((a) => !a.nama_aplikasi.trim() || !a.username.trim()))
      return 'Pastikan semua baris akun memiliki Nama Aplikasi dan Username.';
    if (masaAktif.selesai && masaAktif.mulai > masaAktif.selesai)
      return 'Tanggal kedaluwarsa tidak boleh lebih awal dari tanggal mulai.';

    if (!asDraft) {
      if (!penyerah.nama.trim() || !penyerah.nipp.trim()) return 'Nama dan NIPP Pihak Penyerah wajib diisi.';
      if (!keperluan.trim()) return 'Keperluan akses aplikasi wajib diisi.';
      if (accounts.some((a) => !a.password.trim())) return 'Password sementara wajib diisi untuk semua akun.';
    }
    return null;
  };

  const buildPayload = (asDraft) => {
    const penerimaData = {
      ...penerima,
      nipp_identitas: penerima.nipp_identitas || penerima.nipp,
      nipp: penerima.nipp || penerima.nipp_identitas,
      jabatan_instansi: penerima.jabatan_instansi || penerima.jabatan,
      jabatan: penerima.jabatan || penerima.jabatan_instansi,
    };
    const items = accounts.map((a) => ({
      nama_aplikasi: a.nama_aplikasi,
      username: a.username,
      password: a.password,
    }));
    return {
      type: 'ho02',
      ...(mergedParentIds.length > 0 ? { parent_id: Number(mergedParentIds[0]), parent_ids: mergedParentIds.map(Number) } : {}),
      title: `BAST User Aplikasi - ${penerima.nama}`,
      status: asDraft ? 'draft' : 'pending',
      submit: !asDraft,
      approver_nip: penerima.nipp || penerima.nipp_identitas,
      items,
      data: {
        ...(mergedParentIds.length > 0 ? { merged_parent_ids: mergedParentIds.map(Number), merged_references: mergedParentDocs.map((d) => d.number), is_berita_acara: true } : {}),
        no_dokumen: docMeta.no_dokumen,
        tanggal_terbit: docMeta.tanggal_terbit,
        versi: docMeta.versi,
        ref_number: docMeta.no_ref,
        tanggal_ref: docMeta.tanggal_ref,
        business_area: docMeta.business_area,
        hari_pelaksanaan: docMeta.hari_pelaksanaan,
        tanggal_pelaksanaan: docMeta.tanggal_pelaksanaan,
        penyerah,
        penerima: penerimaData,
        metode_ttd: metodeTtd,
        keperluan,
        catatan,
        masa_aktif_mulai: masaAktif.mulai,
        masa_aktif_sampai: masaAktif.sampai || masaAktif.selesai,
        masa_aktif_selesai: masaAktif.selesai || masaAktif.sampai,
        masa_aktif: {
          mulai: masaAktif.mulai,
          sampai: masaAktif.sampai || masaAktif.selesai,
          selesai: masaAktif.selesai || masaAktif.sampai,
        },
        submitted_at: new Date().toISOString(),
        is_signed_penyerah: false,
      },
    };
  };

  const handleSubmitForm = async (asDraft = false) => {
    const validationError = validateForm(asDraft);
    if (validationError) {
      setErrorMessage(validationError);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setErrorMessage(null);
    if (asDraft) setIsSavingDraft(true);
    else setIsSubmitting(true);

    try {
      const payload = buildPayload(asDraft);

      if (isEditMode && id) {
        if (docStatus === 'rejected' && !asDraft) {
          await api.reviseDocument(id, {
            data: payload.data,
            items: payload.items,
            catatan_revisi: 'Telah diperbaiki dan diajukan ulang melalui form BAST User Aplikasi (HO-02)',
          });
          showToast('Revisi BAST User Aplikasi berhasil dikirim ulang ke Verifikator 1.');
        } else {
          await api.updateDocument(id, payload);
          if (!asDraft) await api.submitDocument(id).catch(() => null);
          showToast(
            asDraft
              ? 'Perubahan draf BAST User Aplikasi berhasil disimpan.'
              : 'BAST User Aplikasi berhasil diperbarui dan diajukan.'
          );
        }
      } else {
        await api.createDocument(payload);
        showToast(
          asDraft
            ? 'Draf BAST User Aplikasi berhasil disimpan.'
            : 'BAST User Aplikasi berhasil disahkan dan dikirim ke pihak penerima.'
        );
      }
      setTimeout(() => navigate('/bast-aplikasi'), 1200);
    } catch (err) {
      console.error('Submit BAST User error:', err);
      const detailError = err.errors
        ? Object.values(err.errors).flat().join(' | ')
        : err.message || 'Gagal menyimpan dokumen BAST.';
      setErrorMessage(detailError);
    } finally {
      setIsSavingDraft(false);
      setIsSubmitting(false);
    }
  };

  // ---------- RENDER ----------
  if (isLoading) {
    return (
      <div className="w-full max-w-[1050px] mx-auto py-24 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-[#f05a22]" />
        <span className="text-sm font-semibold">Memuat formulir BAST User Aplikasi...</span>
      </div>
    );
  }

  const metaRows = [
    ['Nomor', 'no_dokumen', 'font-mono'],
    ['Tanggal Terbit', 'tanggal_terbit', ''],
    ['Status Revisi', 'versi', ''],
    ['Halaman', 'halaman', ''],
  ];

  return (
    <div className="w-full max-w-[1050px] mx-auto pb-12">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 p-4 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl shadow-lg flex items-center gap-3 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Page Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            {isRevisionMode && (
              <span className="px-2.5 py-0.5 bg-rose-100 text-rose-800 border border-rose-200 rounded-md text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                Formulir Revisi BAST Ditolak
              </span>
            )}
          </div>
          <h1 className="text-3xl font-extrabold text-[#0b2046] tracking-tight mb-1">
            {isRevisionMode
              ? 'Formulir Revisi BAST User Aplikasi'
              : isEditMode
                ? 'Edit Formulir BAST User Aplikasi'
                : 'Formulir BAST User Aplikasi'}
          </h1>
          <p className="text-sm text-slate-500">
            Formulir Berita Acara Serah Terima Hak Akses dan Kredensial User Aplikasi Sistem Informasi PT Kereta Api Indonesia (Persero).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <DocumentImportActions
            type="ho02"
            mode="form"
            onImportedPreview={({ data: importedData, items: importedItems }) => {
              if (importedData && typeof importedData === 'object') {
                setDocMeta((prev) => ({
                  ...prev,
                  no_ref: importedData.ref_number || importedData.no_ref || prev.no_ref,
                  tanggal_ref: importedData.tanggal_ref || prev.tanggal_ref,
                  business_area: importedData.business_area || prev.business_area,
                }));
                if (importedData.penyerah) setPenyerah((prev) => ({ ...prev, ...importedData.penyerah }));
                if (importedData.penerima) setPenerima((prev) => ({ ...prev, ...importedData.penerima }));
                if (importedData.keperluan) setKeperluan(importedData.keperluan);
              }
              if (Array.isArray(importedItems) && importedItems.length > 0) {
                setAccounts(
                  importedItems.map((it, idx) => ({
                    id: idx + 1,
                    nama_aplikasi: it.nama_aplikasi || it.aplikasi || '',
                    username: it.username || '',
                    password: it.password || '',
                    show_password: false,
                  }))
                );
              }
            }}
            onDraftCreated={(doc) => {
              if (doc?.id) navigate(`/bast-aplikasi/${doc.id}/edit`);
            }}
          />
          <button
            type="button"
            onClick={() => setIsMergeModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#EE7623] border border-orange-200 text-xs font-bold shadow-2xs transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4 text-[#EE7623]" />
            <span>Gabungkan Permohonan (Multi-Select)</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenPreviewPdf()}
            className="px-4 py-2 border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-sky-600" />
            Pratinjau PDF
          </button>
          <button
            type="button"
            onClick={() => navigate('/bast-aplikasi')}
            className="px-4 py-2 border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-lg text-xs font-semibold transition-colors"
          >
            ← Kembali ke Daftar
          </button>
        </div>
      </div>

      {/* Info Banner */}
      <div
        className={`border rounded-xl p-4 flex flex-col md:flex-row md:items-center gap-4 mb-6 shadow-xs ${
          isRevisionMode ? 'bg-rose-50/70 border-rose-200' : 'bg-[#f4f7fa] border-[#e2e8f0]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span className={`w-2.5 h-2.5 rounded-full animate-pulse ${isRevisionMode ? 'bg-rose-600' : 'bg-orange-600'}`}></span>
          <span className="text-sm font-bold text-[#0b2046]">
            Mode Aktif:{' '}
            {isRevisionMode
              ? 'Formulir Revisi BAST User Aplikasi [HO - 02]'
              : isEditMode
                ? 'Sunting Draf BAST User Aplikasi [HO - 02]'
                : 'Formulir BAST User Aplikasi [HO - 02]'}
          </span>
        </div>
        <div
          className={`px-2.5 py-1 text-xs font-extrabold rounded tracking-wide w-fit ${
            isRevisionMode ? 'bg-rose-600 text-white' : 'bg-blue-100 text-[#0b2046]'
          }`}
        >
          {isRevisionMode ? 'MODE REVISI' : isEditMode ? 'MODE SUNTING DRAF' : 'PENYERAHAN KREDENSIAL'}
        </div>
        <div className="md:ml-auto flex items-center gap-2 text-xs text-slate-600">
          <Info className="w-4 h-4 text-[#f05a22] shrink-0" />
          <span>
            Setelah diterbitkan, cetak dokumen dan tanda tangani secara basah oleh kedua pihak.
          </span>
        </div>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center justify-between gap-3 text-sm animate-in fade-in">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span className="font-medium">{errorMessage}</span>
          </div>
          <button type="button" onClick={() => setErrorMessage(null)} aria-label="Tutup pesan" className="text-rose-700 hover:text-rose-950">
            ✕
          </button>
        </div>
      )}

      {/* Multi-Permohonan Merged Badge */}
      {mergedParentDocs.length > 0 && (
        <div className="p-3.5 bg-blue-50/90 border border-blue-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#003580] text-white text-[10px] font-bold uppercase">
              {mergedParentDocs.length > 1
                ? `Gabungan ${mergedParentDocs.length} Permohonan User Aplikasi`
                : 'Terhubung ke Permohonan User Aplikasi'}
            </span>
            {mergedParentDocs.map((pDoc, i) => (
              <span
                key={pDoc.id || i}
                className="px-2 py-0.5 bg-white border border-blue-200 rounded font-mono font-bold text-[#003580] text-[11px]"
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

      {/* === SHEET KERTAS FORMULIR RESMI KAI (FR.SM/TI/011.002) === */}
      <div className="w-full bg-white border border-slate-300 shadow-md p-6 sm:p-10 font-sans text-slate-900 rounded-none md:rounded-lg">
        {/* 1. KOP DOKUMEN RESMI KAI (4-ROW GRID SESUAI FR.SM/TI/011.002/10-2020) */}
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
                    value={docMeta.no_dokumen}
                    onChange={(e) => updateMeta('no_dokumen', e.target.value)}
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
                    value={docMeta.tanggal_terbit}
                    onChange={(e) => updateMeta('tanggal_terbit', e.target.value)}
                    aria-label="Tanggal Terbit"
                    className="w-full bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-black text-[11px] px-0.5"
                  />
                </div>
              </td>
            </tr>
            <tr>
              <td rowSpan={2} className="border-r border-black p-2 text-center align-middle bg-white">
                <span className="inline-block border-2 border-red-600 text-red-600 font-extrabold text-xs px-4 py-1 tracking-wider uppercase">
                  RAHASIA
                </span>
              </td>
              <td rowSpan={2} className="border-r border-black p-2 text-center align-middle bg-white">
                <input
                  type="text"
                  value={docMeta.judul}
                  onChange={(e) => updateMeta('judul', e.target.value)}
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
                    value={docMeta.versi}
                    onChange={(e) => updateMeta('versi', e.target.value)}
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
                    value={docMeta.halaman}
                    onChange={(e) => updateMeta('halaman', e.target.value)}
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
                <td className="px-2 py-0.5">
                  <input
                    type="text"
                    value={docMeta.no_ref}
                    onChange={(e) => updateMeta('no_ref', e.target.value)}
                    placeholder="Otomatis (0001/MM/YYYY)"
                    className="w-full bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-black text-xs font-mono text-black"
                  />
                </td>
              </tr>
              <tr className="border-b border-black">
                <td className="px-2 py-1 font-medium whitespace-nowrap">Tanggal</td>
                <td className="px-1 py-1 text-center">:</td>
                <td className="px-2 py-0.5">
                  <input
                    type="date"
                    value={docMeta.tanggal_ref}
                    onChange={(e) => updateMeta('tanggal_ref', e.target.value)}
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
                    value={docMeta.business_area}
                    onChange={(e) => updateMeta('business_area', e.target.value)}
                    placeholder="B060"
                    className="w-full bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-black text-xs font-mono font-medium text-black"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Pembuka Hari & Tanggal */}
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-black">
          <span>Pada hari ini,</span>
          <input
            type="text"
            value={docMeta.hari_pelaksanaan}
            onChange={(e) => updateMeta('hari_pelaksanaan', e.target.value)}
            aria-label="Hari pelaksanaan"
            className="w-28 px-2 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium"
          />
          <span>tanggal</span>
          <input
            type="text"
            value={docMeta.tanggal_pelaksanaan}
            onChange={(e) => updateMeta('tanggal_pelaksanaan', e.target.value)}
            aria-label="Tanggal pelaksanaan"
            className="w-48 px-2 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium"
          />
        </div>

        {/* 3. IDENTITAS PIHAK PENYERAH */}
        <div className="my-4 text-xs text-black space-y-2.5 bg-white">
          <div className="font-bold">Yang bertanda tangan di bawah ini (Pihak Penyerah):</div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <span className="sm:col-span-2 font-semibold">Nama &amp; NIPP</span>
            <div className="sm:col-span-10 flex flex-wrap items-center gap-2">
              <span>:</span>
              <input
                type="text"
                value={penyerah.nama}
                onChange={(e) => updatePenyerah('nama', e.target.value)}
                placeholder="Nama Penyerah"
                className="w-48 px-2 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium"
              />
              <span>—</span>
              <input
                type="text"
                value={penyerah.nipp}
                onChange={(e) => updatePenyerah('nipp', e.target.value)}
                placeholder="NIPP"
                className="w-36 px-2 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-mono text-slate-700"
              />
            </div>

            <span className="sm:col-span-2 font-semibold">Jabatan</span>
            <div className="sm:col-span-10 flex items-center gap-2">
              <span>:</span>
              <input
                type="text"
                value={penyerah.jabatan}
                onChange={(e) => updatePenyerah('jabatan', e.target.value)}
                className="flex-1 max-w-md px-2 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium"
              />
            </div>

            <span className="sm:col-span-2 font-semibold">Tempat Kedudukan</span>
            <div className="sm:col-span-10 flex items-center gap-2">
              <span>:</span>
              <input
                type="text"
                value={penyerah.tempat_kedudukan}
                onChange={(e) => updatePenyerah('tempat_kedudukan', e.target.value)}
                className="flex-1 max-w-md px-2 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium"
              />
            </div>

            <span className="sm:col-span-2 font-semibold">Personal Area</span>
            <div className="sm:col-span-10 flex items-center gap-2">
              <span>:</span>
              <input
                type="text"
                value={penyerah.personal_area}
                onChange={(e) => updatePenyerah('personal_area', e.target.value)}
                className="flex-1 max-w-md px-2 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium"
              />
            </div>
          </div>

          <div className="pt-2 font-medium italic text-black font-serif">
            dengan ini menyerahkan user aplikasi sebagai berikut:
          </div>
        </div>

        {/* 4. TABEL USER APLIKASI */}
        <div className="overflow-x-auto my-2">
          <table className="w-full text-left text-xs border-collapse border border-black">
            <thead className="bg-slate-200 text-black font-bold border-b border-black text-center text-xs">
              <tr>
                <th className="w-10 border border-black p-2 align-middle">NO</th>
                <th className="border border-black p-2 align-middle min-w-[220px]">
                  <div>NAMA APLIKASI</div>
                  <div className="text-[10px] font-normal italic normal-case text-slate-700">(aplikasi yang diberikan hak akses)</div>
                </th>
                <th className="w-52 border border-black p-2 align-middle">
                  <div>USERNAME</div>
                  <div className="text-[10px] font-normal italic normal-case text-slate-700">(berisi ID pengguna aplikasi)</div>
                </th>
                <th className="w-64 border border-black p-2 align-middle">
                  <div>PASSWORD SEMENTARA</div>
                  <div className="text-[10px] font-normal italic normal-case text-slate-700">(wajib diganti saat login pertama)</div>
                </th>
                <th className="w-14 border border-black p-2 align-middle text-center">AKSI</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((acc, idx) => (
                <tr key={acc.id} className="hover:bg-slate-50/70">
                  <td className="border border-black p-2 text-center font-bold text-black align-middle">{idx + 1}</td>
                  <td className="border border-black p-2 align-middle">
                    <input
                      type="text"
                      value={acc.nama_aplikasi}
                      onChange={(e) => handleAccountChange(idx, 'nama_aplikasi', e.target.value)}
                      placeholder="Ketik nama aplikasi..."
                      className={`${boxInput} font-semibold`}
                    />
                  </td>
                  <td className="border border-black p-2 align-middle">
                    <input
                      type="text"
                      value={acc.username}
                      onChange={(e) => handleAccountChange(idx, 'username', e.target.value)}
                      placeholder="misal: wahyu.hidayat"
                      className={`${boxInput} font-mono font-bold`}
                    />
                  </td>
                  <td className="border border-black p-2 align-middle">
                    <div className="flex items-center gap-1.5">
                      <div className="relative flex-1">
                        <input
                          type={acc.show_password ? 'text' : 'password'}
                          value={acc.password}
                          onChange={(e) => handleAccountChange(idx, 'password', e.target.value)}
                          placeholder="Password awal"
                          autoComplete="new-password"
                          className={`${boxInput} pr-8 font-mono`}
                        />
                        <button
                          type="button"
                          onClick={() => handleAccountChange(idx, 'show_password', !acc.show_password)}
                          aria-label={acc.show_password ? 'Sembunyikan password' : 'Lihat password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-black cursor-pointer"
                        >
                          {acc.show_password ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => generateRandomPassword(idx)}
                        aria-label="Generate password kuat"
                        title="Generate Password Kuat"
                        className="p-1.5 rounded border border-slate-300 hover:bg-slate-100 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#f05a22]" />
                      </button>
                    </div>
                  </td>
                  <td className="border border-black p-2 text-center align-middle">
                    <button
                      type="button"
                      onClick={() => handleRemoveAccount(idx)}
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

        {/* Preset + tombol tambah baris */}
        <div className="flex flex-wrap items-start justify-between gap-3 mt-2">
          <div className="flex-1 min-w-[260px]">
            <span className="text-[10px] font-bold text-black uppercase tracking-wider block mb-1">
              Pilih cepat aplikasi standar KAI:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {KAI_APP_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="text-[10px] font-semibold bg-white border border-slate-400 text-black hover:border-[#f05a22] hover:text-[#f05a22] px-2 py-0.5 rounded transition-colors cursor-pointer"
                >
                  + {preset}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={handleAddAccount}
            className="px-4 py-1.5 bg-[#f05a22] hover:bg-[#d94a18] text-white font-bold text-xs rounded shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Tambah Baris
          </button>
        </div>

        <p className="mt-2 text-[11px] text-slate-500 italic">
          * Password yang diserahkan bersifat rahasia. Penerima diwajibkan mengubah password pada saat login pertama kali.
        </p>

        {/* 5. KEPADA (PIHAK PENERIMA) */}
        <div className="mt-6 text-xs text-black">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="font-bold">Kepada (Pihak Penerima):</div>
            {penerima.tipe_identitas === 'pegawai' && (
              <button
                type="button"
                onClick={() => setIsSearchNippModalOpen(true)}
                className="px-3 py-1.5 border border-slate-400 bg-blue-50 text-[#0b2046] hover:bg-blue-100 font-bold text-xs rounded shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-[#f05a22]" /> Cari berdasarkan NIPP
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] table-fixed border-collapse border border-black text-xs">
              <tbody>
                <tr className="bg-slate-200 text-center font-bold text-black">
                  <td className="border border-black p-2">NAMA LENGKAP PENERIMA *</td>
                  <td className="border border-black p-2">NIPP / NO IDENTITAS *</td>
                  <td className="border border-black p-2">JABATAN / INSTANSI</td>
                </tr>
                <tr className="align-top">
                  <td className="border border-black p-2">
                    <input
                      type="text"
                      value={penerima.nama}
                      onChange={(e) => updatePenerima('nama', e.target.value)}
                      placeholder="Nama lengkap penerima"
                      className={`${boxInput} font-semibold`}
                    />
                  </td>
                  <td className="border border-black p-2">
                    <div className="mb-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-700">
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="radio"
                          name="tipe_id"
                          checked={penerima.tipe_identitas === 'pegawai'}
                          onChange={() => updatePenerima('tipe_identitas', 'pegawai')}
                        />
                        NIPP (KAI)
                      </label>
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="radio"
                          name="tipe_id"
                          checked={penerima.tipe_identitas === 'eksternal'}
                          onChange={() => updatePenerima('tipe_identitas', 'eksternal')}
                        />
                        KTP / Paspor
                      </label>
                    </div>
                    <input
                      type="text"
                      list="penerima-user-nipp-suggestions"
                      value={penerima.nipp}
                      onChange={(e) => handleNippChange(e.target.value)}
                      placeholder={penerima.tipe_identitas === 'pegawai' ? 'Ketik NIPP...' : 'Nomor KTP / Paspor'}
                      className={`${boxInput} font-mono`}
                    />
                    {penerima.tipe_identitas === 'pegawai' && (
                      <datalist id="penerima-user-nipp-suggestions">
                        {allPegawai.slice(0, 200).map((p) => (
                          <option key={p.id || p.nipp} value={p.nipp}>
                            {p.nama} - {p.jabatan}
                          </option>
                        ))}
                      </datalist>
                    )}
                    <p className="mt-1 text-[10px] text-slate-500">KTP untuk WNI atau Paspor untuk WNA</p>
                  </td>
                  <td className="border border-black p-2">
                    <input
                      type="text"
                      value={penerima.jabatan}
                      onChange={(e) => updatePenerima('jabatan', e.target.value)}
                      placeholder="Jabatan / Instansi"
                      className={boxInput}
                    />
                    <p className="mt-1 text-[10px] text-slate-500">NIPP dan jabatan diisi khusus pegawai KAI</p>
                  </td>
                </tr>

                <tr className="bg-slate-200 text-center font-bold text-black">
                  <td className="border border-black p-2">TEMPAT KEDUDUKAN *</td>
                  <td className="border border-black p-2">PERSONAL AREA</td>
                  <td className="border border-black p-2">OWNER RESPONSIBLE</td>
                </tr>
                <tr className="align-top">
                  <td className="border border-black p-2">
                    <input
                      type="text"
                      value={penerima.tempat_kedudukan}
                      onChange={(e) => updatePenerima('tempat_kedudukan', e.target.value)}
                      placeholder="Misal: Daop 6 Yogyakarta"
                      className={boxInput}
                    />
                  </td>
                  <td className="border border-black p-2">
                    <input
                      type="text"
                      value={penerima.personal_area}
                      onChange={(e) => updatePenerima('personal_area', e.target.value)}
                      placeholder="Misal: PA-0600"
                      className={boxInput}
                    />
                  </td>
                  <td className="border border-black p-2">
                    <input
                      type="text"
                      value={penerima.owner_responsible}
                      onChange={(e) => updatePenerima('owner_responsible', e.target.value)}
                      className={boxInput}
                    />
                    <p className="mt-1 text-[10px] text-slate-500">Pemilik proses bisnis aplikasi yang bertanggung jawab</p>
                  </td>
                </tr>

                <tr className="bg-slate-200 text-center font-bold text-black">
                  <td colSpan={3} className="border border-black p-2">
                    CUSTODIAN (WALI SISTEM / PENGELOLA TI)
                  </td>
                </tr>
                <tr>
                  <td colSpan={3} className="border border-black p-2">
                    <input
                      type="text"
                      value={penerima.custodian}
                      onChange={(e) => updatePenerima('custodian', e.target.value)}
                      placeholder="Misal: Unit TI Daop 6 Yogyakarta"
                      className={boxInput}
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* 6. KEPERLUAN & MASA AKTIF */}
        <div className="mt-6 border border-black p-3.5 text-xs text-black space-y-3 bg-white">
          <div>
            <div className="font-bold mb-1">Keperluan :</div>
            <textarea
              rows={3}
              value={keperluan}
              onChange={(e) => setKeperluan(e.target.value)}
              placeholder="Jelaskan tujuan pemberian user aplikasi..."
              className="w-full p-2 bg-white border border-slate-200 rounded text-xs text-black focus:outline-none focus:border-black resize-none"
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
            <span className="w-28 font-semibold">Masa Aktif User</span>
            <span className="hidden sm:inline font-semibold">:</span>
            <div className="flex-1 flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={masaAktif.mulai}
                onChange={(e) => setMasaAktif((prev) => ({ ...prev, mulai: e.target.value }))}
                aria-label="Masa aktif mulai"
                className="px-2 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium"
              />
              <span>s/d</span>
              <input
                type="date"
                value={masaAktif.selesai}
                min={masaAktif.mulai}
                onChange={(e) => setMasaAktif((prev) => ({ ...prev, selesai: e.target.value, sampai: e.target.value }))}
                aria-label="Masa aktif sampai (kedaluwarsa)"
                className="px-2 py-0.5 border-b border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium"
              />
            </div>
          </div>
        </div>

        {/* 7. KETENTUAN */}
        <div className="mt-4 text-xs text-black">
          <div className="font-bold mb-1">Ketentuan & Tanggung Jawab Pemegang User Aplikasi:</div>
          <ol className="list-decimal list-outside pl-5 space-y-1.5 text-[11px] leading-relaxed text-black">
            <li>
              Untuk dipergunakan sebagai alat kerja mengakses aplikasi sesuai dengan tugas dan tanggung jawabnya. Pemegang user aplikasi bertanggung jawab penuh terhadap semua transaksi yang dilakukannya dan tidak memberitahukan kepada orang lain <em>username</em> dan <em>password</em> aplikasi yang dimiliki.
            </li>
            <li>
              <em>Username</em> akan otomatis dinonaktifkan setelah masa aktif user berakhir. PT Kereta Api Indonesia (Persero) berhak mencabut hak penggunaan aplikasi secara sepihak jika terjadi penyalahgunaan user aplikasi.
            </li>
            <li>
              Apabila dikemudian hari terbukti Pemegang user aplikasi melakukan pelanggaran, maka Pemegang user aplikasi bersedia menerima sanksi dari PT Kereta Api Indonesia (Persero) dan/atau pihak lain yang berwenang sesuai ketentuan perundang-undangan yang berlaku.
            </li>
          </ol>
        </div>

        <div className="my-2 mt-4 text-xs italic text-slate-500 font-serif">-- End of File --</div>
        <div className="my-2 text-xs italic text-black font-serif">Demikian berita acara serah terima ini dibuat dengan sebenarnya.</div>

        {/* 8. CATATAN & PENGESAHAN */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 my-6 pt-2">
          {/* Kiri: Catatan */}
          <div className="md:col-span-5 flex flex-col gap-4">
            <div className="border border-black p-3.5 text-xs flex flex-col bg-white">
              <div className="font-bold text-black mb-1">Catatan :</div>
              <textarea
                rows={4}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Tuliskan catatan tambahan..."
                className="w-full flex-1 p-1 bg-white border-0 text-xs text-black focus:outline-none resize-none"
              />
            </div>
          </div>

          {/* Kanan: blok tanda tangan 2 pihak */}
          <div className="md:col-span-7 flex flex-col text-xs text-black bg-white">
            <div className="flex items-center justify-center gap-1 font-medium text-xs mb-1">
              <input
                type="text"
                value={docMeta.kota_pengesahan}
                onChange={(e) => updateMeta('kota_pengesahan', e.target.value)}
                aria-label="Kota pengesahan"
                className="w-24 text-right px-1 py-0.5 border-b border-transparent hover:border-slate-300 focus:border-black focus:outline-none bg-transparent"
                placeholder="Kota"
              />
              <span>,</span>
              <input
                type="text"
                value={docMeta.tanggal_pelaksanaan}
                onChange={(e) => updateMeta('tanggal_pelaksanaan', e.target.value)}
                aria-label="Tanggal pengesahan"
                className="w-40 px-1 py-0.5 border-b border-transparent hover:border-slate-300 focus:border-black focus:outline-none bg-transparent font-medium"
                placeholder="Tanggal"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="flex flex-col items-center text-center">
                <div className="font-bold text-[11px] text-black">Yang Menyerahkan,</div>
                <div className="text-[10px] text-slate-600">(Pihak I)</div>
                <div className="h-24" />
                <div className="w-full max-w-[230px] border-t border-slate-400 pt-1.5 text-[10px] leading-tight">
                  <div className="font-bold text-black">{penyerah.nama || 'Nama Penyerah'}</div>
                  <div className="text-slate-700">{penyerah.jabatan || '-'}</div>
                  <div className="text-slate-700">NIPP: {penyerah.nipp || '-'}</div>
                </div>
              </div>
              <div className="flex flex-col items-center text-center">
                <div className="font-bold text-[11px] text-black">Yang Menerima,</div>
                <div className="text-[10px] text-slate-600">(Pihak II)</div>
                <div className="relative h-24 w-full flex items-center justify-center">
                  <div className="w-20 h-11 border border-dashed border-slate-500 flex items-center justify-center text-center text-[10px] text-slate-700 leading-tight">
                    Materai<br />Rp. 6.000
                  </div>
                </div>
                <div className="w-full max-w-[230px] border-t border-slate-400 pt-1.5 text-[10px] leading-tight">
                  <div className="font-bold text-black">{penerima.nama || 'Nama Penerima'}</div>
                  <div className="text-slate-700">{penerima.jabatan || '-'}</div>
                  <div className="text-slate-700">NIPP / No Identitas : {penerima.nipp || '-'}</div>
                </div>
              </div>
            </div>

            <div className="pt-3 text-[10px] font-bold italic text-black leading-snug">
              <div>*Nipp &amp; Jabatan diisi khusus untuk pegawai PT. Kereta Api Indonesia (Persero)</div>
              <div>*No Identitas = No KTP (untuk WNI) atau No Paspor (WNA)</div>
            </div>

            <p className="pt-4 text-[11px] text-slate-600 leading-snug flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#f05a22] shrink-0 mt-0.5" />
              <span>Tanda tangan dibubuhkan secara basah pada dokumen cetak. Gunakan tombol <strong>Pratinjau</strong> untuk mengunduh PDF yang siap dicetak.</span>
            </p>
          </div>
        </div>

        {/* 9. TOMBOL AKSI */}
        <div className="flex flex-wrap justify-end items-center gap-3 mt-8 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => navigate('/bast-aplikasi')}
            className="px-6 py-2 bg-[#e03131] hover:bg-[#c92a2a] text-white font-bold text-xs rounded-md shadow-xs transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => handleOpenPreviewPdf()}
            className="px-5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-md shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-sky-600" /> Pratinjau
          </button>
          <button
            type="button"
            disabled={isSubmitting || isSavingDraft}
            onClick={() => handleSubmitForm(true)}
            className="px-5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSavingDraft ? 'Menyimpan...' : 'Simpan Draf'}
          </button>
          <button
            type="button"
            disabled={isSubmitting || isSavingDraft}
            onClick={() => handleSubmitForm(false)}
            className="px-6 py-2 bg-[#2b8a3e] hover:bg-[#237032] text-white font-bold text-xs rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSubmitting
              ? 'Memproses...'
              : isRevisionMode
                ? 'Perbarui & Kirim Ulang'
                : isEditMode
                  ? 'Perbarui & Terbitkan'
                  : 'Terbitkan BAST'}
          </button>
        </div>
      </div>

      {/* MODAL PRATINJAU PDF */}
      {isPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl max-w-5xl w-full overflow-hidden border border-slate-200 flex flex-col h-[90vh]">
            <div className="bg-[#0b2046] text-white p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-sky-400" />
                <div>
                  <h3 className="font-bold text-sm">Pratinjau PDF Formulir BAST User Aplikasi (HO-02)</h3>
                  <p className="text-[11px] text-slate-300">Format standar resmi KAI langsung dari template DomPDF backend</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {previewPdfBlobUrl && (
                  <a
                    href={previewPdfBlobUrl}
                    download="BAST-User-Aplikasi.pdf"
                    className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleClosePreviewPdf}
                  aria-label="Tutup pratinjau"
                  className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 p-2 sm:p-4 overflow-hidden flex items-center justify-center">
              {isLoadingPreviewPdf ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 text-slate-500">
                  <Loader2 className="w-8 h-8 text-[#EE7623] animate-spin" />
                  <p className="text-xs font-medium">
                    Menghasilkan pratinjau dokumen...
                  </p>
                </div>
              ) : previewPdfError ? (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 p-6 rounded-xl max-w-md text-center space-y-2">
                  <p className="text-sm font-semibold">Gagal memuat pratinjau PDF</p>
                  <p className="text-xs text-rose-600">{previewPdfError}</p>
                  <button
                    type="button"
                    onClick={() => handleOpenPreviewPdf()}
                    className="mt-2 px-3 py-1.5 text-xs font-medium bg-rose-600 text-white rounded-lg hover:bg-rose-700"
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : previewPdfBlobUrl ? (
                <iframe
                  src={previewPdfBlobUrl}
                  title="Pratinjau PDF BAST User Aplikasi"
                  className="w-full h-full rounded-lg border border-slate-300 shadow-sm bg-white"
                />
              ) : null}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-between items-center gap-2 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Template aktif:{' '}
                <strong className="text-slate-800">
                  ho02.blade.php (Arsip Digital Elektronik)
                </strong>
              </span>
              <button
                type="button"
                onClick={handleClosePreviewPdf}
                className="px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Tutup Pratinjau
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CARI PENERIMA BERDASARKAN NIPP */}
      {isSearchNippModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="bg-[#0b2046] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Search className="w-5 h-5 text-emerald-400" />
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
                className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#003580]"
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
                    className="p-3 rounded-lg border border-slate-200/80 hover:border-blue-300 hover:bg-blue-50/50 cursor-pointer flex items-center justify-between transition-colors group"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-[#003580]">{p.nama}</div>
                      <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                        NIPP: <span className="font-mono font-bold text-slate-700">{p.nipp}</span> • {p.jabatan}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{p.tempat_kedudukan}</div>
                    </div>
                    <span className="text-[11px] bg-blue-100 group-hover:bg-[#003580] text-[#003580] group-hover:text-white font-bold px-2.5 py-1 rounded-md transition-colors">
                      Pilih
                    </span>
                  </div>
                ))}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-200 text-right">
              <button
                type="button"
                onClick={() => setIsSearchNippModalOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GABUNGKAN BEBERAPA PERMOHONAN BAST USER APLIKASI */}
      <Dsp01PullModal
        isOpen={isMergeModalOpen}
        onClose={() => setIsMergeModalOpen(false)}
        targetType="ho02"
        sourceType="ho02"
        onSelectPrefill={handleMergePrefill}
        customTitle="Gabungkan Beberapa Permohonan User Aplikasi (HO-02)"
        customSubtitle="Pilih satu atau beberapa permohonan User Aplikasi yang telah disetujui untuk digabungkan ke dalam satu Berita Acara Serah Terima User Aplikasi."
      />
    </div>
  );
}
