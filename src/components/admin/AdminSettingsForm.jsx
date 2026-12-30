import React, { useState, useEffect } from 'react';
import { getSupabaseUrl, getAnonKey, supabase } from '@/lib/supabase';
import { supabaseFunctionHeaders } from '@/lib/functionHeaders';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  saveSiteSettingsMap,
  loadAdminSiteSettings,
  SP_SETTING_KEYS,
  CL_SETTING_KEYS,
  CL_SECRET_KEYS,
  applyClTokenFallbackToSlice,
  AFFILIATE_SETTING_KEYS,
  AFFILIATE_SECRET_KEYS,
  SP_SECRET_KEYS,
  TD_SECRET_KEYS,
  SETTINGS_FORM_PROTECTED_KEYS,
  pickSiteSettingsSlice,
  applySpTokenFallbackToSlice,
} from '@/lib/siteSettingsSave';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AdminSwitch, AdminToggleRow } from '@/components/admin/AdminToggle';
import { Loader2, Save, Coins, Users, Percent, CreditCard, Shield, Gamepad2, ExternalLink, Landmark, Globe, ShoppingBag } from 'lucide-react';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import { Textarea } from "@/components/ui/textarea";
import AdminLandingBannerEditor from '@/components/admin/AdminLandingBannerEditor';

const DEFAULT_SETTINGS = {
  point_rate: '0.01',
  min_withdrawal_points: '3000',
  referral_bonus_percent: '5',
  referral_bonus_level2: '2',
  referral_bonus_level3: '0',
  registration_bonus: '50',
  purchase_points_rate: '0.01',
  event_multiplier: '1',
  event_active: 'false',
  event_name: '',
  max_daily_ads: '15',
  offerwall_points_per_usd: '200',
  invoices_enabled: 'true',
  vat_rate: '23',
  company_name: 'Zapunktowani.eu',
  company_nip: '',
  company_address: '',
  paypal_enabled: 'true',
  stripe_enabled: 'true',
  tpay_enabled: 'true',
  faucetpay_enabled: 'false',
  bank_transfer_enabled: 'true',
  crypto_enabled: 'false',
  advertiser_fraud_dashboard: 'true',
  payout_schedule: 'weekly',
  games_enabled: 'true',
  games_chat_enabled: 'true',
  games_chat_ai_moderation: 'true',
  games_chat_promo_enabled: 'false',
  games_chat_promo_text: 'Sprawdź ofertę partnerów netPunkt:',
  games_chat_promo_url: '',
  games_chat_promo_interval_min: '15',
  games_chat_promo_on_start: 'true',
  games_waiting_room_ttl_minutes: '5',
  games_stale_active_ttl_minutes: '30',
  quiz_enabled: 'true',
  memory_enabled: 'true',
  minesweeper_enabled: 'true',
  snake_enabled: 'true',
  pasjans_enabled: 'true',
  kulki_solo_enabled: 'true',
  scratch_enabled: 'true',
  scratch_daily_limit: '3',
  games_pre_ad_enabled: 'true',
  games_pre_ad_duration: '8',
  games_pre_ad_source: 'admitad',
  games_pre_ad_must_watch: 'true',
  games_pre_ad_allow_skip: 'false',
  games_pre_ad_affiliate_network: 'admitad',
  games_pre_ad_max_daily: '40',
  games_pre_ad_show_multiplayer: 'true',
  games_pre_ad_description: 'Obejrzyj krótką reklamę partnera Admitad. Po zakończeniu odblokujesz grę — kliknięcie w ofertę wspiera netPunkt.',
  // AdSense
  adsense_enabled: 'false',
  adsense_client: '',
  adsense_slot_pregame: '',
  adsense_slot_landing: '',
  adsense_show_landing: 'true',
  adsense_ads_txt_extra: '',
  // Tradedoubler
  games_td_program_id: '',
  // Custom ad
  games_pre_ad_url: '',
  games_pre_ad_image: '',
  games_pre_ad_title: 'Sprawdź naszych partnerów!',
  // Section toggles
  section_dashboard_enabled: 'true',
  section_earnads_enabled: 'true',
  section_missions_enabled: 'true',
  section_financial_center_enabled: 'true',
  section_shop_enabled: 'true',
  section_partner_shop_enabled: 'true',
  section_paidshop_enabled: 'true',
  partner_shop_title: 'Sklep partnerski',
  partner_shop_aliexpress_enabled: 'true',
  partner_shop_allegro_enabled: 'true',
  section_ranking_enabled: 'true',
  section_cashback_enabled: 'true',
  section_battlepass_enabled: 'true',
  section_games_enabled: 'true',
  section_tournaments_enabled: 'true',
  section_contests_enabled: 'true',
  // Neon banner in Financial Center linking to Contests
  financial_contests_banner_enabled: 'true',
  section_referrals_enabled: 'true',
  section_profile_enabled: 'true',
  section_contact_enabled: 'true',
  section_advertiser_enabled: 'true',
  section_pointshistory_enabled: 'true',
  // ComperiaLead.pl (Centrum finansowe — API jak System Partnerski)
  cl_enabled: 'false',
  cl_data_source: 'api',
  cl_api_base_url: 'https://finapi.comperialead.pl',
  cl_publisher_domain: 'https://kamykk1.produktyfinansowe.pl',
  cl_api_token: '',
  cl_api_key_kredyt_gotowkowy: '',
  cl_api_key_kredyt_konsolidacyjny: '',
  cl_api_key_konto_osobiste: '',
  cl_api_key_konto_firmowe: '',
  cl_api_key_konto_oszczednosciowe: '',
  cl_api_key_lokata: '',
  cl_api_key_kredyt_hipoteczny: '',
  cl_xml_feed_url: '',
  cl_display_name: 'ComperiaLead.pl',
  cl_referral_param: 'subid',
  // SystemPartnerski.pl integration
  sp_enabled: 'true',
  sp_api_token: '',
  sp_publisher_domain: 'https://kamykk1.produktyfinansowe.pl',
  // Per-category API keys (each category has its own X-Auth-Token)
  sp_api_key_kredyt_gotowkowy: '',
  sp_api_key_kredyt_konsolidacyjny: '',
  sp_api_key_konto_osobiste: '',
  sp_api_key_konto_firmowe: '',
  sp_api_key_konto_oszczednosciowe: '',
  sp_api_key_lokata: '',
  sp_api_key_kredyt_hipoteczny: '',
  sp_api_key_stats: '',
  sp_auto_sync_enabled: 'true',
  // SystemPartnerski.pl points per category
  sp_points_kredyt_gotowkowy: '2400',
  sp_points_kredyt_konsolidacyjny: '2900',
  sp_points_konto_osobiste: '1000',
  sp_points_konto_firmowe: '1500',
  sp_points_konto_oszczednosciowe: '750',
  sp_points_lokata: '1200',
  sp_points_kredyt_hipoteczny: '7200',
  // Tradedoubler integration
  td_enabled: 'true',
  td_site_id: '',
  td_api_token: '',
  td_postback_secret: '',
  td_program_loan: '',
  td_program_account: '',
  td_program_credit_card: '',
  td_program_insurance: '',
  td_program_mortgage: '',
  td_program_investment: '',
  td_program_signup: '',
  td_program_sale: '',
  td_program_lead: '',
  // Affiliate network integration (Admitad / MyLead for AliExpress)
  affiliate_active_network: 'admitad',
  affiliate_sync_enabled: 'true',
  affiliate_auto_import_enabled: 'false',
  affiliate_default_points_price: '500',
  affiliate_default_commission_percent: '5',
  admitad_client_id: '',
  admitad_client_secret: '',
  admitad_scope: 'coupons advcampaigns websites',
  admitad_aliexpress_campaign_id: '',
  admitad_allegro_campaign_id: '',
  affiliate_sync_tradedoubler: 'true',
  mylead_api_key: '',
  mylead_campaign_id: '',
  mylead_allegro_campaign_id: '',
  affiliate_postback_secret: '',
  affiliate_postback_secret_admitad: '',
  affiliate_postback_secret_mylead: '',
  // Landing page content (editable from admin)
  landing_hero_top: 'Poznawaj nowych ludzi :)',
  landing_hero_main: 'Graj w gry, oglądaj reklady, wykonuj misje, rywalizuj w turniejach, bierz udział w konkursach, kupuj u naszych partnerów',
  landing_hero_bottom: 'i zbieraj netPunktów które wymienisz na zakupy, nagrody lub też przelew bankowy.',
  landing_hero_badge: 'Gry online, punkty i przejrzyste zasady — dołącz za darmo',
  landing_cta_title: 'Gotowy na świetną zabawę i oszczędności ?',
  landing_cta_text: 'Dołącz do naszego grona które każdego dnia zbiera i wymienia zebrane netPunktów na wybraną przez siebie nagrodę. Rejestracja jest całkowicie darmowa i zajmuje ok 30 sekund.',
  landing_stat_1: '50 000+|Aktywnych użytkowników',
  landing_stat_2: '1 200 000+|Wypłaconych netPunktów',
  landing_stat_3: '98%|Zadowolonych użytkowników',
  landing_stat_4: '24/7|Dostępność platformy',
  landing_step_1: 'Zarejestruj się|Załóż bezpłatne konto w 30 sekund.',
  landing_step_2: 'Zbieraj netPunktów|Graj w gry, oglądaj reklamy, wykonuj misje, kupuj u naszych partnerów, polecaj nas znajomym i wiele więcej.',
  landing_step_3: 'Wymieniaj je na gifty|Zrób za nie zakupy, zagraj w gry, wymień na nagrodę lub przelew bankowy.',
};

export default function AdminSettingsForm({ settings }) {
  const [formData, setFormData] = useState({});
  const [spTestResult, setSpTestResult] = useState(null);
  const queryClient = useQueryClient();

  const protectedKeySet = React.useMemo(
    () => new Set(SETTINGS_FORM_PROTECTED_KEYS),
    [],
  );

  const { data: spSecrets } = useQuery({
    queryKey: ['adminSpSecrets'],
    queryFn: () => loadAdminSiteSettings(SP_SECRET_KEYS),
    staleTime: 60_000,
    retry: 2,
    onError: (err) => toast.error(err?.message || 'Nie udało się wczytać kluczy SystemPartnerski.'),
  });

  const { data: clSecrets } = useQuery({
    queryKey: ['adminClSecrets'],
    queryFn: () => loadAdminSiteSettings(CL_SECRET_KEYS),
    staleTime: 60_000,
    retry: 2,
  });

  const { data: affiliateSecrets } = useQuery({
    queryKey: ['adminAffiliateSecrets'],
    queryFn: () => loadAdminSiteSettings(AFFILIATE_SECRET_KEYS),
    staleTime: 60_000,
    retry: 2,
    onError: (err) => toast.error(err?.message || 'Nie udało się wczytać kluczy Admitad/MyLead.'),
  });

  const { data: tdSecrets } = useQuery({
    queryKey: ['adminTdSecrets'],
    queryFn: () => loadAdminSiteSettings(TD_SECRET_KEYS),
    staleTime: 60_000,
    retry: 2,
    onError: (err) => toast.error(err?.message || 'Nie udało się wczytać tokenów TradeDoubler.'),
  });

  useEffect(() => {
    if (spSecrets) setFormData((prev) => ({ ...prev, ...spSecrets }));
  }, [spSecrets]);

  useEffect(() => {
    if (clSecrets) setFormData((prev) => ({ ...prev, ...clSecrets }));
  }, [clSecrets]);

  useEffect(() => {
    if (affiliateSecrets) setFormData((prev) => ({ ...prev, ...affiliateSecrets }));
  }, [affiliateSecrets]);

  useEffect(() => {
    if (tdSecrets) setFormData((prev) => ({ ...prev, ...tdSecrets }));
  }, [tdSecrets]);

  useEffect(() => {
    const data = { ...DEFAULT_SETTINGS };
    for (const key of SETTINGS_FORM_PROTECTED_KEYS) {
      delete data[key];
    }
    settings.forEach((s) => {
      if (protectedKeySet.has(s.setting_key)) return;
      if (!/api_key|api_token|client_secret|_password/i.test(s.setting_key)) {
        data[s.setting_key] = s.setting_value;
      }
    });
    setFormData((prev) => {
      const next = { ...prev, ...data };
      for (const key of SETTINGS_FORM_PROTECTED_KEYS) {
        const kept = prev[key];
        if (kept !== undefined && kept !== '') next[key] = kept;
      }
      return next;
    });
  }, [settings, protectedKeySet]);

  const saveMutation = useMutation({
    mutationFn: async (data) => saveSiteSettingsMap(data, getCategoryForKey),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['siteSettings'] });
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateSecrets'] });
      queryClient.invalidateQueries({ queryKey: ['adminSpSecrets'] });
      queryClient.invalidateQueries({ queryKey: ['adminClSecrets'] });
      queryClient.invalidateQueries({ queryKey: ['adminTdSecrets'] });
      toast.success('Ustawienia zostały zapisane!');
    },
    onError: (err) => toast.error(err?.message || 'Nie udało się zapisać ustawień.'),
  });

  const getCategoryForKey = (key) => {
    if (key.includes('point') || key.includes('withdrawal')) return 'points';
    if (key.includes('referral')) return 'referrals';
    if (key.includes('event')) return 'events';
    if (key.includes('invoice') || key.includes('vat') || key.includes('company')) return 'billing';
    if (key.includes('paypal') || key.includes('stripe') || key.includes('tpay') || key.includes('faucet')) return 'payments';
    if (key.startsWith('section_')) return 'sections';
    if (key.startsWith('landing_')) return 'landing';
    if (key.startsWith('cl_')) return 'comperialead';
    if (key.startsWith('m2m_')) return 'm2m';
    if (key.startsWith('sp_')) return 'sp';
    if (key.startsWith('td_')) return 'td';
    if (key.startsWith('affiliate_')) return 'affiliate';
    if (key.startsWith('admitad_')) return 'affiliate';
    if (key.startsWith('mylead_')) return 'affiliate';
    if (key.startsWith('adsense_')) return 'ads';
    if (key.startsWith('games_pre_ad') || key.startsWith('games_td') || key.startsWith('td_')) return 'ads';
    return 'general';
  };

  const handleChange = (key, value) => {
    setFormData(prev => ({ ...prev, [key]: value }));
  };

  const saveAffiliateOnly = useMutation({
    mutationFn: async () => {
      const slice = pickSiteSettingsSlice(formData, AFFILIATE_SETTING_KEYS);
      await saveSiteSettingsMap(slice, getCategoryForKey);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['siteSettings'] });
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateSecrets'] });
      toast.success('Zapisano ustawienia sieci afiliacyjnej (AliExpress).');
    },
    onError: (err) => toast.error(err?.message || 'Nie udało się zapisać afiliacji.'),
  });

  const saveClOnly = useMutation({
    mutationFn: async () => {
      let slice = {};
      for (const key of CL_SETTING_KEYS) {
        if (formData[key] !== undefined) slice[key] = formData[key];
      }
      slice = applyClTokenFallbackToSlice(slice, formData);
      await saveSiteSettingsMap(slice, getCategoryForKey);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['siteSettings'] });
      queryClient.invalidateQueries({ queryKey: ['adminClSecrets'] });
      toast.success('Zapisano ustawienia ComperiaLead.');
    },
    onError: (err) => toast.error(err?.message || 'Nie udało się zapisać ComperiaLead.'),
  });

  const saveSpOnly = useMutation({
    mutationFn: async () => {
      let slice = {};
      for (const key of SP_SETTING_KEYS) {
        if (formData[key] !== undefined) slice[key] = formData[key];
      }
      slice = applySpTokenFallbackToSlice(slice, formData);
      await saveSiteSettingsMap(slice, getCategoryForKey);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['siteSettings'] });
      queryClient.invalidateQueries({ queryKey: ['adminSpSecrets'] });
      toast.success('Zapisano ustawienia SystemPartnerski.');
    },
    onError: (err) => toast.error(err?.message || 'Nie udało się zapisać SP.'),
  });

  const testSpConnection = useMutation({
    mutationFn: async () => {
      setSpTestResult({ status: 'loading', message: 'Łączenie z API…' });
      const base = (getSupabaseUrl() || '').replace(/\/$/, '');
      if (!base) throw new Error('Brak VITE_SUPABASE_URL w konfiguracji frontu.');
      if (!getAnonKey()) throw new Error('Brak VITE_SUPABASE_ANON_KEY w konfiguracji frontu.');
      let res;
      try {
        res = await fetch(`${base}/functions/v1/public-financial-offers`, {
          headers: supabaseFunctionHeaders(),
        });
      } catch {
        throw new Error(
          'Błąd sieci — sprawdź nginx/proxy dla /functions/v1/ oraz wdrożenie funkcji public-financial-offers.',
        );
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const extra = res.status === 403 ? ' (origin/CORS lub apikey)' : '';
        throw new Error((data?.error || `Błąd HTTP ${res.status}`) + extra);
      }
      const count = data?.categories?.reduce((s, c) => s + (c.products?.length || 0), 0) ?? 0;
      return { count, categories: data?.categories?.length ?? 0, meta: data?.meta || {} };
    },
    onSuccess: ({ count, categories, meta }) => {
      const dedicated = meta.sp_keys_dedicated ?? meta.sp_keys_configured;
      const keysInfo = dedicated != null
        ? ` Osobne klucze w bazie: ${dedicated}/7${meta.sp_master_token_set ? ', jest też sp_api_token' : ''}.`
        : '';
      const domainInfo = meta.publisher_domain ? ` Domena wydawcy: ${meta.publisher_domain}.` : '';
      const failed = (meta.sp_category_status || []).filter((s) => s.error || s.skipped_no_key);
      const failInfo = failed.length
        ? ` Nie załadowano: ${failed.map((s) => `${s.label} (${s.error || 'błąd'})`).join('; ')}.`
        : '';
      if (count > 0 && (meta.sp_products > 0 || !meta.used_catalog_fallback)) {
        const msg = `SP OK: ${meta.sp_products ?? count} ofert SP, łącznie ${count} kategorii z produktami (${meta.sp_categories_with_products ?? categories}/7).${keysInfo}${failInfo}`;
        setSpTestResult({ status: failed.length ? 'warn' : 'ok', message: msg });
        toast.success(msg);
      } else if (count > 0 && meta.used_catalog_fallback) {
        const msg = `API działa, ale SP nie zwrócił ofert — zapas z bazy (${count} poz.).${keysInfo}${domainInfo} Zapisz klucze i domenę.`;
        setSpTestResult({ status: 'warn', message: msg });
        toast.warning(msg);
      } else {
        const msg = `Brak ofert.${keysInfo}${domainInfo} Wklej klucze (lub jeden wspólny token), „Zapisz tylko SystemPartnerski”, test ponownie.`;
        setSpTestResult({ status: 'warn', message: msg });
        toast.warning(msg);
      }
    },
    onError: (err) => {
      const msg = err?.message || 'Test SP nie powiódł się.';
      setSpTestResult({ status: 'error', message: msg });
      toast.error(msg);
    },
  });

  const abandonStaleRoomsMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('abandon_stale_game_rooms');
      if (error) throw error;
      return Number(data ?? 0);
    },
    onSuccess: (closed) => {
      const msg =
        closed > 0
          ? `Zamknięto ${closed} wiszących pokoi (lobby + mecze bez ruchu).`
          : 'Brak pokoi do zamknięcia przy obecnych TTL.';
      toast.success(msg);
      queryClient.invalidateQueries({ queryKey: ['gameRooms'] });
    },
    onError: (err) => toast.error(err?.message || 'Nie udało się wyczyścić lobby.'),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Points Settings */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Coins className="w-5 h-5 text-yellow-600" />
            Ustawienia netPunktów
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-slate-600">Kurs 1 punktu (PLN)</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={formData.point_rate || ''}
                onChange={(e) => handleChange('point_rate', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
              <p className="text-xs text-slate-500">1 netPunktów = {formData.point_rate} zł</p>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Min. wypłata (punkty)</Label>
              <Input
                type="number"
                min="100"
                value={formData.min_withdrawal_points || ''}
                onChange={(e) => handleChange('min_withdrawal_points', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Max reklam dziennie</Label>
              <Input
                type="number"
                min="1"
                value={formData.max_daily_ads || ''}
                onChange={(e) => handleChange('max_daily_ads', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Reklamy — domyślna nagroda (netPunkt)</Label>
              <Input
                type="number"
                min="1"
                value={formData.ads_default_points_reward || ''}
                onChange={(e) => handleChange('ads_default_points_reward', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Reklamy — maks. nagroda (netPunkt)</Label>
              <Input
                type="number"
                min="1"
                value={formData.ads_max_points_reward || ''}
                onChange={(e) => handleChange('ads_max_points_reward', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
            </div>
            <div className="space-y-2 md:col-span-3">
              <Label className="text-slate-600">Offerwall — netPunktów za 1 USD payout (bez pola points w postbacku)</Label>
              <Input
                type="number"
                min="1"
                value={formData.offerwall_points_per_usd || ''}
                onChange={(e) => handleChange('offerwall_points_per_usd', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900 max-w-xs"
              />
              <p className="text-xs text-slate-500">
                Przy kursie {formData.point_rate || '0.01'} PLN/netPunkt: 1 USD ≈{' '}
                {(200 * parseFloat(formData.point_rate || '0.01') * 4).toFixed(2)} PLN zobowiązania za każde 200 pkt (przy kursie ~4 PLN/USD).
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Referral Settings */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-600" />
            System poleceń (MLM)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-slate-600">Poziom 1 (%)</Label>
              <Input
                type="number"
                min="0"
                max="50"
                value={formData.referral_bonus_percent || ''}
                onChange={(e) => handleChange('referral_bonus_percent', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
              <p className="text-xs text-slate-500">Bezpośrednie polecenia</p>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Poziom 2 (%)</Label>
              <Input
                type="number"
                min="0"
                max="30"
                value={formData.referral_bonus_level2 || ''}
                onChange={(e) => handleChange('referral_bonus_level2', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
              <p className="text-xs text-slate-500">Poleceni przez poleconych</p>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Poziom 3 (%)</Label>
              <Input
                type="number"
                min="0"
                max="20"
                value={formData.referral_bonus_level3 || ''}
                onChange={(e) => handleChange('referral_bonus_level3', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
              <p className="text-xs text-slate-500">Trzeci poziom sieci</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-slate-600">Bonus za rejestrację (netPunktów)</Label>
              <Input
                type="number"
                min="0"
                value={formData.registration_bonus || ''}
                onChange={(e) => handleChange('registration_bonus', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">netPunktów za zakupy (netPunktów/zł)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={formData.purchase_points_rate || ''}
                onChange={(e) => handleChange('purchase_points_rate', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
              <p className="text-xs text-slate-500">np. 0.01 = 1 netPunktów za 100 zł</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Event Settings */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <NetPunktIcon className="w-5 h-5 text-amber-500" />
            Eventy i mnożniki
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-slate-600">Event aktywny</Label>
              <p className="text-xs text-slate-500">Włącz specjalny event z mnożnikiem netPunktów</p>
            </div>
            <AdminSwitch
              checked={formData.event_active === 'true'}
              onCheckedChange={(checked) => handleChange('event_active', String(checked))}
            />
          </div>
          {formData.event_active === 'true' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-600">Nazwa eventu</Label>
                <Input
                  value={formData.event_name || ''}
                  onChange={(e) => handleChange('event_name', e.target.value)}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                  placeholder="np. Weekendowe x2"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Mnożnik netPunktów</Label>
                <Input
                  type="number"
                  step="0.5"
                  min="1"
                  max="10"
                  value={formData.event_multiplier || ''}
                  onChange={(e) => handleChange('event_multiplier', e.target.value)}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Payment Methods */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-emerald-600" />
            Metody wypłat
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {[
              { key: 'bank_transfer_enabled', label: '🏦 Przelew bankowy' },
              { key: 'paypal_enabled', label: '💳 PayPal' },
              { key: 'stripe_enabled', label: '💎 Stripe' },
              { key: 'tpay_enabled', label: '💰 TPay' },
              { key: 'faucetpay_enabled', label: '🪙 FaucetPay' },
              { key: 'crypto_enabled', label: '₿ Krypto' },
            ].map(({ key, label }) => (
              <AdminToggleRow
                key={key}
                accent="purple"
                label={label}
                checked={formData[key] === 'true'}
                onCheckedChange={(checked) => handleChange(key, String(checked))}
              />
            ))}
          </div>
          <div className="p-4 rounded-lg bg-purple-100 border border-purple-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-slate-900 font-medium">Harmonogram wypłat</p>
                <p className="text-slate-500 text-sm">Automatyczne przetwarzanie wniosków</p>
              </div>
              <select
                value={formData.payout_schedule || 'weekly'}
                onChange={(e) => handleChange('payout_schedule', e.target.value)}
                className="bg-slate-100 border border-purple-200 text-slate-900 rounded-md px-3 py-2"
              >
                <option value="daily">Codziennie</option>
                <option value="weekly">Raz w tygodniu</option>
                <option value="biweekly">Co 2 tygodnie</option>
                <option value="monthly">Raz w miesiącu</option>
                <option value="manual">Ręcznie</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Billing Settings */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Percent className="w-5 h-5 text-pink-600" />
            Faktury i rozliczenia
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-slate-600">Faktury włączone</Label>
              <p className="text-xs text-slate-500">Generuj faktury dla użytkowników</p>
            </div>
            <AdminSwitch
              checked={formData.invoices_enabled === 'true'}
              onCheckedChange={(checked) => handleChange('invoices_enabled', String(checked))}
            />
          </div>
          {formData.invoices_enabled === 'true' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-600">Nazwa firmy</Label>
                <Input
                  value={formData.company_name || ''}
                  onChange={(e) => handleChange('company_name', e.target.value)}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">NIP</Label>
                <Input
                  value={formData.company_nip || ''}
                  onChange={(e) => handleChange('company_nip', e.target.value)}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label className="text-slate-600">Adres</Label>
                <Input
                  value={formData.company_address || ''}
                  onChange={(e) => handleChange('company_address', e.target.value)}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Stawka VAT (%)</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={formData.vat_rate || ''}
                  onChange={(e) => handleChange('vat_rate', e.target.value)}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Games Settings */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-purple-600" />
            Gry — włącz/wyłącz
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="mt-2 p-4 rounded-xl bg-cyan-500/5 border border-cyan-500/20 space-y-2">
            <p className="text-cyan-800 text-sm font-medium">⏱ Lobby multiplayer — czas życia pokoju</p>
            <p className="text-xs text-slate-500">
              Po tym czasie bez dołączenia gracza pokój w statusie „waiting” znika z lobby i jest oznaczany jako porzucony
              (cron co ~2 min na VPS + strona gier co ~45 s). Liczba graczy = unikalne ID, nie długość JSON z testów.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <Label className="text-slate-600 text-xs">Lobby — minuty (1–60)</Label>
                <Input
                  type="number"
                  min={1}
                  max={60}
                  value={formData.games_waiting_room_ttl_minutes ?? '5'}
                  onChange={(e) => handleChange('games_waiting_room_ttl_minutes', e.target.value)}
                  className="bg-white border-cyan-200 w-28"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-600 text-xs">Mecz active bez ruchu — minuty (5–1440)</Label>
                <Input
                  type="number"
                  min={5}
                  max={1440}
                  value={formData.games_stale_active_ttl_minutes ?? '30'}
                  onChange={(e) => handleChange('games_stale_active_ttl_minutes', e.target.value)}
                  className="bg-white border-cyan-200 w-28"
                />
              </div>
            </div>
            <p className="text-xs text-slate-500 pt-1">
              Zapisz ustawienia TTL przed ręcznym czyszczeniem — funkcja używa wartości już w bazie (nie z niesubmitowanego formularza).
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-cyan-300 text-cyan-900 hover:bg-cyan-50"
              disabled={abandonStaleRoomsMutation.isPending}
              onClick={() => abandonStaleRoomsMutation.mutate()}
            >
              {abandonStaleRoomsMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : null}
              Wyczyść wiszące pokoje teraz
            </Button>
          </div>

          <div className="mt-2 p-4 rounded-xl bg-purple-500/5 border border-purple-500/20 space-y-3">
            <p className="text-purple-700 text-sm font-medium">💬 Czat w grach — reklama tekstowa (tylko admin)</p>
            <p className="text-xs text-slate-500">
              Krótka wiadomość z linkiem na czacie aktywnej gry: na starcie partii oraz co określony czas.
              Linki użytkowników nadal blokuje filtr moderacji.
            </p>
            <AdminToggleRow
              accent="purple"
              label="Włącz reklamę na czacie"
              checked={formData.games_chat_promo_enabled === 'true'}
              onCheckedChange={(v) => handleChange('games_chat_promo_enabled', String(v))}
            />
            {formData.games_chat_promo_enabled === 'true' && (
              <>
                <div className="space-y-1">
                  <Label className="text-slate-600 text-xs">Tekst przed linkiem</Label>
                  <Input
                    value={formData.games_chat_promo_text || ''}
                    onChange={(e) => handleChange('games_chat_promo_text', e.target.value)}
                    className="bg-white border-purple-200"
                    maxLength={120}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-slate-600 text-xs">Link (URL — wyświetlany jako tekst)</Label>
                  <Input
                    value={formData.games_chat_promo_url || ''}
                    onChange={(e) => handleChange('games_chat_promo_url', e.target.value)}
                    className="bg-white border-purple-200 font-mono text-xs"
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-slate-600 text-xs">Powtórz co (minuty) w trakcie gry</Label>
                  <Input
                    type="number"
                    min={1}
                    max={180}
                    value={formData.games_chat_promo_interval_min || '15'}
                    onChange={(e) => handleChange('games_chat_promo_interval_min', e.target.value)}
                    className="bg-white border-purple-200 w-28"
                  />
                </div>
                <AdminToggleRow
                  accent="purple"
                  label="Wyślij także na początku gry"
                  checked={formData.games_chat_promo_on_start !== 'false'}
                  onCheckedChange={(v) => handleChange('games_chat_promo_on_start', String(v))}
                />
              </>
            )}
          </div>

          {[
            { key: 'games_enabled', label: '🎮 Sekcja gier (wszystkie)' },
            { key: 'games_chat_enabled', label: '💬 Chat w grach multiplayer' },
            { key: 'games_pre_ad_enabled', label: '📢 Reklama przed grą solo' },
            { key: 'games_pre_ad_show_multiplayer', label: '⚔️ Reklama przed grą multiplayer' },
            { key: 'quiz_enabled', label: '🧠 Quiz wiedzy ogólnej' },
            { key: 'memory_enabled', label: '🃏 Memory (pary kart)' },
            { key: 'minesweeper_enabled', label: '💣 Saper (Minesweeper)' },
            { key: 'snake_enabled', label: '🐍 Snake' },
            { key: 'pasjans_enabled', label: '🂡 Pasjans (solo Klondike)' },
            { key: 'kulki_solo_enabled', label: '🎯 Kulki (solo)' },
            { key: 'scratch_enabled', label: '🎰 Zdrapka' },
          ].map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between p-3 rounded-lg bg-slate-100/80 border border-purple-200">
              <span className="text-slate-600">{label}</span>
              <AdminSwitch
                checked={formData[key] === 'true'}
                onCheckedChange={(checked) => handleChange(key, String(checked))}
              />
            </div>
          ))}

          <div className="mt-4 space-y-3 p-4 rounded-xl bg-blue-500/5 border border-blue-500/20">
            <p className="text-blue-700 text-sm font-medium">Google AdSense (wydawca)</p>
            <p className="text-xs text-slate-600">
              Strona główna oraz opcjonalnie ekran przed grą. Przychód AdSense <strong>nie jest dzielony</strong> z użytkownikami — bez netPunktów za samą reklamę Google.
            </p>
            <div className="flex items-center gap-2">
              <AdminSwitch checked={formData.adsense_enabled === 'true'} onCheckedChange={v => handleChange('adsense_enabled', String(v))} />
              <Label className="text-slate-600 text-sm">Włącz jednostki AdSense w aplikacji</Label>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">AdSense Client ID (ca-pub-...)</Label>
              <Input value={formData.adsense_client || ''} onChange={e => handleChange('adsense_client', e.target.value)}
                className="bg-slate-100 border-blue-500/30 text-slate-900" placeholder="ca-pub-1234567890123456" />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Slot — strona główna</Label>
              <Input value={formData.adsense_slot_landing || ''} onChange={e => handleChange('adsense_slot_landing', e.target.value)}
                className="bg-slate-100 border-blue-500/30 text-slate-900" placeholder="ID jednostki display" />
              <div className="flex items-center gap-2">
                <AdminSwitch checked={formData.adsense_show_landing !== 'false'} onCheckedChange={v => handleChange('adsense_show_landing', String(v))} />
                <Label className="text-slate-600 text-sm">Pokaż na stronie głównej (goście)</Label>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-100 border border-slate-300 text-xs text-slate-600 space-y-2">
              <p className="font-medium text-slate-800">ads.txt</p>
              <p>Umieść w <code className="text-slate-800">public/ads.txt</code> na serwerze (VPS):</p>
              <code className="block p-2 bg-white rounded border text-[11px] select-all break-all">
                google.com, pub-{(formData.adsense_client || '').replace(/^ca-pub-/i, '') || 'NUMER_Z_PANELU'}, DIRECT, f08c47fec0942fa0
              </code>
              <Label className="text-slate-600">Dodatkowe linie (opcjonalnie)</Label>
              <Input value={formData.adsense_ads_txt_extra || ''} onChange={e => handleChange('adsense_ads_txt_extra', e.target.value)}
                className="bg-white border-slate-300 text-slate-900 text-xs font-mono" placeholder="partner.com, pub-..., DIRECT, ..." />
            </div>
          </div>

          {/* Pre-game ad config */}
          {formData.games_pre_ad_enabled === 'true' && (
            <div className="mt-4 space-y-4 p-4 rounded-xl bg-amber-500/5 border border-amber-500/20">
              <p className="text-amber-600 text-sm font-medium flex items-center gap-2">
                <ExternalLink className="w-4 h-4" /> Konfiguracja reklam przed grami
              </p>

              {/* Ad source selector */}
              <div className="space-y-2">
                <Label className="text-slate-600">Źródło reklamy</Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { val: 'admitad', label: 'Admitad (PL)', desc: 'Oferty z katalogu afiliacji — zalecane' },
                    { val: 'mylead', label: 'MyLead', desc: 'Katalog ofert MyLead' },
                    { val: 'affiliate', label: 'Oba sieci', desc: 'Admitad + MyLead z katalogu' },
                    { val: 'banners', label: 'Bannery własne', desc: 'Rotacja GameBanner' },
                    { val: 'adsense', label: 'Google AdSense', desc: 'Jednostka display Google' },
                    { val: 'tradedoubler', label: 'Tradedoubler', desc: 'Pojedynczy link TD' },
                  ].map(opt => (
                    <button key={opt.val} type="button"
                      onClick={() => handleChange('games_pre_ad_source', opt.val)}
                      className={`p-3 rounded-lg text-center border transition-all ${
                        formData.games_pre_ad_source === opt.val
                          ? 'bg-purple-100 border-purple-500 text-slate-900'
                          : 'bg-slate-100/80 border-slate-300 text-slate-500 hover:border-slate-300'
                      }`}>
                      <p className="text-sm font-medium">{opt.label}</p>
                      <p className="text-xs mt-0.5 opacity-70">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Duration */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-slate-600">Czas wyświetlania (sekundy)</Label>
                  <Input type="number" min="3" max="60"
                    value={formData.games_pre_ad_duration || '8'}
                    onChange={e => handleChange('games_pre_ad_duration', e.target.value)}
                    className="bg-slate-100 border-purple-200 text-slate-900" />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-600">Max reklam / dzień / użytkownik</Label>
                  <Input type="number" min="5" max="100"
                    value={formData.games_pre_ad_max_daily || '40'}
                    onChange={e => handleChange('games_pre_ad_max_daily', e.target.value)}
                    className="bg-slate-100 border-purple-200 text-slate-900" />
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex items-center justify-between flex-1 p-3 rounded-lg bg-slate-100/80 border border-purple-200">
                  <div>
                    <p className="text-slate-700 text-sm font-medium">Wymagaj obejrzenia do końca</p>
                    <p className="text-xs text-slate-500">Przycisk „Kontynuuj grę” dopiero po odliczeniu</p>
                  </div>
                  <AdminSwitch checked={formData.games_pre_ad_must_watch !== 'false'} onCheckedChange={v => handleChange('games_pre_ad_must_watch', String(v))} />
                </div>
                <div className="flex items-center justify-between flex-1 p-3 rounded-lg bg-slate-100/80 border border-slate-300">
                  <div>
                    <p className="text-slate-700 text-sm font-medium">Zezwól na pominięcie</p>
                    <p className="text-xs text-slate-500">Tylko gdy wyłączysz wymóg obejrzenia</p>
                  </div>
                  <AdminSwitch
                    checked={formData.games_pre_ad_allow_skip === 'true'}
                    disabled={formData.games_pre_ad_must_watch !== 'false'}
                    onCheckedChange={v => handleChange('games_pre_ad_allow_skip', String(v))}
                  />
                </div>
              </div>
              {['admitad', 'mylead', 'affiliate'].includes(formData.games_pre_ad_source) && (
                <div className="p-3 rounded-lg bg-violet-500/5 border border-violet-200 text-xs text-slate-600 space-y-1">
                  <p className="font-medium text-violet-800">Katalog Admitad / MyLead</p>
                  <p>Oferty bierze z <strong>Sklep afiliacyjny → Import</strong>. Publikuj zatwierdzone oferty (status active), najlepiej oznaczone jako wyróżnione — rotują się przed grą z linkiem tracking i subid.</p>
                </div>
              )}

              {/* AdSense config */}
              {formData.games_pre_ad_source === 'adsense' && (
                <div className="space-y-3 p-3 rounded-lg bg-blue-500/5 border border-blue-500/20">
                  <p className="text-blue-600 text-xs font-medium">Google AdSense — przed grą</p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Używa Client ID z sekcji „AdSense (wydawca)” powyżej. Wyświetla się przed startem solo / multiplayer po odliczeniu czasu.
                  </p>
                  <div className="space-y-2">
                    <Label className="text-slate-600">Ad Slot ID (pregame)</Label>
                    <Input value={formData.adsense_slot_pregame || ''} onChange={e => handleChange('adsense_slot_pregame', e.target.value)}
                      className="bg-slate-100 border-blue-500/30 text-slate-900" placeholder="np. 1234567890" />
                  </div>
                </div>
              )}

              {/* Tradedoubler config */}
              {formData.games_pre_ad_source === 'tradedoubler' && (
                <div className="space-y-3 p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/20">
                  <p className="text-emerald-600 text-xs font-medium">Tradedoubler</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-slate-600">ID programu (p)</Label>
                      <Input value={formData.games_td_program_id || ''} onChange={e => handleChange('games_td_program_id', e.target.value)}
                        className="bg-slate-100 border-emerald-500/30 text-slate-900" placeholder="np. 304455" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-600">Site ID (a)</Label>
                      <Input value={formData.td_site_id || ''} onChange={e => handleChange('td_site_id', e.target.value)}
                        className="bg-slate-100 border-emerald-500/30 text-slate-900" placeholder="np. 3369379" />
                      <p className="text-xs text-slate-500">Twoj ID strony w Tradedoubler</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-600">Tytuł reklamy</Label>
                    <Input value={formData.games_pre_ad_title || ''} onChange={e => handleChange('games_pre_ad_title', e.target.value)}
                      className="bg-slate-100 border-emerald-500/30 text-slate-900" placeholder="Sprawdź naszych partnerów!" />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-600">Link docelowy (opcjonalne, nadpisuje TD)</Label>
                    <Input value={formData.games_pre_ad_url || ''} onChange={e => handleChange('games_pre_ad_url', e.target.value)}
                      className="bg-slate-100 border-emerald-500/30 text-slate-900" placeholder="https://..." />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-600">Grafika (URL obrazka, opcjonalne)</Label>
                    <Input value={formData.games_pre_ad_image || ''} onChange={e => handleChange('games_pre_ad_image', e.target.value)}
                      className="bg-slate-100 border-emerald-500/30 text-slate-900" placeholder="https://..." />
                  </div>
                </div>
              )}

              {/* Banners info */}
              {formData.games_pre_ad_source === 'banners' && (
                <div className="p-3 rounded-lg bg-purple-500/5 border border-purple-200">
                  <p className="text-purple-600 text-xs">Banery rotacyjne są zarządzane w panelu <strong>Bannery pre-game</strong>. Dodaj tam banery z linkami i grafikami, a beda sie pojawiac losowo przed kazda gra.</p>
                </div>
              )}
            </div>
          )}

          {/* Scratch card daily limit */}
          <div className="mt-4 p-4 rounded-xl bg-yellow-500/5 border border-yellow-500/20 space-y-2">
            <p className="text-yellow-600 text-sm font-semibold flex items-center gap-2">🎰 Zdrapka — ustawienia</p>
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <Label className="text-slate-600 text-sm">Liczba zdrapek dziennie</Label>
                <p className="text-slate-500 text-xs">Ile razy gracz może zagrać w zdrapkę każdego dnia</p>
              </div>
              <Input
                type="number" min="1" max="20"
                value={formData.scratch_daily_limit || '3'}
                onChange={e => handleChange('scratch_daily_limit', e.target.value)}
                className="bg-slate-100 border-yellow-500/30 text-slate-900 w-24 text-center"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Landing page content */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Globe className="w-5 h-5 text-cyan-600" />
            Strona główna — treści
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <AdminLandingBannerEditor />
          <p className="text-slate-500 text-sm border-t border-purple-100 pt-4">
            Poniżej: sekcja CTA na dole strony. Baner i karuzela metod zarobku — zapis osobnym przyciskiem w sekcji powyżej.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-slate-600">Sekcja CTA — tytuł</Label>
              <Input value={formData.landing_cta_title || ''} onChange={(e) => handleChange('landing_cta_title', e.target.value)} className="bg-slate-100 border-purple-200 text-slate-900" />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Sekcja CTA — opis</Label>
              <Textarea rows={3} value={formData.landing_cta_text || ''} onChange={(e) => handleChange('landing_cta_text', e.target.value)} className="bg-slate-100 border-purple-200 text-slate-900" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Section Toggles */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Shield className="w-5 h-5 text-cyan-600" />
            Działy strony — włącz/wyłącz
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-slate-500 text-sm mb-2">Włącz lub wyłącz poszczególne sekcje strony. Wyłączone sekcje znikają z menu i nie są dostępne dla użytkowników.</p>
          {[
            { key: 'section_dashboard_enabled', label: 'Panel główny' },
            { key: 'section_earnads_enabled', label: 'Zarabiaj (PTV)' },
            { key: 'section_missions_enabled', label: 'Misje' },
            { key: 'section_financial_center_enabled', label: 'Centrum finansowe' },
            { key: 'section_shop_enabled', label: 'Katalog nagród' },
            { key: 'section_partner_shop_enabled', label: 'Sklep partnerski (AliExpress / Allegro)' },
            { key: 'section_paidshop_enabled', label: 'Sklep płatny (PLN / Stripe)' },
            { key: 'section_ranking_enabled', label: 'Ranking' },
            { key: 'section_cashback_enabled', label: 'Cashback' },
            { key: 'section_battlepass_enabled', label: 'Battle Pass' },
            { key: 'section_games_enabled', label: 'Gry' },
            { key: 'section_tournaments_enabled', label: 'Turnieje' },
            { key: 'section_contests_enabled', label: 'Konkursy' },
            { key: 'financial_contests_banner_enabled', label: 'Baner konkursów w Centrum Finansowym' },
            { key: 'section_referrals_enabled', label: 'Program poleceń' },
            { key: 'section_profile_enabled', label: 'Profil' },
            { key: 'section_contact_enabled', label: 'Kontakt' },
            { key: 'section_advertiser_enabled', label: 'Panel reklamodawcy' },
            { key: 'section_pointshistory_enabled', label: 'Historia netPunktów' },
          ].map(({ key, label }) => (
            <AdminToggleRow
              key={key}
              accent="purple"
              label={label}
              checked={formData[key] === 'true'}
              onCheckedChange={(checked) => handleChange(key, String(checked))}
            />
          ))}
          <AdminToggleRow
            accent="purple"
            label="Moderacja czatu w grach"
            description="Serwerowa cenzura przekleństw, linków i spamu w czacie multiplayer (bez zewnętrznego AI)"
            checked={formData.games_chat_ai_moderation !== 'false'}
            onCheckedChange={(checked) => handleChange('games_chat_ai_moderation', String(checked))}
          />
        </CardContent>
      </Card>

      {/* ComperiaLead.pl — Centrum finansowe */}
      <Card className="bg-slate-200/500 border-sky-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Landmark className="w-5 h-5 text-sky-600" />
            Integracja ComperiaLead.pl
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <AdminToggleRow
            accent="sky"
            label="Integracja ComperiaLead włączona"
            description="Oferty z API w Centrum finansowym (nagłówek X-Auth-Token)"
            checked={formData.cl_enabled === 'true'}
            onCheckedChange={(checked) => handleChange('cl_enabled', String(checked))}
          />
          {formData.cl_enabled === 'true' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-lg bg-sky-500/5 border border-sky-200">
                <div>
                  <Label className="text-slate-900 font-medium text-sm">Źródło danych</Label>
                  <p className="text-slate-500 text-xs">Domyślnie API; XML tylko jako zapas lub tryb legacy</p>
                </div>
                <select
                  className="text-sm border border-sky-200 rounded-md px-2 py-1 bg-slate-100"
                  value={formData.cl_data_source || 'api'}
                  onChange={(e) => handleChange('cl_data_source', e.target.value)}
                >
                  <option value="api">API (zalecane)</option>
                  <option value="xml">Tylko XML</option>
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-slate-600">Baza URL API</Label>
                  <Input
                    value={formData.cl_api_base_url || ''}
                    onChange={(e) => handleChange('cl_api_base_url', e.target.value)}
                    className="bg-slate-100 border-sky-200 text-slate-900 font-mono text-xs"
                    placeholder="https://finapi.comperialead.pl"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-600">Domena wydawcy (Plugin-Domain)</Label>
                  <Input
                    value={formData.cl_publisher_domain || ''}
                    onChange={(e) => handleChange('cl_publisher_domain', e.target.value)}
                    className="bg-slate-100 border-sky-200 text-slate-900 font-mono text-xs"
                    placeholder="https://twoja-domena.pl"
                  />
                  <p className="text-xs text-slate-500">Ta sama domena co w panelu ComperiaLead → Moje domeny</p>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-slate-600 text-sm">Wspólny token API (opcjonalnie)</Label>
                <Input
                  type="password"
                  value={formData.cl_api_token || ''}
                  onChange={(e) => handleChange('cl_api_token', e.target.value)}
                  className="bg-slate-100 border-sky-200 text-slate-900 font-mono text-xs"
                  placeholder="X-Auth-Token z panelu API — wypełni puste kategorie przy zapisie"
                />
              </div>

              <div className="p-3 rounded-lg bg-sky-500/5 border border-sky-200 space-y-2">
                <p className="text-xs text-slate-600">
                  Endpoint:{' '}
                  <code className="text-sky-800">/publishers/financial-products-api/getdata</code>{' '}
                  (jak System Partnerski). Klucze per kategoria poniżej.
                </p>
                {[
                  ['cl_api_key_kredyt_gotowkowy', 'Kredyt gotówkowy'],
                  ['cl_api_key_kredyt_konsolidacyjny', 'Kredyt konsolidacyjny'],
                  ['cl_api_key_konto_osobiste', 'Konto osobiste'],
                  ['cl_api_key_konto_firmowe', 'Konto firmowe'],
                  ['cl_api_key_konto_oszczednosciowe', 'Konto oszczędnościowe'],
                  ['cl_api_key_lokata', 'Lokata'],
                  ['cl_api_key_kredyt_hipoteczny', 'Kredyt hipoteczny'],
                ].map(([key, label]) => (
                  <div key={key} className="space-y-1">
                    <Label className="text-slate-600 text-xs">{label}</Label>
                    <Input
                      type="password"
                      value={formData[key] || ''}
                      onChange={(e) => handleChange(key, e.target.value)}
                      className="bg-slate-100 border-sky-200 text-slate-900 font-mono text-xs"
                      placeholder="Token API kategorii"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <Label className="text-slate-600">Zapasowy URL feedu XML (opcjonalnie)</Label>
                <Input
                  type="password"
                  value={formData.cl_xml_feed_url || ''}
                  onChange={(e) => handleChange('cl_xml_feed_url', e.target.value)}
                  className="bg-slate-100 border-sky-200 text-slate-900 font-mono text-xs"
                  placeholder="Używany gdy API nie zwróci ofert lub tryb „Tylko XML”"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-slate-600">Nazwa wyświetlana</Label>
                  <Input
                    value={formData.cl_display_name || ''}
                    onChange={(e) => handleChange('cl_display_name', e.target.value)}
                    className="bg-slate-100 border-sky-200 text-slate-900"
                    placeholder="ComperiaLead.pl"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-600">Parametr śledzenia (subid)</Label>
                  <Input
                    value={formData.cl_referral_param || ''}
                    onChange={(e) => handleChange('cl_referral_param', e.target.value)}
                    className="bg-slate-100 border-sky-200 text-slate-900"
                    placeholder="subid"
                  />
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                className="border-sky-300 text-sky-900"
                disabled={saveClOnly.isPending}
                onClick={() => saveClOnly.mutate()}
              >
                {saveClOnly.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Zapisz tylko ComperiaLead'}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* SystemPartnerski.pl Integration */}
      <Card className="bg-slate-200/500 border-emerald-500/20">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Landmark className="w-5 h-5 text-emerald-600" />
            Integracja SystemPartnerski.pl
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-lg bg-emerald-500/5 border border-emerald-500/20">
            <div>
              <Label className="text-slate-900 font-medium">Integracja włączona</Label>
              <p className="text-slate-500 text-sm">Pobiera realne oferty finansowe z API SystemPartnerski.pl</p>
            </div>
            <AdminSwitch
              checked={formData.sp_enabled === 'true'}
              onCheckedChange={(checked) => handleChange('sp_enabled', String(checked))}
            />
          </div>
          {formData.sp_enabled === 'true' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="text-slate-600">Domena wydawcy (do linków lead)</Label>
                <Input
                  value={formData.sp_publisher_domain || ''}
                  onChange={(e) => handleChange('sp_publisher_domain', e.target.value)}
                  className="bg-slate-100 border-emerald-500/30 text-slate-900"
                  placeholder="https://kamykk1.produktyfinansowe.pl"
                />
                <p className="text-xs text-slate-500">Domyślna domena do budowania pełnych linków produktów</p>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/10">
                <div>
                  <Label className="text-slate-900 font-medium text-sm">Automatyczna synchronizacja ofert</Label>
                  <p className="text-slate-500 text-xs">Pobieraj oferty z API SystemPartnerski.pl automatycznie</p>
                </div>
                <AdminSwitch
                  checked={formData.sp_auto_sync_enabled === 'true'}
                  onCheckedChange={(checked) => handleChange('sp_auto_sync_enabled', String(checked))}
                />
              </div>

              <div className="space-y-2">
                <Label className="text-slate-600 text-sm">Jeden klucz dla wszystkich kategorii (opcjonalnie)</Label>
                <Input
                  type="password"
                  value={formData.sp_api_token || ''}
                  onChange={(e) => handleChange('sp_api_token', e.target.value)}
                  className="bg-slate-100 border-emerald-500/30 text-slate-900 font-mono text-xs"
                  placeholder="Jeśli masz jeden token — wypełni puste pola kategorii przy „Zapisz tylko SystemPartnerski”"
                />
              </div>

              <div className="p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/10">
                <p className="text-xs text-slate-500">
                  Każda z 7 kategorii produktowych ma swój własny klucz API (nagłówek <code className="text-emerald-300">X-Auth-Token</code>).
                  Oferty są pobierane z endpointu <code className="text-emerald-300">api.systempartnerski.pl/publishers/financial-products-api/getdata</code>.
                  Klucze są bezpiecznie przechowywane i niewidoczne dla użytkowników.
                  Puste pola hasła przy zapisie <strong>nie kasują</strong> istniejących kluczy w bazie — wpisz wartość tylko przy zmianie.
                  Po wejściu w ustawienia klucze ładują się osobno (1–2 s); jeśli pola są puste, użyj „Zapisz tylko SystemPartnerski” po wklejeniu kluczy.
                </p>
              </div>

              <div className="pt-3 border-t border-emerald-500/10">
                <p className="text-sm text-slate-600 mb-3 font-medium flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  Klucze API per kategoria (X-Auth-Token)
                </p>
                <div className="space-y-3">
                  {[
                    { key: 'sp_api_key_kredyt_gotowkowy', label: 'Kredyty gotówkowe' },
                    { key: 'sp_api_key_kredyt_konsolidacyjny', label: 'Kredyty konsolidacyjne' },
                    { key: 'sp_api_key_konto_osobiste', label: 'Konta osobiste' },
                    { key: 'sp_api_key_konto_firmowe', label: 'Konta firmowe' },
                    { key: 'sp_api_key_konto_oszczednosciowe', label: 'Konta oszczędnościowe' },
                    { key: 'sp_api_key_lokata', label: 'Lokaty' },
                    { key: 'sp_api_key_kredyt_hipoteczny', label: 'Kredyty hipoteczne' },
                  ].map(({ key, label }) => (
                    <div key={key} className="grid grid-cols-1 md:grid-cols-3 gap-2 items-end">
                      <div className="md:col-span-1">
                        <Label className="text-slate-500 text-xs">{label}</Label>
                      </div>
                      <div className="md:col-span-2">
                        <Input
                          type="password"
                          value={formData[key] || ''}
                          onChange={(e) => handleChange(key, e.target.value)}
                          className="bg-slate-100 border-emerald-500/30 text-slate-900 font-mono text-xs h-9"
                          placeholder={`Klucz API — ${label}`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-emerald-500/10">
                <p className="text-sm text-slate-600 mb-3 font-medium">Klucz API statystyk</p>
                <Input
                  type="password"
                  value={formData.sp_api_key_stats || ''}
                  onChange={(e) => handleChange('sp_api_key_stats', e.target.value)}
                  className="bg-slate-100 border-emerald-500/30 text-slate-900 font-mono text-xs h-9"
                  placeholder="Klucz API statystyk SystemPartnerski"
                />
                <p className="text-xs text-slate-500 mt-1">Używany do pobierania statystyk wydawcy z API</p>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="border-emerald-500 text-emerald-800"
                  disabled={saveSpOnly.isPending}
                  onClick={() => saveSpOnly.mutate()}
                >
                  {saveSpOnly.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Zapisz tylko SystemPartnerski'}
                </Button>
                <Button
                  type="button"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={testSpConnection.isPending}
                  onClick={() => testSpConnection.mutate()}
                >
                  {testSpConnection.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  Sprawdź połączenie SP
                </Button>
              </div>
              {spTestResult && (
                <p
                  role="status"
                  className={`text-sm rounded-lg p-3 border ${
                    spTestResult.status === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : spTestResult.status === 'error'
                        ? 'bg-red-50 border-red-200 text-red-900'
                        : spTestResult.status === 'loading'
                          ? 'bg-slate-50 border-slate-200 text-slate-700'
                          : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  {spTestResult.message}
                </p>
              )}

              <div className="pt-3 border-t border-emerald-500/10">
                <p className="text-sm text-slate-600 mb-3 font-medium">netPunktów za potwierdzoną konwersję (wg kategorii)</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Kredyt gotówkowy</Label>
                    <Input
                      type="number"
                      min="0"
                      value={formData.sp_points_kredyt_gotowkowy || ''}
                      onChange={(e) => handleChange('sp_points_kredyt_gotowkowy', e.target.value)}
                      className="bg-slate-100 border-emerald-500/30 text-slate-900 h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Kredyt konsolidacyjny</Label>
                    <Input
                      type="number"
                      min="0"
                      value={formData.sp_points_kredyt_konsolidacyjny || ''}
                      onChange={(e) => handleChange('sp_points_kredyt_konsolidacyjny', e.target.value)}
                      className="bg-slate-100 border-emerald-500/30 text-slate-900 h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Konto osobiste</Label>
                    <Input
                      type="number"
                      min="0"
                      value={formData.sp_points_konto_osobiste || ''}
                      onChange={(e) => handleChange('sp_points_konto_osobiste', e.target.value)}
                      className="bg-slate-100 border-emerald-500/30 text-slate-900 h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Konto firmowe</Label>
                    <Input
                      type="number"
                      min="0"
                      value={formData.sp_points_konto_firmowe || ''}
                      onChange={(e) => handleChange('sp_points_konto_firmowe', e.target.value)}
                      className="bg-slate-100 border-emerald-500/30 text-slate-900 h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Konto oszczędnościowe</Label>
                    <Input
                      type="number"
                      min="0"
                      value={formData.sp_points_konto_oszczednosciowe || ''}
                      onChange={(e) => handleChange('sp_points_konto_oszczednosciowe', e.target.value)}
                      className="bg-slate-100 border-emerald-500/30 text-slate-900 h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Lokata</Label>
                    <Input
                      type="number"
                      min="0"
                      value={formData.sp_points_lokata || ''}
                      onChange={(e) => handleChange('sp_points_lokata', e.target.value)}
                      className="bg-slate-100 border-emerald-500/30 text-slate-900 h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Kredyt hipoteczny</Label>
                    <Input
                      type="number"
                      min="0"
                      value={formData.sp_points_kredyt_hipoteczny || ''}
                      onChange={(e) => handleChange('sp_points_kredyt_hipoteczny', e.target.value)}
                      className="bg-slate-100 border-emerald-500/30 text-slate-900 h-9"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tradedoubler Integration */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Globe className="w-5 h-5 text-emerald-600" />
            Integracja Tradedoubler
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-900 font-medium">Automatyczne oferty Tradedoubler</p>
              <p className="text-slate-500 text-sm">Śledzenie konwersji i naliczanie netPunktów przez postback</p>
            </div>
            <AdminSwitch
              checked={formData.td_enabled === 'true'}
              onCheckedChange={(checked) => handleChange('td_enabled', String(checked))}
            />
          </div>
          {formData.td_enabled === 'true' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-slate-600">Site ID (a=)</Label>
                  <Input
                    value={formData.td_site_id || ''}
                    onChange={(e) => handleChange('td_site_id', e.target.value)}
                    className="bg-slate-100 border-purple-200 text-slate-900"
                    placeholder="np. 1234567"
                  />
                  <p className="text-xs text-slate-500">Twój identyfikator strony w Tradedoubler</p>
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-600">API Token</Label>
                  <Input
                    type="password"
                    value={formData.td_api_token || ''}
                    onChange={(e) => handleChange('td_api_token', e.target.value)}
                    className="bg-slate-100 border-purple-200 text-slate-900"
                    placeholder="Token API z panelu Tradedoubler"
                  />
                  <p className="text-xs text-slate-500">Do pobierania ofert i kodów rabatowych</p>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Sekret postback</Label>
                <Input
                  type="password"
                  value={formData.td_postback_secret || ''}
                  onChange={(e) => handleChange('td_postback_secret', e.target.value)}
                  className="bg-slate-100 border-purple-200 text-slate-900 w-full"
                  placeholder="Sekret do weryfikacji postbacków"
                />
                <p className="text-xs text-slate-500">
                  Używany gdy w <strong>Programy partnerskie → TradeDoubler</strong> pole API Secret jest puste. Nagłówek{' '}
                  <code className="text-cyan-600">X-Postback-Secret</code> lub POST body. URL:{' '}
                  <code className="text-cyan-600">…/partner-postback?partner=tradedoubler</code>
                </p>
              </div>
              <div className="pt-3 border-t border-purple-500/10">
                <p className="text-sm text-slate-600 mb-3 font-medium">ID programów partnerskich (p=)</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Kredyt gotówkowy</Label>
                    <Input
                      value={formData.td_program_loan || ''}
                      onChange={(e) => handleChange('td_program_loan', e.target.value)}
                      className="bg-slate-100 border-purple-200 text-slate-900 h-9"
                      placeholder="Program ID"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Konto osobiste</Label>
                    <Input
                      value={formData.td_program_account || ''}
                      onChange={(e) => handleChange('td_program_account', e.target.value)}
                      className="bg-slate-100 border-purple-200 text-slate-900 h-9"
                      placeholder="Program ID"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Karta kredytowa</Label>
                    <Input
                      value={formData.td_program_credit_card || ''}
                      onChange={(e) => handleChange('td_program_credit_card', e.target.value)}
                      className="bg-slate-100 border-purple-200 text-slate-900 h-9"
                      placeholder="Program ID"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Ubezpieczenie</Label>
                    <Input
                      value={formData.td_program_insurance || ''}
                      onChange={(e) => handleChange('td_program_insurance', e.target.value)}
                      className="bg-slate-100 border-purple-200 text-slate-900 h-9"
                      placeholder="Program ID"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Kredyt hipoteczny</Label>
                    <Input
                      value={formData.td_program_mortgage || ''}
                      onChange={(e) => handleChange('td_program_mortgage', e.target.value)}
                      className="bg-slate-100 border-purple-200 text-slate-900 h-9"
                      placeholder="Program ID"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Lokaty / inwestycje</Label>
                    <Input
                      value={formData.td_program_investment || ''}
                      onChange={(e) => handleChange('td_program_investment', e.target.value)}
                      className="bg-slate-100 border-purple-200 text-slate-900 h-9"
                      placeholder="Program ID"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Rejestracja (signup)</Label>
                    <Input
                      value={formData.td_program_signup || ''}
                      onChange={(e) => handleChange('td_program_signup', e.target.value)}
                      className="bg-slate-100 border-purple-200 text-slate-900 h-9"
                      placeholder="Program ID"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Sprzedaż (sale)</Label>
                    <Input
                      value={formData.td_program_sale || ''}
                      onChange={(e) => handleChange('td_program_sale', e.target.value)}
                      className="bg-slate-100 border-purple-200 text-slate-900 h-9"
                      placeholder="Program ID"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Lead</Label>
                    <Input
                      value={formData.td_program_lead || ''}
                      onChange={(e) => handleChange('td_program_lead', e.target.value)}
                      className="bg-slate-100 border-purple-200 text-slate-900 h-9"
                      placeholder="Program ID"
                    />
                  </div>
                </div>
              </div>
              <div className="p-4 rounded-lg bg-emerald-100 border border-emerald-500/20">
                <p className="text-xs text-slate-500">
                  Linki śledzące są budowane automatycznie w formacie:
                  <code className="text-cyan-600 block mt-1">https://clk.tradedoubler.com/click?p=PROGRAM_ID&amp;a=SITE_ID&amp;epi=KOD_REF</code>
                  gdzie KOD_REF to kod polecający użytkownika. Postback nagradza punktami
                  automatycznie po potwierdzeniu konwersji przez Tradedoubler.
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Affiliate Network Integration */}
      <Card className="bg-slate-200/500 border-orange-500/20">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-orange-600" />
            Sklep partnerski — AliExpress, Allegro (Admitad / MyLead / TradeDoubler)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-3 rounded-lg bg-orange-500/5 border border-orange-500/10">
            <p className="text-xs text-slate-500">
              Import promocji i linków z Admitad, MyLead i TradeDoubler (AliExpress + Allegro). Nowe pozycje trafiają do kolejki
              w panelu „Sklep partnerski”, a po akceptacji do katalogu punktowego. Zamówienia użytkowników
              zatwierdzasz ręcznie i składasz przez link śledzący (subid = id zamówienia). Użytkownik płaci
              <strong> wyłącznie punktami</strong> (strona /PartnerShop). Sklep płatny (/PaidShop) to osobna ścieżka — tylko PLN.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1 md:col-span-2">
              <Label className="text-slate-500 text-xs">Tytuł strony sklepu partnerskiego</Label>
              <Input
                value={formData.partner_shop_title || 'Sklep partnerski'}
                onChange={(e) => handleChange('partner_shop_title', e.target.value)}
                className="bg-slate-100 border-orange-500/30 text-slate-900"
              />
            </div>
            <AdminToggleRow
              accent="orange"
              label="Widoczny AliExpress"
              description="Sekcja na stronie /PartnerShop"
              checked={formData.partner_shop_aliexpress_enabled !== 'false'}
              onCheckedChange={(v) => handleChange('partner_shop_aliexpress_enabled', String(v))}
            />
            <AdminToggleRow
              accent="orange"
              label="Widoczny Allegro"
              description="Sekcja na stronie /PartnerShop"
              checked={formData.partner_shop_allegro_enabled !== 'false'}
              onCheckedChange={(v) => handleChange('partner_shop_allegro_enabled', String(v))}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-slate-600">Aktywna sieć afiliacyjna</Label>
              <select
                value={formData.affiliate_active_network || 'admitad'}
                onChange={(e) => handleChange('affiliate_active_network', e.target.value)}
                className="w-full bg-slate-100 border border-orange-500/30 text-slate-900 rounded-md px-3 py-2"
              >
                <option value="admitad">Admitad</option>
                <option value="mylead">MyLead</option>
                <option value="both">Obie sieci</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Domyślna cena w punktach</Label>
              <Input
                type="number" min="1"
                value={formData.affiliate_default_points_price || '500'}
                onChange={(e) => handleChange('affiliate_default_points_price', e.target.value)}
                className="bg-slate-100 border-orange-500/30 text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AdminToggleRow
              accent="orange"
              label="Automatyczna synchronizacja"
              description="Pobieraj oferty cyklicznie"
              checked={formData.affiliate_sync_enabled === 'true'}
              onCheckedChange={(v) => handleChange('affiliate_sync_enabled', String(v))}
            />
            <AdminToggleRow
              accent="orange"
              label="Publikuj nowe od razu"
              description="Wyłączone = kolejka „Do akceptacji” (zalecane)"
              checked={formData.affiliate_auto_import_enabled === 'true'}
              onCheckedChange={(v) => handleChange('affiliate_auto_import_enabled', String(v))}
            />
            <AdminToggleRow
              accent="orange"
              className="md:col-span-2"
              label="Import TradeDoubler do sklepu"
              description="Kupony TD dla programów Allegro / AliExpress (token VOUCHERS + site ID jak w Cashback)"
              checked={formData.affiliate_sync_tradedoubler !== 'false'}
              onCheckedChange={(v) => handleChange('affiliate_sync_tradedoubler', String(v))}
            />
          </div>

          {/* Admitad credentials */}
          <div className="pt-3 border-t border-orange-500/10">
            <p className="text-sm text-slate-600 mb-3 font-medium flex items-center gap-2">
              <Globe className="w-4 h-4 text-orange-600" /> Admitad — dane API
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Client ID</Label>
                <Input
                  value={formData.admitad_client_id || ''}
                  onChange={(e) => handleChange('admitad_client_id', e.target.value)}
                  className="bg-slate-100 border-orange-500/30 text-slate-900 font-mono text-xs h-9"
                  placeholder="Admitad client_id"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Client Secret</Label>
                <Input
                  type="password"
                  value={formData.admitad_client_secret || ''}
                  onChange={(e) => handleChange('admitad_client_secret', e.target.value)}
                  className="bg-slate-100 border-orange-500/30 text-slate-900 font-mono text-xs h-9"
                  placeholder="Admitad client_secret"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">ID kampanii AliExpress (Admitad)</Label>
                <Input
                  value={formData.admitad_aliexpress_campaign_id || ''}
                  onChange={(e) => handleChange('admitad_aliexpress_campaign_id', e.target.value)}
                  className="bg-slate-100 border-orange-500/30 text-slate-900 font-mono text-xs h-9"
                  placeholder="np. 12345"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">ID kampanii Allegro (Admitad)</Label>
                <Input
                  value={formData.admitad_allegro_campaign_id || ''}
                  onChange={(e) => handleChange('admitad_allegro_campaign_id', e.target.value)}
                  className="bg-slate-100 border-orange-500/30 text-slate-900 font-mono text-xs h-9"
                  placeholder="ID programu Allegro"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">OAuth2 scope</Label>
                <Input
                  value={formData.admitad_scope || ''}
                  onChange={(e) => handleChange('admitad_scope', e.target.value)}
                  className="bg-slate-100 border-orange-500/30 text-slate-900 font-mono text-xs h-9"
                  placeholder="coupons advcampaigns websites"
                />
              </div>
            </div>
          </div>

          {/* MyLead credentials */}
          <div className="pt-3 border-t border-orange-500/10">
            <p className="text-sm text-slate-600 mb-3 font-medium flex items-center gap-2">
              <Globe className="w-4 h-4 text-orange-600" /> MyLead — dane API
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">API Key</Label>
                <Input
                  type="password"
                  value={formData.mylead_api_key || ''}
                  onChange={(e) => handleChange('mylead_api_key', e.target.value)}
                  className="bg-slate-100 border-orange-500/30 text-slate-900 font-mono text-xs h-9"
                  placeholder="MyLead API key"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Kampania AliExpress (MyLead)</Label>
                <Input
                  value={formData.mylead_campaign_id || ''}
                  onChange={(e) => handleChange('mylead_campaign_id', e.target.value)}
                  className="bg-slate-100 border-orange-500/30 text-slate-900 font-mono text-xs h-9"
                  placeholder="opcjonalnie"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Kampania Allegro (MyLead)</Label>
                <Input
                  value={formData.mylead_allegro_campaign_id || ''}
                  onChange={(e) => handleChange('mylead_allegro_campaign_id', e.target.value)}
                  className="bg-slate-100 border-orange-500/30 text-slate-900 font-mono text-xs h-9"
                  placeholder="opcjonalnie"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1 md:col-span-3">
              <Label className="text-slate-500 text-xs">Wspólny sekret postbacku (fallback)</Label>
              <Input
                type="password"
                value={formData.affiliate_postback_secret || ''}
                onChange={(e) => handleChange('affiliate_postback_secret', e.target.value)}
                className="bg-slate-100 border-orange-500/30 text-slate-900 font-mono text-xs h-9"
                placeholder="Losowy ciąg — parametr ?secret= w URL"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-slate-500 text-xs">Sekret postback Admitad</Label>
              <Input
                type="password"
                value={formData.affiliate_postback_secret_admitad || ''}
                onChange={(e) => handleChange('affiliate_postback_secret_admitad', e.target.value)}
                className="bg-slate-100 border-orange-500/30 text-slate-900 font-mono text-xs h-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-slate-500 text-xs">Sekret postback MyLead</Label>
              <Input
                type="password"
                value={formData.affiliate_postback_secret_mylead || ''}
                onChange={(e) => handleChange('affiliate_postback_secret_mylead', e.target.value)}
                className="bg-slate-100 border-orange-500/30 text-slate-900 font-mono text-xs h-9"
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-orange-500/5 border border-orange-500/10">
            <p className="text-xs text-slate-500">
              Sekret weryfikacji: nagłówek <code className="text-orange-600">X-Postback-Secret</code> lub pole w POST body
              (min. 16 znaków). Wartości z tego formularza są używane przez edge, chyba że na VPS ustawiono{' '}
              <code className="text-orange-600">AFFILIATE_POSTBACK_SECRET</code> (ma pierwszeństwo).<br />
              Admitad: <code className="text-orange-600">…/affiliate-postback?network=admitad</code> ·
              MyLead: <code className="text-orange-600">…/affiliate-postback?network=mylead</code><br />
              Import produktów używa osobno Client ID/Secret Admitad i klucza MyLead (powyżej).
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            disabled={saveAffiliateOnly.isPending}
            onClick={() => saveAffiliateOnly.mutate()}
            className="w-full border-orange-500/40 text-orange-800 hover:bg-orange-500/10"
          >
            {saveAffiliateOnly.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <Save className="w-4 h-4 mr-2" />
            )}
            Zapisz tylko sekcję AliExpress / Admitad / MyLead
          </Button>
        </CardContent>
      </Card>

      {/* Submit */}
      <Button
        type="submit"
        disabled={saveMutation.isPending}
        className="w-full h-12 bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700"
      >
        {saveMutation.isPending ? (
          <Loader2 className="w-5 h-5 animate-spin mr-2" />
        ) : (
          <Save className="w-5 h-5 mr-2" />
        )}
        Zapisz ustawienia
      </Button>
    </form>
  );
}