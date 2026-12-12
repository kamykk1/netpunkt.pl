import React from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Shield } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

const SECTION_MAP = {
  Dashboard: 'dashboard',
  EarnAds: 'earnads',
  Missions: 'missions',
  FinancialCenter: 'financial_center',
  Shop: 'shop',
  RewardsCatalog: 'shop',
  PartnerShop: 'partner_shop',
  PaidShop: 'paidshop',
  Ranking: 'ranking',
  Cashback: 'cashback',
  CashbackStore: 'cashback',
  BattlePass: 'battlepass',
  Games: 'games',
  Tournaments: 'tournaments',
  Contests: 'contests',
  Referrals: 'referrals',
  Profile: 'profile',
  Contact: 'contact',
  AdvertiserPanel: 'advertiser',
  AdvertiserRegister: 'advertiser',
  AdvertiserSubscriptions: 'advertiser',
  PointsHistory: 'pointshistory',
};

export function SectionGuard({ pageName, children }) {
  const sectionKey = SECTION_MAP[pageName];

  const { data: settings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list(),
    enabled: !!sectionKey,
  });

  if (!sectionKey) return children;

  const setting = settings.find(s => s.setting_key === `section_${sectionKey}_enabled`);
  const enabled = !setting || setting.setting_value === 'true';

  if (enabled) return children;

  return (
    <div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center px-4">
      <div className="text-center max-w-md">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
          <Shield className="w-8 h-8 text-amber-400" />
        </div>
        <h2 className="text-2xl font-bold text-white mb-2">Ta sekcja jest wyłączona</h2>
        <p className="text-slate-400 mb-6">
          Administrator tymczasowo wyłączył tę część platformy. Spróbuj ponownie później.
        </p>
        <Link to={createPageUrl('Dashboard')}>
          <Button className="bg-purple-600 hover:bg-purple-700">
            Wróć do panelu
          </Button>
        </Link>
      </div>
    </div>
  );
}
