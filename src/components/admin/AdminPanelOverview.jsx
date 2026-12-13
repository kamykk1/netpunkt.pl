import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ADMIN_NAV_GROUPS } from '@/components/admin/adminPanelNavConfig';
import { LayoutGrid } from 'lucide-react';

/**
 * Strona startowa panelu — karty według grup menu.
 */
export default function AdminPanelOverview({ onNavigate, badges = {} }) {
  return (
    <div className="space-y-6">
      <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-white">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2 text-lg">
            <LayoutGrid className="w-5 h-5 text-purple-600" />
            Mapa panelu administracyjnego
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-slate-600 space-y-2">
          <p>
            Użyj menu po lewej lub wyszukiwarki u góry menu, aby przejść do sekcji. Poniżej ten sam podział
            tematyczny — najczęściej: <strong>Ustawienia strony</strong> (API i sekcje),{' '}
            <strong>Programy partnerskie</strong> (postbacki), <strong>Afiliacja</strong> (AliExpress/Allegro).
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {ADMIN_NAV_GROUPS.filter((g) => g.id !== 'start').map((group) => (
          <Card key={group.id} className="border-purple-200 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-slate-900">{group.label}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const badge = item.badgeKey ? badges[item.badgeKey] : null;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => onNavigate(item.value)}
                    className="w-full flex items-start gap-3 p-2.5 rounded-lg text-left hover:bg-purple-50 border border-transparent hover:border-purple-100 transition-colors"
                  >
                    <Icon className="w-4 h-4 text-purple-600 mt-0.5 shrink-0" />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2 text-sm font-medium text-slate-900">
                        {item.label}
                        {badge != null && Number(badge) > 0 && (
                          <span className="text-[10px] font-bold bg-amber-500 text-white px-1.5 py-0.5 rounded-full">
                            {badge}
                          </span>
                        )}
                      </span>
                      {item.description && (
                        <span className="block text-xs text-slate-500 mt-0.5">{item.description}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}