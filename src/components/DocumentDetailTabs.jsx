import React from 'react';
import { Layers, Eye, GitBranch } from 'lucide-react';

/**
 * Navigasi 3 Tab Seragam dengan ukuran sama persis (grid-cols-3)
 * untuk seluruh halaman detail/telaah dokumen SiPaKAI:
 * 1. Rincian
 * 2. Pratinjau
 * 3. Alur
 */
export default function DocumentDetailTabs({
  activeTab,
  onTabChange,
  alurBadge = null,
}) {
  const tabs = [
    {
      id: 'rincian',
      label: 'Rincian',
      icon: Layers,
    },
    {
      id: 'pratinjau',
      label: 'Pratinjau',
      icon: Eye,
    },
    {
      id: 'alur',
      label: 'Alur',
      icon: GitBranch,
      badge: alurBadge,
    },
  ];

  return (
    <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs grid grid-cols-3 gap-1.5 print:hidden">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            id={`tab-detail-${tab.id}`}
            onClick={() => onTabChange(tab.id)}
            className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              isActive
                ? 'bg-[#0b2046] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Icon
              className={`w-4 h-4 shrink-0 ${
                isActive ? 'text-[#f05a22]' : 'text-slate-400'
              }`}
            />
            <span className="truncate">{tab.label}</span>
            {tab.badge && (
              <span
                className={`text-[9px] px-1.5 py-0.5 rounded-full font-extrabold uppercase shrink-0 ${
                  isActive
                    ? 'bg-[#f05a22] text-white'
                    : 'bg-orange-100 text-[#f05a22]'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
