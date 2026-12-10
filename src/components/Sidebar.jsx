
import { useState } from 'react'
import {
  LayoutDashboard,
  FileText,
  ClipboardList,
  Trash2,
  Package,
  UserRound,
  User,
  History,
  BookUser,
  Settings,
  LogOut,
  BookOpen,
  ClipboardCheck,
  Menu,
  X,
} from 'lucide-react'

const PEMUSNAHAN_ITEMS = [
  { id: 'dsp01', label: 'Permohonan Pemusnahan', icon: FileText },
  { id: 'dsp02', label: 'Berita Acara Pemusnahan', icon: ClipboardList },
  { id: 'dsp03', label: 'Penghapusan Aset TI', icon: Trash2 },
]

const BAST_ITEMS = [
  { id: 'ho01', label: 'BAST Barang (HO-01)', icon: Package },
  { id: 'ho02', label: 'BAST User Aplikasi (HO-02)', icon: UserRound },
]

export default function Sidebar({
  activeMenu,
  onSelectMenu,
  onLogout,
  currentRole,
}) {
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  const activeKey = activeMenu ?? ''
  const isActive = (key) => activeKey === key

  const handleSelect = (menu) => {
    onSelectMenu(menu)
    setIsMobileOpen(false)
  }

  const navBtn = (active) =>
    [
      'w-full flex items-center gap-3 py-2.5 pr-3 rounded-lg',
      'text-sm font-medium text-left transition-all duration-150 group',
      'border-l-[3px] pl-[9px]',
      active
        ? 'border-[#f05a22] bg-white/[0.08] text-white'
        : 'border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white',
    ].join(' ')

  const navIcon = (active) =>
    `w-4 h-4 shrink-0 transition-colors ${active
      ? 'text-[#f05a22]'
      : 'text-slate-400 group-hover:text-slate-200'
    }`

  const sectionTitle =
    'text-[10px] uppercase font-bold text-slate-500 tracking-widest px-3 mb-2'

  const Leaf = ({ id, label, icon: Icon }) => {
    const active = isActive(id)

    return (
      <li>
        <button
          type="button"
          onClick={() => handleSelect(id)}
          aria-current={active ? 'page' : undefined}
          className={navBtn(active)}
        >
          <Icon className={navIcon(active)} />
          <span className="flex-1">{label}</span>
        </button>
      </li>
    )
  }

  return (
    <>
      {/* Mobile backdrop */}
      <div
        aria-hidden="true"
        onClick={() => setIsMobileOpen(false)}
        className={[
          'fixed inset-0 bg-black/50 z-40 md:hidden',
          'transition-opacity duration-300',
          isMobileOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none',
        ].join(' ')}
      />

      {/* Mobile open button */}
      <button
        type="button"
        aria-label="Buka navigasi"
        onClick={() => setIsMobileOpen(true)}
        className="fixed bottom-5 left-5 z-50 md:hidden print:hidden w-11 h-11 rounded-full shadow-lg bg-[#f05a22] hover:bg-[#d94e1a] text-white flex items-center justify-center transition-colors duration-150"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Sidebar */}
      <aside
        className={[
          'fixed inset-y-0 left-0 z-50',
          'md:sticky md:top-0 md:z-auto md:h-screen',
          'w-64 shrink-0 flex flex-col',
          'bg-[#0f2744] text-slate-300',
          'border-r border-white/[0.06]',
          'select-none print:hidden',
          'transition-transform duration-300 ease-in-out',
          isMobileOpen
            ? 'translate-x-0'
            : '-translate-x-full md:translate-x-0',
        ].join(' ')}
      >
        <div className="flex flex-col h-full overflow-y-auto">

          {/* Brand Header */}
          <div className="relative px-5 py-4 flex items-center gap-3.5 border-b border-white/[0.06] shrink-0">

            <button
              type="button"
              aria-label="Tutup navigasi"
              onClick={() => setIsMobileOpen(false)}
              className="absolute top-3 right-3 md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            
<div className="w-20 h-20 rounded-lg flex items-center justify-center p-1 shadow-sm shrink-0 overflow-hidden">
  <img
    src="/images/kai_logo.png"
    alt="Logo KAI"
    className="w-full h-full object-contain"
  />
</div>


            <div className="min-w-0">
              <h1 className="text-white text-lg font-bold tracking-tight leading-none">
                SIPAKAI
              </h1>
              <p className="text-[11px] text-slate-400 font-medium mt-1 truncate">
                Manajemen Aset TI
              </p>
            </div>
          </div>

          {/* Navigation */}
          <nav
            aria-label="Navigasi utama"
            className="flex-1 px-3 py-5 flex flex-col gap-6 min-h-0"
          >

            {/* Menu Satpam */}
            {currentRole === 'satpam' && (
              <section>
                <p className={sectionTitle}>Menu Utama</p>

                <ul className="space-y-0.5">
                  <Leaf id="beranda" label="Dashboard" icon={LayoutDashboard} />
                  <Leaf id="buku-tamu" label="Buku Tamu" icon={BookOpen} />
                  <Leaf id="checkout-tamu" label="Checkout Tamu" icon={ClipboardCheck} />
                  <Leaf id="riwayat-kunjungan" label="Riwayat Kunjungan" icon={History} />
                  <Leaf id="pengaturan" label="Pengaturan" icon={Settings} />
                </ul>
              </section>
            )}

            {/* Menu Pemusnahan */}
            {currentRole !== 'satpam' && (
              <section>
                <p className={sectionTitle}>
                  Pemusnahan & Penghapusan
                </p>

                <ul className="space-y-0.5">
                  {PEMUSNAHAN_ITEMS.map((item) => (
                    <Leaf
                      key={item.id}
                      id={item.id}
                      label={item.label}
                      icon={item.icon}
                    />
                  ))}
                </ul>
              </section>
            )}

            {/* Menu BAST */}
            {currentRole !== 'satpam' && (
              <section>
                <p className={sectionTitle}>Serah Terima (BAST)</p>

                <ul className="space-y-0.5">
                  {BAST_ITEMS.map((item) => (
                    <Leaf
                      key={item.id}
                      id={item.id}
                      label={item.label}
                      icon={item.icon}
                    />
                  ))}
                </ul>
              </section>
            )}

            {/* Menu Super Admin */}
            {currentRole === 'super_admin' && (
              <section>
                <p className={sectionTitle}>Manajemen Sistem</p>

                <ul className="space-y-0.5">
                  <Leaf id="pengguna" label="Manajemen Pengguna" icon={User} />
                  <Leaf id="laporan-buku-tamu" label="Laporan Buku Tamu" icon={BookUser} />
                  <Leaf id="log-aktivitas" label="Log Aktivitas" icon={History} />
                </ul>
              </section>
            )}

            {/* Pengaturan */}
            {currentRole !== 'satpam' && (
              <section>
                <p className={sectionTitle}>Utilitas</p>

                <ul className="space-y-0.5">
                  <Leaf id="pengaturan" label="Pengaturan" icon={Settings} />
                </ul>
              </section>
            )}

          </nav>

          {/* Footer */}
          <div className="px-4 py-3 border-t border-white/[0.06] shrink-0">

            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-rose-400 hover:bg-rose-500/[0.08] transition-all duration-150"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Keluar Sistem</span>
            </button>

            <div className="mt-2.5 pt-2.5 flex items-center justify-between text-[10px] text-slate-600 border-t border-white/[0.04]">
              <span>v2.4.0-daop</span>
              <span>KAI TI © 2024</span>
            </div>

          </div>
        </div>
      </aside>
    </>
  )
}
