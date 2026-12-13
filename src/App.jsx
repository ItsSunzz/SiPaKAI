import { useState, useEffect, useCallback } from 'react'
import { BrowserRouter, Routes, Route, Navigate, Outlet, useNavigate } from 'react-router-dom'
import MainLayout from './layouts/MainLayout'
import DashboardPage from './pages/DashboardPage'
import RegisterPage from './pages/RegisterPage'
import GuestBookPage from './pages/GuestBookPage'
import PemusnahanListPage from './pages/PemusnahanListPage'
import PemusnahanFormPage from './pages/PemusnahanFormPage'
import PenghapusanListPage from './pages/PenghapusanListPage'
import PenghapusanFormPage from './pages/PenghapusanFormPage'
import PenghapusanPreviewPage from './pages/PenghapusanPreviewPage'
import PemusnahanReviewPage from './pages/PemusnahanReviewPage'
import PengaturanPage from './pages/PengaturanPage'
import BastBarangListPage from './pages/BastBarangListPage'
import BastBarangFormPage from './pages/BastBarangFormPage'
import BastBarangPreviewPage from './pages/BastBarangPreviewPage'
import BastAplikasiListPage from './pages/BastAplikasiListPage'
import BastAplikasiFormPage from './pages/BastAplikasiFormPage'
import BastAplikasiPreviewPage from './pages/BastAplikasiPreviewPage'
import BaPemusnahanListPage from './pages/BaPemusnahanListPage'
import BaPemusnahanFormPage from './pages/BaPemusnahanFormPage'
import BaPemusnahanPreviewPage from './pages/BaPemusnahanPreviewPage'
import PenggunaPage from './pages/PenggunaPage'
import LogAktivitasPage from './pages/LogAktivitasPage'
import LaporanBukuTamuPage from './pages/LaporanBukuTamuPage'
import SatpamDashboardPage from './pages/SatpamDashboardPage'
import CheckoutTamuPage from './pages/CheckoutTamuPage'
import RiwayatKunjunganPage from './pages/RiwayatKunjunganPage'
import SatpamPengaturanPage from './pages/SatpamPengaturanPage'
import ReviewModal from './components/ReviewModal'
import DocumentCreateModal from './components/DocumentCreateModal'
import DocumentDetailModal from './components/DocumentDetailModal'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import Login from './components/Login'
import { api, extractDocumentsList, getToken, setToken } from './services/api'

const formatJabatan = (jabatan) => {
  if (!jabatan) return ''
  if (typeof jabatan === 'string') return jabatan
  if (typeof jabatan === 'object') return jabatan.nama || jabatan.name || jabatan.kode || ''
  return String(jabatan)
}

function SatpamOnly({ user }) {
  if (user?.role !== 'satpam') {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  )
}

function AppContent() {
  const navigate = useNavigate()

  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isAuthChecking, setIsAuthChecking] = useState(true)
  const [userProfile, setUserProfile] = useState(null)
  const [documents, setDocuments] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [selectedReviewDoc, setSelectedReviewDoc] = useState(null)
  const [selectedDetailDocId, setSelectedDetailDocId] = useState(null)
  const [createModuleType, setCreateModuleType] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [notification, setNotification] = useState(null)

  const showToast = (message) => {
    setNotification(message)
    setTimeout(() => {
      setNotification(null)
    }, 4000)
  }

  // Load documents for current active persona from backend
  const loadDocuments = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoading(true)
    try {
      let res = await api.getInbox().catch(() => null)
      let rawDocs = extractDocumentsList(res)
      if (rawDocs.length === 0) {
        res = await api.getDocuments().catch(() => null)
        rawDocs = extractDocumentsList(res)
      }
      if (rawDocs.length > 0) {
        const mapped = rawDocs.map((doc) => ({
          id: doc.id,
          number: doc.number,
          inventory_code: doc.data?.id_aset || doc.data?.no_inventaris || `ID-${doc.id}`,
          type: doc.type,
          category_label:
            doc.type === 'dsp01'
              ? 'Pemusnahan Aset TI (Scrap)'
              : doc.type === 'dsp02'
              ? 'Berita Acara Pemusnahan'
              : doc.type === 'dsp03'
              ? 'Penghapusan Switch Core'
              : doc.type === 'ho01'
              ? 'BAST Laptop Operasional'
              : 'BAST User Aplikasi',
          category_type: doc.type.startsWith('dsp') ? 'pemusnahan' : 'bast',
          requester_name: doc.requester?.name || doc.requester?.nama || 'Petugas TI',
          requester_unit: formatJabatan(doc.requester?.jabatan) || doc.requester?.unit_kerja || 'DAOP 1',
          date: new Date(doc.submitted_at || doc.created_at).toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          book_value: doc.data?.nilai_buku
            ? `Rp ${Number(doc.data.nilai_buku).toLocaleString('id-ID')}`
            : 'Rp 148.500.000',
          status: doc.status,
          status_label: 'Menunggu Disposisi',
        }))
        setDocuments(mapped)
      } else {
        setDocuments([])
      }
    } catch {
      setDocuments([])
    } finally {
      setIsLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    const initAuth = async () => {
      const token = getToken();
      if (token) {
        try {
          const res = await api.getMe();
          const uName = res.user.name || res.user.nama || 'Pengguna';
          setUserProfile({
            id: res.user.id,
            name: uName,
            nip: res.user.nip,
            roleLabel: formatJabatan(res.user.jabatan) || res.user.role || 'Staff',
            location: res.user.unit_kerja,
            role: res.user.role,
            has_signature: Boolean(res.user.has_signature || res.user.signature_path),
            signature_path: res.user.signature_path,
            avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(uName)}&background=0b2046&color=fff`,
          });
          setIsAuthenticated(true);
        } catch (err) {
          setToken(null);
          setIsAuthenticated(false);
        }
      } else {
        setIsAuthenticated(false);
      }
      setIsAuthChecking(false);
    };
    initAuth();

    const handleUnauthorized = () => {
      setToken(null);
      setIsAuthenticated(false);
      setUserProfile(null);
      navigate('/', { replace: true });
    };
    window.addEventListener('sipakai:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('sipakai:unauthorized', handleUnauthorized);
  }, [navigate]);

  useEffect(() => {
    if (isAuthenticated) {
      loadDocuments();
    }
  }, [isAuthenticated, loadDocuments]);

  const handleLoginSuccess = (user, token) => {
    const uName = user.name || user.nama || 'Pengguna';
    setUserProfile({
      id: user.id,
      name: uName,
      nip: user.nip,
      roleLabel: formatJabatan(user.jabatan) || user.role || 'Staff',
      location: user.unit_kerja,
      role: user.role,
      has_signature: Boolean(user.has_signature || user.signature_path),
      signature_path: user.signature_path,
      avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(uName)}&background=0b2046&color=fff`,
    });
    setIsAuthenticated(true)

    if (user.role === 'satpam') {
      navigate('/satpam/dashboard', { replace: true })
    } else {
      navigate('/dashboard', { replace: true })
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch (e) {}
    setIsAuthenticated(false);
    setUserProfile(null);
  };

  const handleOpenModule = (moduleId) => {
    setCreateModuleType(moduleId)
  }

  const handleDocumentCreated = (msg) => {
    setCreateModuleType(null)
    showToast(msg)
    loadDocuments()
    window.dispatchEvent(new Event('sipakai:notification_refresh'))
  }

  const handleReviewDocument = (doc) => {
    if (doc?.type === 'dsp03') {
      window.location.href = `/penghapusan/${doc.id}`;
      return;
    }
    if (doc?.type === 'dsp02') {
      window.location.href = `/berita-acara-pemusnahan/${doc.id}`;
      return;
    }
    if (doc?.type === 'ho02') {
      window.location.href = `/bast-aplikasi/${doc.id}`;
      return;
    }
    if (doc?.type === 'ho01' || doc?.category_type === 'bast') {
      window.location.href = `/bast-barang/${doc.id}`;
      return;
    }
    setSelectedReviewDoc(doc)
  }

  const handleViewDocument = (doc) => {
    if (doc?.type === 'dsp03') {
      window.location.href = `/penghapusan/${doc.id}`;
      return;
    }
    if (doc?.type === 'dsp02') {
      window.location.href = `/berita-acara-pemusnahan/${doc.id}`;
      return;
    }
    if (doc?.type === 'ho02') {
      window.location.href = `/bast-aplikasi/${doc.id}`;
      return;
    }
    if (doc?.type === 'ho01' || doc?.category_type === 'bast') {
      window.location.href = `/bast-barang/${doc.id}`;
      return;
    }
    setSelectedDetailDocId(doc.id)
  }

  const handleDocumentAction = async (docId, action, notes, nextApproverId) => {
    setIsSubmitting(true)
    try {
      const res = await api.actionDocument(docId, {
        action,
        notes,
        next_approver_id: nextApproverId,
      })
      setDocuments((prev) => prev.filter((d) => d.id !== docId))
      setSelectedReviewDoc(null)
      showToast(res.message || 'Tindakan pengesahan berhasil diproses dan dicatat.')
      loadDocuments()
      window.dispatchEvent(new Event('sipakai:notification_refresh'))
    } catch (err) {
      showToast(err.message || 'Terjadi kesalahan saat memproses')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center font-sans">
        <div className="w-10 h-10 border-4 border-[#0b2046]/20 border-t-[#0b2046] rounded-full animate-spin"></div>
        <p className="mt-4 text-xs font-semibold text-slate-500">Memeriksa sesi login KAI TI ASET...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route
          path="/"
          element={
            <Login
              onLoginSuccess={handleLoginSuccess}
              onGuestBook={() => navigate('/buku-tamu')}
              onRegister={() => navigate('/register')}
            />
          }
        />

        <Route
          path="/register"
          element={
            <RegisterPage onBackToLogin={() => navigate('/')} />
          }
        />

        <Route
          path="/forgot-password"
          element={
            <ForgotPasswordPage
              onBackToLogin={() => navigate('/')}
            />
          }
        />

        <Route
          path="/reset-password"
          element={
            <ResetPasswordPage
              onBackToLogin={() => navigate('/')}
            />
          }
        />

        <Route
          path="/buku-tamu/*"
          element={
            <GuestBookPage onBackToLogin={() => navigate('/')} />
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    )
  }

  return (
    <>
      {/* Toast Notification Alert */}
      {notification && (
        <div className="fixed top-4 right-4 z-50 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-semibold flex items-center justify-between shadow-lg animate-in fade-in">
          <span>{notification}</span>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-emerald-600 hover:text-emerald-900 ml-3"
          >
            ✕
          </button>
        </div>
      )}

      <Routes>
        <Route path="/" element={<MainLayout user={userProfile} onLogout={handleLogout} />}>

        {/* ROUTE KHUSUS SATPAM */}
        <Route path="satpam" element={<SatpamOnly user={userProfile} />}>
          <Route index element={<Navigate to="dashboard" replace />} />

          <Route
            path="dashboard"
            element={<SatpamDashboardPage user={userProfile} />}
          />

          <Route
            path="buku-tamu"
            element={<GuestBookPage onBackToLogin={() => navigate('/')} />}
          />

          <Route
            path="checkout-tamu"
            element={<CheckoutTamuPage />}
          />

          <Route
            path="riwayat-kunjungan"
            element={<RiwayatKunjunganPage />}
          />

          <Route
            path="pengaturan"
            element={<SatpamPengaturanPage user={userProfile} />}
          />
        </Route>

          <Route
            path="buku-tamu"
            element={<GuestBookPage onBackToLogin={() => navigate('/')} />}
          />
          <Route path="dashboard" element={
            <DashboardPage
              user={userProfile}
              documents={documents}
              isLoading={isLoading}
              loadDocuments={loadDocuments}
              handleOpenModule={handleOpenModule}
              handleReviewDocument={handleReviewDocument}
              handleViewDocument={handleViewDocument}
            />
          } />
          <Route path="pemusnahan" element={
            <PemusnahanListPage 
              user={userProfile} 
              onReviewDocument={handleReviewDocument} 
              onViewDocument={handleViewDocument} 
            />
          } />
          <Route path="pemusnahan/:id/review" element={<PemusnahanReviewPage user={userProfile} />} />
          <Route path="pemusnahan/review/:id" element={<PemusnahanReviewPage user={userProfile} />} />
          <Route path="pemusnahan/:id" element={<PemusnahanReviewPage user={userProfile} />} />
          <Route path="pemusnahan/:id/edit" element={<PemusnahanFormPage user={userProfile} />} />
          <Route path="pemusnahan/:id/revisi" element={<PemusnahanFormPage user={userProfile} />} />
          <Route path="pemusnahan/create" element={<PemusnahanFormPage user={userProfile} />} />
          <Route path="pemusnahan/permohonan/create" element={<PemusnahanFormPage user={userProfile} />} />
          <Route path="pemusnahan/permohonan/:id/edit" element={<PemusnahanFormPage user={userProfile} />} />
          <Route path="pemusnahan/permohonan/:id/revisi" element={<PemusnahanFormPage user={userProfile} />} />
          <Route path="dsp01" element={<PemusnahanListPage user={userProfile} onReviewDocument={handleReviewDocument} onViewDocument={handleViewDocument} />} />
          <Route path="dsp01/create" element={<PemusnahanFormPage user={userProfile} />} />
          <Route path="dsp01/:id/edit" element={<PemusnahanFormPage user={userProfile} />} />
          <Route path="dsp01/:id/revisi" element={<PemusnahanFormPage user={userProfile} />} />
          <Route path="dsp01/:id" element={<PemusnahanReviewPage user={userProfile} />} />
          {/* Berita Acara Pemusnahan (DSP-02) */}
          <Route path="berita-acara-pemusnahan" element={<BaPemusnahanListPage user={userProfile} />} />
          <Route path="berita-acara-pemusnahan/create" element={<BaPemusnahanFormPage user={userProfile} />} />
          <Route path="berita-acara-pemusnahan/:id/edit" element={<BaPemusnahanFormPage user={userProfile} />} />
          <Route path="berita-acara-pemusnahan/:id/revisi" element={<BaPemusnahanFormPage user={userProfile} />} />
          <Route path="berita-acara-pemusnahan/:id" element={<BaPemusnahanPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="berita-acara-pemusnahan/:id/review" element={<BaPemusnahanPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          {/* Aliases for Berita Acara Pemusnahan */}
          <Route path="pemusnahan/berita-acara" element={<BaPemusnahanListPage user={userProfile} />} />
          <Route path="pemusnahan/berita-acara/create" element={<BaPemusnahanFormPage user={userProfile} />} />
          <Route path="pemusnahan/berita-acara/:id" element={<BaPemusnahanPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="dsp02" element={<BaPemusnahanListPage user={userProfile} />} />
          <Route path="dsp02/create" element={<BaPemusnahanFormPage user={userProfile} />} />
          <Route path="dsp02/:id/edit" element={<BaPemusnahanFormPage user={userProfile} />} />
          <Route path="dsp02/:id/revisi" element={<BaPemusnahanFormPage user={userProfile} />} />
          {/* Penghapusan Aset TI (DSP-03) */}
          <Route path="penghapusan" element={<PenghapusanListPage user={userProfile} />} />
          <Route path="penghapusan/create" element={<PenghapusanFormPage user={userProfile} />} />
          <Route path="penghapusan/:id/edit" element={<PenghapusanFormPage user={userProfile} />} />
          <Route path="penghapusan/:id/revisi" element={<PenghapusanFormPage user={userProfile} />} />
          <Route path="penghapusan/:id" element={<PenghapusanPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="penghapusan/:id/review" element={<PenghapusanPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          {/* Aliases for Penghapusan Aset TI */}
          <Route path="dsp03" element={<PenghapusanListPage user={userProfile} />} />
          <Route path="dsp03/create" element={<PenghapusanFormPage user={userProfile} />} />
          <Route path="dsp03/:id/edit" element={<PenghapusanFormPage user={userProfile} />} />
          <Route path="dsp03/:id/revisi" element={<PenghapusanFormPage user={userProfile} />} />
          <Route path="dsp03/:id" element={<PenghapusanPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          
          {/* BAST Barang (HO-01) */}
          <Route path="bast-barang" element={<BastBarangListPage user={userProfile} />} />
          <Route path="bast-barang/create" element={<BastBarangFormPage user={userProfile} />} />
          <Route path="bast-barang/:id/edit" element={<BastBarangFormPage user={userProfile} />} />
          <Route path="bast-barang/:id/revisi" element={<BastBarangFormPage user={userProfile} />} />
          <Route path="bast-barang/:id" element={<BastBarangPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="bast-barang/:id/review" element={<BastBarangPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="bast/barang" element={<BastBarangListPage user={userProfile} />} />
          <Route path="bast/barang/create" element={<BastBarangFormPage user={userProfile} />} />
          <Route path="bast/barang/:id/edit" element={<BastBarangFormPage user={userProfile} />} />
          <Route path="bast/barang/:id/revisi" element={<BastBarangFormPage user={userProfile} />} />
          <Route path="bast/barang/:id" element={<BastBarangPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />

          {/* Alias pengetikan dengan spasi untuk BAST Barang */}
          <Route path="bast barang" element={<BastBarangListPage user={userProfile} />} />
          <Route path="bast%20barang" element={<BastBarangListPage user={userProfile} />} />
          <Route path="bast barang/create" element={<BastBarangFormPage user={userProfile} />} />
          <Route path="bast%20barang/create" element={<BastBarangFormPage user={userProfile} />} />
          <Route path="bast barang/:id" element={<BastBarangPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="bast%20barang/:id" element={<BastBarangPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />

          {/* BAST Aplikasi (HO-02) */}
          <Route path="bast-aplikasi" element={<BastAplikasiListPage user={userProfile} />} />
          <Route path="bast-aplikasi/create" element={<BastAplikasiFormPage user={userProfile} />} />
          <Route path="bast-aplikasi/:id/edit" element={<BastAplikasiFormPage user={userProfile} />} />
          <Route path="bast-aplikasi/:id/revisi" element={<BastAplikasiFormPage user={userProfile} />} />
          <Route path="bast-aplikasi/:id" element={<BastAplikasiPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="bast-aplikasi/:id/review" element={<BastAplikasiPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="bast/aplikasi" element={<BastAplikasiListPage user={userProfile} />} />
          <Route path="bast/aplikasi/create" element={<BastAplikasiFormPage user={userProfile} />} />
          <Route path="bast/aplikasi/:id/edit" element={<BastAplikasiFormPage user={userProfile} />} />
          <Route path="bast/aplikasi/:id/revisi" element={<BastAplikasiFormPage user={userProfile} />} />
          <Route path="bast/aplikasi/:id" element={<BastAplikasiPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="bast/aplikasi/:id/review" element={<BastAplikasiPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />

          {/* Alias pengetikan dengan spasi untuk BAST Aplikasi */}
          <Route path="bast aplikasi" element={<BastAplikasiListPage user={userProfile} />} />
          <Route path="bast%20aplikasi" element={<BastAplikasiListPage user={userProfile} />} />
          <Route path="bast aplikasi/create" element={<BastAplikasiFormPage user={userProfile} />} />
          <Route path="bast%20aplikasi/create" element={<BastAplikasiFormPage user={userProfile} />} />
          <Route path="bast aplikasi/:id" element={<BastAplikasiPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="bast%20aplikasi/:id" element={<BastAplikasiPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="bast aplikasi/:id/review" element={<BastAplikasiPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="bast%20aplikasi/:id/review" element={<BastAplikasiPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />

          <Route path="bast/:id" element={<BastBarangPreviewPage user={userProfile} onDocumentUpdated={loadDocuments} />} />
          <Route path="pengguna" element={<PenggunaPage user={userProfile} />} />
          <Route path="log-aktivitas" element={<LogAktivitasPage user={userProfile} />} />
          <Route path="laporan-buku-tamu" element={<LaporanBukuTamuPage user={userProfile} />} />
          <Route path="pengaturan" element={<PengaturanPage user={userProfile} onProfileUpdated={loadDocuments} />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* Legacy Modals for other modules */}
      {selectedReviewDoc && (
        <ReviewModal
          doc={selectedReviewDoc}
          onClose={() => setSelectedReviewDoc(null)}
          onAction={handleDocumentAction}
          isSubmitting={isSubmitting}
          user={userProfile}
        />
      )}

      {createModuleType && (
        <DocumentCreateModal
          type={createModuleType}
          currentUser={userProfile}
          onClose={() => setCreateModuleType(null)}
          onSuccess={handleDocumentCreated}
        />
      )}

      {selectedDetailDocId && (
        <DocumentDetailModal
          docId={selectedDetailDocId}
          onClose={() => setSelectedDetailDocId(null)}
          onReview={handleReviewDocument}
          user={userProfile}
        />
      )}
    </>
  )
}
