import { LogOut, Moon, Sun } from 'lucide-react'
import NotificationDropdown from './NotificationDropdown'
import { useTheme } from '../context/ThemeContext'

export default function TopNavbar({ currentRole, onLogout, user }) {
  const { isDark, toggleTheme } = useTheme()

  return (
    <header className="bg-white border-b border-slate-200 px-8 py-3.5 flex items-center justify-between sticky top-0 z-30 shrink-0 transition-colors duration-200">
      {/* Title & Central Badge */}
      <div className="flex items-center gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Dashboard IT Asset
            </h2>
            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded">
              CENTRAL
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Portal Manajemen Aset & Fasilitas TI
          </p>
        </div>
      </div>

      {/* Right User Bar */}
      <div className="flex items-center gap-4">
        {/* Theme Mode Toggle Switch (Light / Dark) */}
        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          onClick={toggleTheme}
          aria-label={isDark ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'}
          title={isDark ? 'Mode Gelap aktif — klik untuk Mode Terang' : 'Mode Terang aktif — klik untuk Mode Gelap'}
          className={`relative inline-flex h-8 w-14 items-center rounded-full border p-1 transition-colors duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#f05a22]/40 ${
            isDark
              ? 'bg-[#0b2046] border-slate-600'
              : 'bg-slate-200 border-slate-300'
          }`}
        >
          <Sun className={`w-3.5 h-3.5 ml-0.5 transition-opacity ${isDark ? 'text-slate-400 opacity-50' : 'text-amber-500 opacity-100'}`} />
          <Moon className={`w-3.5 h-3.5 ml-auto mr-0.5 transition-opacity ${isDark ? 'text-amber-300 opacity-100' : 'text-slate-400 opacity-50'}`} />
          <span
            className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full shadow-md flex items-center justify-center transition-transform duration-200 ${
              isDark
                ? 'translate-x-6 bg-[#f05a22] text-white'
                : 'translate-x-0 bg-white text-amber-500'
            }`}
          >
            {isDark ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          </span>
        </button>

        {/* Dynamic Notification Bell with Popover Dropdown */}
        <NotificationDropdown />

        {/* User Profile */}
        <div className="flex items-center gap-3 pl-2 border-l border-slate-200">
          <div className="text-right">
            <div className="text-sm font-bold text-slate-900 leading-tight">
              {user?.name}
            </div>
            <div className="text-[11px] text-slate-500 font-medium">
              {user?.roleLabel}
            </div>
          </div>
          <img
            src={user?.avatar}
            alt={user?.name}
            className="w-10 h-10 rounded-full border border-slate-200 object-cover"
          />
        </div>

        {/* Logout */}
        <button
          type="button"
          onClick={onLogout}
          aria-label="Logout"
          className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </div>
    </header>
  )
}
