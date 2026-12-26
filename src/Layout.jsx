import React from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '@/utils';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard, Shield, Coins, LogOut,
  Target, Trophy, Zap, Mail, CreditCard, TrendingUp, Ticket,
  Gift, Crown, Gamepad2, User, UserPlus, Landmark, ClipboardList, Store, ShoppingBag,
} from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import NotificationCenter from '@/components/notifications/NotificationCenter.jsx';
import AppQuickNav from '@/components/layout/AppQuickNav.jsx';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import { useBrowserNotifications } from '@/hooks/useBrowserNotifications';
import { useOnlinePresence, useOnlineCount } from '@/hooks/useOnlinePresence';

export default function Layout({ children, currentPageName }) {
  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me()
  });

  const { data: settings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list()
  });

  const getSetting = (key, def = 'true') => {
    const s = settings.find(s => s.setting_key === key);
    return s ? s.setting_value : def;
  };

  const sectionEnabled = (key) => getSetting(`section_${key}_enabled`, 'true') === 'true';

  useBrowserNotifications();
  useOnlinePresence(user?.id);
  const onlineCount = useOnlineCount();

  const getInitials = (name) => {
    if (!name) return 'U';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const getMembershipBadge = (level) => {
    const badges = {
      1: { name: 'Bronze',   color: 'bg-amber-600'  },
      2: { name: 'Silver',   color: 'bg-slate-400'  },
      3: { name: 'Gold',     color: 'bg-yellow-500' },
      4: { name: 'Platinum', color: 'bg-cyan-400'   },
      5: { name: 'Diamond',  color: 'bg-purple-500' },
    };
    return badges[level] || badges[1];
  };

  const badge = getMembershipBadge(user?.membership_level);

  const isAdmin = user?.role === 'admin' || user?.is_moderator;

  const userMenuGroups = [
    {
      label: 'Start',
      items: [
        ...(sectionEnabled('dashboard') ? [{ name: 'Panel', icon: LayoutDashboard, page: 'Dashboard' }] : []),
        ...(sectionEnabled('profile') ? [{ name: 'Profil', icon: User, page: 'Profile' }] : []),
        ...(sectionEnabled('pointshistory') ? [{ name: 'Historia punktów', icon: Coins, page: 'PointsHistory' }] : []),
        ...(sectionEnabled('referrals') ? [{ name: 'Program poleceń', icon: UserPlus, page: 'Referrals' }] : []),
      ],
    },
    {
      label: 'Zarabiaj',
      items: [
        ...(sectionEnabled('earnads') ? [{ name: 'Reklamy (PTV)', icon: Coins, page: 'EarnAds' }] : []),
        { name: 'Offerwall (CPA)', icon: ClipboardList, page: 'Offerwall' },
        ...(sectionEnabled('missions') ? [{ name: 'Misje', icon: Target, page: 'Missions' }] : []),
        ...(sectionEnabled('financial_center') ? [{ name: 'Centrum finansowe', icon: Landmark, page: 'FinancialCenter' }] : []),
        ...(sectionEnabled('cashback') ? [{ name: 'Cashback', icon: Gift, page: 'Cashback' }] : []),
      ],
    },
    {
      label: 'Nagrody i gry',
      items: [
        ...(sectionEnabled('shop') ? [{ name: 'Katalog nagród', icon: Gift, page: 'Shop' }] : []),
        ...(sectionEnabled('partner_shop') ? [{ name: 'Sklep partnerski', icon: Store, page: 'PartnerShop' }] : []),
        ...(sectionEnabled('paidshop') ? [{ name: 'Sklep płatny', icon: CreditCard, page: 'PaidShop' }] : []),
        ...(sectionEnabled('ranking') ? [{ name: 'Ranking', icon: Trophy, page: 'Ranking' }] : []),
        ...(sectionEnabled('battlepass') ? [{ name: 'Battle Pass', icon: Zap, page: 'BattlePass' }] : []),
        ...(sectionEnabled('games') ? [{ name: 'Strefa gier', icon: Gamepad2, page: 'Games' }] : []),
        ...(sectionEnabled('tournaments') ? [{ name: 'Turnieje', icon: Trophy, page: 'Tournaments' }] : []),
        ...(sectionEnabled('contests') ? [{ name: 'Konkursy', icon: Ticket, page: 'Contests' }] : []),
      ],
    },
    {
      label: 'Inne',
      items: [
        ...(user?.is_advertiser && sectionEnabled('advertiser')
          ? [{ name: 'Reklamodawca', icon: TrendingUp, page: 'AdvertiserPanel' }]
          : (!user?.is_advertiser && sectionEnabled('advertiser')
            ? [{ name: 'Reklama', icon: TrendingUp, page: 'AdvertiserRegister' }]
            : [])),
        ...(sectionEnabled('contact') ? [{ name: 'Kontakt', icon: Mail, page: 'Contact' }] : []),
      ],
    },
  ];

  const adminMenuItems = isAdmin
    ? [{ name: 'Panel administratora', icon: Shield, page: 'AdminPanel' }]
    : [];

  return (
    <div className="min-h-screen bg-slate-50">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Exo+2:wght@700;900&display=swap');
        :root {
          --primary: 139 92 246;
          --primary-foreground: 255 255 255;
          --neon-purple: #8b5cf6;
          --neon-cyan: #06b6d4;
          --neon-pink: #ec4899;
          --neon-green: #10b981;
        }
        .neon-glow   { box-shadow: 0 0 20px rgba(139,92,246,.5), 0 0 40px rgba(139,92,246,.3); }
        .neon-text   { text-shadow: 0 0 10px rgba(139,92,246,.8), 0 0 20px rgba(139,92,246,.5); }
        .gradient-border { background: linear-gradient(135deg,#8b5cf6,#06b6d4,#ec4899); padding: 1px; }
        .logo-text {
          font-family: 'Exo 2', sans-serif;
          font-weight: 900;
          background: linear-gradient(90deg, #7c3aed, #0891b2);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
          letter-spacing: -0.5px;
        }
        @keyframes pulse-dot { 0%,100%{opacity:1} 50%{opacity:.4} }
        .online-dot { animation: pulse-dot 2s ease-in-out infinite; }
      `}</style>

      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-xl border-b border-purple-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">

            {/* Logo + Centrum finansowe */}
            <div className="flex items-center gap-4 min-w-0">
              <Link to={createPageUrl('Dashboard')} className="flex items-center gap-2 flex-shrink-0">
                <NetPunktIcon className="w-5 h-5 text-purple-500" />
                <span className="logo-text text-2xl hidden sm:block text-slate-900">netpunkt.pl</span>
                <span className="logo-text text-2xl sm:hidden text-slate-900">np.</span>
              </Link>

              {/* Centrum finansowe — obok logo */}
              {sectionEnabled('financial_center') && (
              <Link
                to={createPageUrl('FinancialCenter')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                  currentPageName === 'FinancialCenter'
                    ? 'bg-cyan-100 border-cyan-300 text-cyan-700'
                    : 'border-cyan-200 text-cyan-600 hover:border-cyan-400 hover:bg-cyan-50'
                }`}
              >
                <Landmark className="w-3.5 h-3.5" />
                Centrum finansowe
              </Link>
              )}
              {sectionEnabled('cashback') && (
              <Link
                to={createPageUrl('Cashback')}
                className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                  currentPageName === 'Cashback'
                    ? 'bg-emerald-100 border-emerald-300 text-emerald-700'
                    : 'border-emerald-200 text-emerald-600 hover:border-emerald-400 hover:bg-emerald-50'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Centrum CashBack
              </Link>
              )}
            </div>

            {/* Right section */}
            <div className="flex items-center gap-3">

              {/* Online counter */}
              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-full">
                <span className="online-dot w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                <span className="text-emerald-600 text-xs font-semibold">{onlineCount}</span>
                <span className="text-slate-500 text-xs">online</span>
              </div>

              {/* Points */}
              <Link
                to={createPageUrl('PointsHistory')}
                className="hidden sm:flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-100 to-cyan-100 rounded-full border border-purple-200 hover:border-purple-300 transition-colors"
              >
                <NetPunktAmount
                  value={user?.points_balance || 0}
                  showWord={false}
                  className="font-bold text-slate-900"
                  numberClassName="font-bold text-slate-900"
                  iconClassName="w-4 h-4 text-amber-500 shrink-0"
                />
              </Link>

              {/* Notifications */}
              <NotificationCenter userId={user?.id} />

              {/* Admin button — visible only for admins */}
              {isAdmin && (
                <Link
                  to={createPageUrl('AdminPanel')}
                  className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                    currentPageName === 'AdminPanel'
                      ? 'bg-purple-100 border-purple-300 text-purple-700'
                      : 'border-purple-200 text-purple-600 hover:border-purple-400 hover:bg-purple-50'
                  }`}
                  title="Panel administratora"
                >
                  <Shield className="w-3.5 h-3.5" />
                  Admin
                </Link>
              )}

              {/* User avatar dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="relative h-10 w-10 rounded-full border border-purple-200 p-0 overflow-hidden">
                    {user?.avatar_url ? (
                      <img src={user.avatar_url} alt="avatar" className="h-10 w-10 object-cover rounded-full" />
                    ) : user?.avatar_emoji ? (
                      <span className="text-xl leading-none">{user.avatar_emoji}</span>
                    ) : (
                      <Avatar className="h-10 w-10">
                        <AvatarFallback className="bg-gradient-to-br from-purple-600 to-cyan-500 text-white">
                          {getInitials(user?.full_name)}
                        </AvatarFallback>
                      </Avatar>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 bg-white border-purple-200 text-slate-900 max-h-[80vh] overflow-y-auto shadow-lg">
                  <Link to={createPageUrl('Profile')} className="block px-2 py-1.5 hover:bg-purple-50 rounded-sm transition-colors">
                    <p className="font-medium text-sm text-slate-900 hover:text-purple-700 transition-colors">{user?.full_name}</p>
                    <p className="text-xs text-slate-500">{user?.email}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <NetPunktAmount
                        value={user?.points_balance || 0}
                        showWord={false}
                        className="text-yellow-600 text-xs font-bold"
                        numberClassName="text-yellow-600 text-xs font-bold"
                        iconClassName="w-3.5 h-3.5 text-amber-500 shrink-0"
                      />
                      <Badge className={`${badge.color} text-slate-900 text-xs py-0 px-1.5 ml-1`}>
                        <Crown className="w-2.5 h-2.5 mr-0.5" />{badge.name}
                      </Badge>
                    </div>
                  </Link>
                  <DropdownMenuSeparator className="bg-purple-100" />
                  {userMenuGroups.map((group, gi) => (
                    group.items.length > 0 ? (
                      <React.Fragment key={`grp-${gi}`}>
                        <DropdownMenuLabel className="text-xs text-slate-400 font-semibold uppercase tracking-wide">
                          {group.label}
                        </DropdownMenuLabel>
                        {group.items.map((item, i) => (
                          <DropdownMenuItem key={`${item.page}-${gi}-${i}`} asChild>
                            <Link
                              to={createPageUrl(item.page) + (item.hash || '')}
                              className={`flex items-center gap-2 ${
                                currentPageName === item.page && !item.hash
                                  ? 'text-purple-600'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              <item.icon className="w-4 h-4" /> {item.name}
                            </Link>
                          </DropdownMenuItem>
                        ))}
                        <DropdownMenuSeparator className="bg-purple-100" />
                      </React.Fragment>
                    ) : null
                  ))}
                  {adminMenuItems.length > 0 && (
                    <>
                      <DropdownMenuLabel className="text-xs text-purple-500 font-semibold uppercase tracking-wide">
                        Administracja
                      </DropdownMenuLabel>
                      {adminMenuItems.map((item, i) => (
                        <DropdownMenuItem key={`admin-${item.page}-${i}`} asChild>
                          <Link
                            to={createPageUrl(item.page)}
                            className={`flex items-center gap-2 font-semibold ${
                              currentPageName === item.page ? 'text-purple-700' : 'text-purple-600'
                            }`}
                          >
                            <item.icon className="w-4 h-4" /> {item.name}
                          </Link>
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuSeparator className="bg-purple-100" />
                    </>
                  )}
                  <DropdownMenuItem onClick={() => base44.auth.logout()} className="text-red-500 gap-2">
                    <LogOut className="w-4 h-4" /> Wyloguj się
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      {user && (
        <AppQuickNav currentPageName={currentPageName} sectionEnabled={sectionEnabled} />
      )}

      {/* Main Content */}
      <main className="min-h-[calc(100vh-64px)]">
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-purple-200 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <span className="flex items-center gap-2">
              <NetPunktIcon className="w-4 h-4 text-purple-600" />
              <span className="logo-text text-xl text-slate-900">netpunkt.pl</span>
            </span>
            <div className="flex items-center gap-2 text-slate-500 text-xs">
              <span className="online-dot w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {onlineCount} użytkowników online
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <Link to={createPageUrl('FinancialCenter')} className="hover:text-slate-800 transition-colors">Centrum finansowe</Link>
              <Link to={createPageUrl('Ranking')} className="hover:text-slate-800 transition-colors">Ranking</Link>
              <Link to={createPageUrl('Contact')} className="hover:text-slate-800 transition-colors">Kontakt</Link>
              <Link to={createPageUrl('About')} className="hover:text-slate-800 transition-colors">O nas</Link>
              <Link to={createPageUrl('GameRulesHub')} className="hover:text-slate-800 transition-colors">Zasady gier</Link>
              <Link to={createPageUrl('PrivacyPolicy')} className="hover:text-slate-800 transition-colors">Prywatność</Link>
              <Link to={createPageUrl('TermsOfService')} className="hover:text-slate-800 transition-colors">Regulamin</Link>
            </div>
            <p className="text-sm text-slate-500">© 2026 <NetPunktIcon className="inline-block w-3.5 h-3.5 align-text-bottom text-purple-600" />netpunkt.pl. Wszelkie prawa zastrzeżone.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
