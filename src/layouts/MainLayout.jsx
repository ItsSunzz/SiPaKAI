import React, { useEffect, useRef } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import TopNavbar from '../components/TopNavbar';

export default function MainLayout({ user, onLogout }) {
  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef(null);

  // Saat pindah halaman, kembalikan scroll konten ke atas
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [location.pathname]);
  // Mapping paths to menu keys for the Sidebar
  const getActiveMenu = () => {
    // Menu khusus Satpam
    if (user?.role === 'satpam') {
      if (location.pathname.startsWith('/satpam/dashboard')) return 'beranda';
      if (location.pathname.startsWith('/satpam/buku-tamu')) return 'buku-tamu';
      if (location.pathname.startsWith('/satpam/checkout-tamu')) return 'checkout-tamu';
      if (location.pathname.startsWith('/satpam/riwayat-kunjungan')) return 'riwayat-kunjungan';
      if (location.pathname.startsWith('/satpam/pengaturan')) return 'pengaturan';
    }
    if (location.pathname.startsWith('/pengguna')) return 'pengguna';
    if (location.pathname.startsWith('/log-aktivitas')) return 'log-aktivitas';
    if (location.pathname.startsWith('/laporan-buku-tamu')) return 'laporan-buku-tamu';
    if (location.pathname.startsWith('/pengaturan')) return 'pengaturan';
    if (location.pathname.startsWith('/penghapusan')) return 'dsp03';
    if (
      location.pathname.startsWith('/berita-acara-pemusnahan') ||
      location.pathname.startsWith('/pemusnahan/berita-acara') ||
      location.pathname.startsWith('/dsp02')
    ) return 'dsp02';
    if (location.pathname.startsWith('/pemusnahan')) return 'dsp01';
    if (location.pathname.startsWith('/bast-barang') || location.pathname.startsWith('/bast/barang')) return 'ho01';
    if (location.pathname.startsWith('/bast-aplikasi') || location.pathname.startsWith('/bast/aplikasi')) return 'ho02';
    if (location.pathname.startsWith('/buku-tamu')) return 'buku-tamu';
    if (location.pathname.startsWith('/checkout-tamu')) return 'checkout-tamu';
    if (location.pathname.startsWith('/riwayat-kunjungan')) return 'riwayat-kunjungan';
    if (location.pathname === '/') return 'beranda';
    return '';
  };

  const handleSelectMenu = (menu) => {
    // Navigasi khusus Satpam
    if (user?.role === 'satpam') {
      if (menu === 'beranda') navigate('/satpam/dashboard');
      else if (menu === 'buku-tamu') navigate('/satpam/buku-tamu');
      else if (menu === 'checkout-tamu') navigate('/satpam/checkout-tamu');
      else if (menu === 'riwayat-kunjungan') navigate('/satpam/riwayat-kunjungan');
      else if (menu === 'pengaturan') navigate('/satpam/pengaturan');
      return;
    }

    if (menu === 'beranda') navigate('/');
    else if (menu === 'buku-tamu') navigate('/buku-tamu');
    else if (menu === 'checkout-tamu') navigate('/checkout-tamu');
    else if (menu === 'riwayat-kunjungan') navigate('/riwayat-kunjungan');
    else if (menu === 'dsp01') navigate('/pemusnahan');
    else if (menu === 'dsp02') navigate('/berita-acara-pemusnahan');
    else if (menu === 'dsp03') navigate('/penghapusan');
    else if (menu === 'ho01' || menu === 'bast-barang') navigate('/bast-barang');
    else if (menu === 'ho02' || menu === 'bast-aplikasi') navigate('/bast-aplikasi');
    else if (menu === 'pengaturan') navigate('/pengaturan');
    else if (menu === 'pengguna') navigate('/pengguna');
    else if (menu === 'log-aktivitas') navigate('/log-aktivitas');
    else if (menu === 'laporan-buku-tamu') navigate('/laporan-buku-tamu');
    else alert('Menu ini belum diimplementasikan di versi routing baru.');
  };

  return (
    // Seluruh aplikasi setinggi layar di desktop, tidak scroll di level ini
    <div className="min-h-screen md:h-screen md:overflow-hidden print:h-auto print:overflow-visible bg-slate-50 flex flex-col md:flex-row text-slate-800">
      <Sidebar
        activeMenu={getActiveMenu()}
        onSelectMenu={handleSelectMenu}
        onLogout={onLogout}
        currentRole={user?.role || 'user'}
      />
      {/* Kolom kanan: topbar tetap, hanya <main> yang scroll */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 md:h-screen max-w-full overflow-hidden print:h-auto print:overflow-visible">
        <TopNavbar
          currentRole={user?.role}
          onRoleChange={() => {}}
          user={user}
          onLogout={onLogout}
        />
        <main ref={mainRef} className="flex-1 min-h-0 overflow-y-auto p-6 lg:p-8 print:overflow-visible">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
