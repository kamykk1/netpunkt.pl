import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { createPageUrl } from '@/utils';
import { Search, ChevronDown, ArrowLeft } from 'lucide-react';
import {
  ADMIN_NAV_GROUPS,
  filterAdminNavGroups,
} from '@/components/admin/adminPanelNavConfig';

/**
 * Boczna nawigacja panelu admina: grupy, wyszukiwarka, podświetlenie aktywnej zakładki.
 */
export default function AdminPanelSidebar({
  activeTab,
  onSelect,
  badges = {},
}) {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState({});

  const filteredGroups = useMemo(
    () => filterAdminNavGroups(ADMIN_NAV_GROUPS, query),
    [query],
  );

  const toggleGroup = (id) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <nav
      className="lg:sticky lg:top-4 lg:self-start w-full lg:w-[272px] shrink-0 rounded-xl border border-purple-200 bg-white shadow-sm flex flex-col max-h-[min(70vh,640px)] lg:max-h-[calc(100vh-2rem)]"
      aria-label="Nawigacja panelu administracyjnego"
    >
      <div className="p-3 border-b border-purple-100 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-purple-700 px-1">
          Menu administracji
        </p>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Szukaj sekcji…"
            className="pl-9 h-9 bg-slate-50 border-purple-200 text-sm"
            aria-label="Szukaj sekcji panelu"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredGroups.length === 0 && (
          <p className="text-sm text-slate-500 px-2 py-4 text-center">Brak wyników</p>
        )}
        {filteredGroups.map((group) => {
          const isOpen = query ? true : collapsed[group.id] !== true;
          return (
            <div key={group.id} className="rounded-lg">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="w-full flex items-center justify-between px-2 py-1.5 text-left text-xs font-semibold text-slate-600 hover:bg-purple-50 rounded-md"
              >
                <span>{group.label}</span>
                <ChevronDown
                  className={cn('w-4 h-4 transition-transform text-slate-400', isOpen && 'rotate-180')}
                />
              </button>
              {isOpen && (
                <ul className="space-y-0.5 pb-2">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.value;
                    const badge = item.badgeKey ? badges[item.badgeKey] : null;
                    return (
                      <li key={item.value}>
                        <button
                          type="button"
                          onClick={() => onSelect(item.value)}
                          className={cn(
                            'w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm text-left transition-colors',
                            active
                              ? 'bg-purple-600 text-white font-medium shadow-sm'
                              : 'text-slate-700 hover:bg-purple-50',
                          )}
                        >
                          <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-white' : 'text-purple-600')} />
                          <span className="flex-1 leading-tight">{item.shortLabel ?? item.label}</span>
                          {badge != null && Number(badge) > 0 && (
                            <span
                              className={cn(
                                'min-w-[1.25rem] h-5 px-1 rounded-full text-[10px] font-bold flex items-center justify-center',
                                active ? 'bg-white text-purple-700' : 'bg-amber-500 text-white',
                              )}
                            >
                              {badge > 99 ? '99+' : badge}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <div className="p-2 border-t border-purple-100">
        <Link
          to={createPageUrl('Dashboard')}
          className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm font-medium text-purple-700 hover:bg-purple-50 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          Wróć do aplikacji
        </Link>
      </div>
    </nav>
  );
}