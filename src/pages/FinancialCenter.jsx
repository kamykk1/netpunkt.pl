import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { supabase, getSupabaseUrl } from '@/lib/supabase';
import {
  fetchPublicFinancialOffers,
  fetchFinancialOffersForUser,
} from '@/lib/fetchFinancialOffers';
import { buildFunctionsUrl, readFunctionsJson, supabaseAuthHeaders, callEdgeFunction } from '@/lib/functionsHttp';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Landmark, CreditCard, PiggyBank, Shield, Home, TrendingUp,
  Coins, CheckCircle2, Clock, XCircle, ExternalLink,
  AlertCircle, Info, Star, Zap, Loader2, Building2, Banknote,
  Wallet, Filter, Award, TrendingDown, FileText,
  Percent, DollarSign, Calendar, ShieldCheck, Briefcase, ArrowDownUp,
  Ticket, UserPlus, RefreshCw,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { openExternalUrl, sanitizeExternalUrl } from '@/lib/safeUrl';
import FinancialEditorialSection from '@/components/financial/FinancialEditorialSection.jsx';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import { useCashbackHeroBanner } from '@/hooks/useCashbackHeroBanner';

function productOutboundUrl(product) {
  return sanitizeExternalUrl(product?.lead_url || product?.tracking_url);
}

const CATEGORY_ICONS = {
  kredyt_gotowkowy: Landmark,
  kredyt_konsolidacyjny: Banknote,
  konto_osobiste: PiggyBank,
  konto_firmowe: Building2,
  konto_oszczednosciowe: Wallet,
  lokata: TrendingUp,
  kredyt_hipoteczny: Home,
};

const ACTION_ICONS = {
  loan: Landmark, credit_card: CreditCard, account: PiggyBank,
  insurance: Shield, mortgage: Home, investment: TrendingUp, signup: Zap,
};

const STATUS_CFG = {
  pending:   { label: 'Oczekuje',     color: 'bg-amber-100 text-amber-600',   icon: Clock },
  confirmed: { label: 'Potwierdzona', color: 'bg-emerald-100 text-emerald-600', icon: CheckCircle2 },
  paid:      { label: 'Wypłacona',    color: 'bg-blue-100 text-blue-600',      icon: Coins },
  rejected:  { label: 'Odrzucona',    color: 'bg-red-100 text-red-500',        icon: XCircle },
};

const CATEGORY_POINTS = {
  kredyt_gotowkowy: 2400, kredyt_konsolidacyjny: 2900,
  konto_osobiste: 1000, konto_firmowe: 1500,
  konto_oszczednosciowe: 750, lokata: 1200, kredyt_hipoteczny: 7200,
};

const TD_CATEGORY_POINTS = {
  loan: 2400, account: 1000, credit_card: 1500, insurance: 1200,
  mortgage: 7200, investment: 1200, signup: 500, sale: 2000, lead: 750,
};

const SORT_OPTIONS = [
  { value: 'recommended', label: 'Polecane', icon: Star },
  { value: 'aprc_asc', label: 'RRSO: od najniższego', icon: Percent },
  { value: 'interest_asc', label: 'Oprocentowanie: od najniższego', icon: TrendingDown },
  { value: 'amount_desc', label: 'Kwota: od najwyższej', icon: DollarSign },
];

function formatPLN(value) {
  if (!value && value !== 0) return '—';
  return new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', maximumFractionDigits: 0 }).format(value);
}

function sortProducts(products, sortBy) {
  if (!products || products.length === 0) return products;
  const sorted = [...products];
  switch (sortBy) {
    case 'aprc_asc':
      return sorted.sort((a, b) => (parseFloat(String(a.aprc ?? '999')) - parseFloat(String(b.aprc ?? '999'))));
    case 'interest_asc':
      return sorted.sort((a, b) => (parseFloat(String(a.interest_rate ?? '999')) - parseFloat(String(b.interest_rate ?? '999'))));
    case 'amount_desc':
      return sorted.sort((a, b) => (parseFloat(String(b.amount_max ?? '0')) - parseFloat(String(a.amount_max ?? '0'))));
    default:
      return sorted; // 'recommended' — already sorted by edge function
  }
}

function DetailRow({ icon: Icon, label, value, accent }) {
  if (value == null || value === '' || value === '—') return null;
  return (
    <div className="flex items-center justify-between py-2 border-b border-slate-200 last:border-0">
      <div className="flex items-center gap-2 text-slate-500 text-sm">
        <Icon className="w-4 h-4 text-slate-500" />
        {label}
      </div>
      <span className={`text-sm font-medium ${accent || 'text-slate-200'}`}>{value}</span>
    </div>
  );
}

function ProductCard({ product, category, onClick, isClicking, onDetails, isBest }) {
  const Icon = CATEGORY_ICONS[category.key] || Landmark;
  const points = category.points || CATEGORY_POINTS[category.key] || 100;

  return (
    <Card className={`bg-white/60 ${isBest ? 'border-emerald-500/40 ring-1 ring-emerald-500/20' : 'border-cyan-200 hover:border-cyan-400/40'} transition-all group overflow-hidden h-full flex flex-col`}>
      {isBest && (
        <div className="bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 border-b border-emerald-500/30 px-4 py-1.5">
          <div className="flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-emerald-600" />
            <span className="text-emerald-600 text-xs font-bold uppercase tracking-wide">Najlepsza oferta</span>
          </div>
        </div>
      )}
      <CardContent className="p-5 flex flex-col flex-1">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            {product.logo_url ? (
              <img src={product.logo_url} alt={product.bank_name}
                className="h-8 rounded bg-white/90 px-1.5 object-contain"
                onError={(e) => { e.target.style.display = 'none'; }} />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-200 flex items-center justify-center">
                <Icon className="w-6 h-6 text-cyan-600" />
              </div>
            )}
          </div>
          <div className="text-right">
            <NetPunktAmount
              value={points}
              className="justify-end text-yellow-600 font-black text-lg"
              numberClassName="text-lg font-black text-yellow-600"
              wordClassName="text-slate-500 text-xs font-normal"
            />
          </div>
        </div>

        <h3 className="text-slate-900 font-bold text-sm mb-0.5 leading-snug">{product.product_name}</h3>
        <p className="text-slate-500 text-xs mb-3">{product.bank_name}</p>

        <div className="space-y-1.5 mb-4 flex-1">
          {product.aprc != null && (
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">RRSO</span>
              <span className="text-cyan-600 font-medium">{product.aprc}%</span>
            </div>
          )}
          {product.interest_rate != null && (
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Oprocentowanie</span>
              <span className="text-cyan-600 font-medium">{product.interest_rate}%</span>
            </div>
          )}
          {product.amount_min != null && product.amount_max != null && (
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Kwota</span>
              <span className="text-slate-600 font-medium">{formatPLN(product.amount_min)} – {formatPLN(product.amount_max)}</span>
            </div>
          )}
          {product.period_min != null && product.period_max != null && (
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Okres</span>
              <span className="text-slate-600 font-medium">{product.period_min}–{product.period_max} m-cy</span>
            </div>
          )}
          {product.management_fee_max != null && (
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Prowadzenie</span>
              <span className="text-slate-600 font-medium">
                {product.management_fee_min === 0 && product.management_fee_max === 0 ? '0 zł' : `${product.management_fee_min}–${product.management_fee_max} zł/m-c`}
              </span>
            </div>
          )}
          {product.bonus && (
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Premia</span>
              <span className="text-emerald-600 font-medium">{product.bonus}</span>
            </div>
          )}
          {product.final_amount != null && (
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Końcowa kwota</span>
              <span className="text-slate-600 font-medium">{formatPLN(product.final_amount)}</span>
            </div>
          )}
          {product.label && !product.product_name && (
            <p className="text-slate-600 text-xs leading-relaxed">{product.label}</p>
          )}
          {product.representative_example && (
            <p className="text-slate-600 text-[10px] leading-relaxed mt-2 line-clamp-2">{product.representative_example}</p>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => onDetails(product, category)}
            className="flex-1 border-cyan-200 text-cyan-600 bg-transparent hover:bg-cyan-100 text-xs"
            size="sm"
          >
            <FileText className="w-3.5 h-3.5 mr-1" /> Szczegóły
          </Button>
          <Button
            onClick={() => onClick(product, category)}
            disabled={isClicking || !productOutboundUrl(product)}
            className="flex-1 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-semibold text-xs"
            size="sm"
          >
            {isClicking ? (
              <><Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> Otwieranie...</>
            ) : (
              <span className="flex items-center gap-1 justify-center">Złóż wniosek <ExternalLink className="w-3.5 h-3.5" /></span>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ProductDetailModal({ product, category, user, onClose, onApply, isClicking }) {
  if (!product) return null;
  const Icon = CATEGORY_ICONS[category?.key] || Landmark;
  const points = category?.points || CATEGORY_POINTS[category?.key] || 100;

  return (
    <Dialog open={!!product} onOpenChange={onClose}>
      <DialogContent className="bg-white border-cyan-200 max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3">
            {product.logo_url ? (
              <img src={product.logo_url} alt={product.bank_name} className="h-10 rounded bg-white/90 px-2 object-contain" />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-200 flex items-center justify-center">
                <Icon className="w-6 h-6 text-cyan-600" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <DialogTitle className="text-slate-900 text-base">{product.product_name}</DialogTitle>
              <DialogDescription className="text-slate-500">{product.bank_name}</DialogDescription>
            </div>
            <div className="text-right flex-shrink-0">
              <NetPunktAmount
                value={points}
                className="justify-end text-yellow-600"
                numberClassName="text-xl font-black text-yellow-600"
                wordClassName="text-slate-500 text-xs font-normal"
              />
            </div>
          </div>
        </DialogHeader>

        <div className="py-2 space-y-4">
          {product.description && (
            <p className="text-slate-600 text-sm leading-relaxed">{product.description}</p>
          )}

          {product.bonus && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-100 border border-emerald-500/20">
              <Award className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-emerald-600 text-sm font-semibold">Premia: {product.bonus}</p>
                {product.bonus_opis && <p className="text-slate-500 text-xs mt-0.5">{product.bonus_opis}</p>}
              </div>
            </div>
          )}

          {/* Financial parameters */}
          <div className="bg-slate-100/60 rounded-lg p-3">
            <h4 className="text-slate-900 text-xs font-semibold uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <Percent className="w-3.5 h-3.5 text-cyan-600" /> Parametry finansowe
            </h4>
            <DetailRow icon={Percent} label="RRSO" value={product.aprc != null ? `${product.aprc}%` : null} accent="text-cyan-600" />
            <DetailRow icon={TrendingDown} label="Oprocentowanie nominalne" value={product.interest_rate != null ? `${product.interest_rate}%` : null} accent="text-cyan-600" />
            <DetailRow icon={TrendingDown} label="Oprocentowanie (nominalne)" value={product.nominal_interest_rate != null ? `${product.nominal_interest_rate}%` : null} />
            <DetailRow icon={DollarSign} label="Kwota min." value={product.amount_min != null ? formatPLN(product.amount_min) : null} />
            <DetailRow icon={DollarSign} label="Kwota max." value={product.amount_max != null ? formatPLN(product.amount_max) : null} />
            <DetailRow icon={Calendar} label="Okres" value={(product.period_min != null && product.period_max != null) ? `${product.period_min}–${product.period_max} m-cy` : (product.period ? `${product.period} m-cy` : null)} />
            <DetailRow icon={DollarSign} label="Rata pierwsza" value={product.first_installment != null ? formatPLN(product.first_installment) : null} />
            <DetailRow icon={DollarSign} label="Łączna kwota do spłaty" value={product.total_amount != null ? formatPLN(product.total_amount) : null} />
            <DetailRow icon={DollarSign} label="Kwota końcowa" value={product.final_amount != null ? formatPLN(product.final_amount) : null} />
          </div>

          {/* Fees & commissions */}
          <div className="bg-slate-100/60 rounded-lg p-3">
            <h4 className="text-slate-900 text-xs font-semibold uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5 text-amber-600" /> Opłaty i prowizje
            </h4>
            <DetailRow icon={DollarSign} label="Prowizja" value={product.commission != null ? `${product.commission}%` : (product.commission_percent != null ? `${product.commission_percent}%` : null)} accent="text-amber-600" />
            <DetailRow icon={DollarSign} label="Opłata otwarcia" value={product.opening_fee != null ? `${product.opening_fee} zł` : (product.opening_fee_percent != null ? `${product.opening_fee_percent}%` : null)} />
            <DetailRow icon={DollarSign} label="Prowadzenie konta" value={(product.management_fee_min != null && product.management_fee_max != null) ? `${product.management_fee_min}–${product.management_fee_max} zł/m-c` : null} />
            <DetailRow icon={DollarSign} label="Opłata za wcześniejszą spłatę" value={product.early_repayment_fee != null ? product.early_repayment_fee : null} />
            <DetailRow icon={DollarSign} label="Opłata za kartę" value={product.card_fee != null ? `${product.card_fee} zł` : null} />
            <DetailRow icon={DollarSign} label="Opłata za wypłatę" value={product.withdrawal_fee != null ? `${product.withdrawal_fee} zł` : null} />
            <DetailRow icon={DollarSign} label="Opłata za przelew" value={product.transfer_fee != null ? `${product.transfer_fee} zł` : null} />
          </div>

          {/* Requirements */}
          <div className="bg-slate-100/60 rounded-lg p-3">
            <h4 className="text-slate-900 text-xs font-semibold uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-purple-600" /> Wymagania
            </h4>
            <DetailRow icon={Briefcase} label="Min. dochód" value={product.required_income != null ? formatPLN(product.required_income) : null} />
            <DetailRow icon={Calendar} label="Wiek min." value={product.min_age != null ? `${product.min_age} lat` : null} />
            <DetailRow icon={Calendar} label="Wiek max." value={product.max_age != null ? `${product.max_age} lat` : null} />
            <DetailRow icon={FileText} label="Wymagane dokumenty" value={product.required_documents || null} />
            <DetailRow icon={ShieldCheck} label="Wymagane ubezpieczenie" value={product.insurance_required ? 'Tak' : (product.insurance_required === false ? 'Nie' : null)} />
            <DetailRow icon={DollarSign} label="Koszt ubezpieczenia" value={product.insurance_cost != null ? `${product.insurance_cost} zł` : null} />
            <DetailRow icon={ShieldCheck} label="Cross-sell wymagany" value={product.cross_sell_required ? 'Tak' : (product.cross_sell_required === false ? 'Nie' : null)} />
            <DetailRow icon={Info} label="Opis cross-sell" value={product.cross_sell_description || null} />
          </div>

          {/* Additional features */}
          {(product.features || product.additional_features || product.mobile_banking || product.free_period) && (
            <div className="bg-slate-100/60 rounded-lg p-3">
              <h4 className="text-slate-900 text-xs font-semibold uppercase tracking-wide mb-2 flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-yellow-600" /> Dodatkowe funkcje
              </h4>
              <DetailRow icon={Calendar} label="Okres bezpłatny" value={product.free_period || product.free_period_description || null} accent="text-emerald-600" />
              <DetailRow icon={Shield} label="Bankowość mobilna" value={product.mobile_banking ? 'Tak' : (product.mobile_banking === false ? 'Nie' : null)} />
              {product.features && <p className="text-slate-600 text-xs leading-relaxed mt-2">{product.features}</p>}
              {product.additional_features && <p className="text-slate-600 text-xs leading-relaxed mt-1">{product.additional_features}</p>}
            </div>
          )}

          {/* Representative example */}
          {product.representative_example && (
            <div className="bg-slate-100/60 rounded-lg p-3">
              <h4 className="text-slate-900 text-xs font-semibold uppercase tracking-wide mb-2 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-500" /> Przykład reprezentatywny
              </h4>
              <p className="text-slate-500 text-xs leading-relaxed">{product.representative_example}</p>
            </div>
          )}
        </div>

        <div className="pt-2">
          <Button
            onClick={onApply}
            disabled={isClicking || !productOutboundUrl(product)}
            className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-semibold"
          >
            {isClicking ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Otwieranie...</>
            ) : (
              <span className="flex items-center gap-2 justify-center">
                Złóż wniosek{user ? (
                  <>
                    {' i zdobądź '}
                    <NetPunktAmount value={points} className="inline-flex" />
                  </>
                ) : null}
                <ExternalLink className="w-4 h-4" />
              </span>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function FinancialCenter() {
  const queryClient = useQueryClient();
  const [clicking, setClicking] = useState(null);
  const [guestClicking, setGuestClicking] = useState(null);
  const [activeCategory, setActiveCategory] = useState('all');
  const [sortBy, setSortBy] = useState('recommended');
  const [detailProduct, setDetailProduct] = useState(null);
  const [detailCategory, setDetailCategory] = useState(null);
  const [spSyncing, setSpSyncing] = useState(false);
  const [spSyncResult, setSpSyncResult] = useState(null);

  const { data: user } = useQuery({ queryKey: ['currentUser'], queryFn: () => base44.auth.me() });
  const cashbackBridge = useCashbackHeroBanner();
  const isModerator = user?.role === 'admin' || user?.is_moderator === true;
  const { data: settings = [] } = useQuery({ queryKey: ['siteSettings'], queryFn: () => base44.entities.SiteSettings.list() });

  const getSetting = (key, def = '') => settings.find(s => s.setting_key === key)?.setting_value ?? def;
  const clDisplayName = getSetting('cl_display_name', 'ComperiaLead.pl');
  const clEnabled = getSetting('cl_enabled', 'false') === 'true';
  const spEnabled = getSetting('sp_enabled', 'true') !== 'false';
  const tdEnabled = getSetting('td_enabled', 'true') !== 'false';

  // Logged-in users get the personalized feed (with subid tracking).
  const apiConfigured = !!(getSupabaseUrl() || import.meta.env.VITE_SUPABASE_URL);

  const { data: offersPayload, isLoading: offersLoading } = useQuery({
    queryKey: ['financialOffersBundle', user?.id, spEnabled, tdEnabled, clEnabled],
    queryFn: async () => {
      if (!user) return fetchPublicFinancialOffers();
      const { data: { session } } = await supabase.auth.getSession();
      return fetchFinancialOffersForUser(session, { spEnabled, tdEnabled, clEnabled });
    },
    enabled: apiConfigured,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const { data: rules = [] } = useQuery({
    queryKey: ['partnerProductRules', 'other'],
    queryFn: async () => {
      const { data } = await supabase.from('partner_product_rules').select('*').in('partner_slug', ['tradedoubler', 'awin']).eq('is_active', true).order('points_awarded', { ascending: false });
      return data ?? [];
    },
  });

  const { data: programs = [] } = useQuery({ queryKey: ['partnerPrograms', 'enabled'], queryFn: () => base44.entities.PartnerProgram.filter({ is_enabled: true }) });
  const programBySlug = (slug) => programs.find(p => p.slug === slug);
  const spProgram = programBySlug('systempartnerski');
  const spLastSync = getSetting('sp_last_sync_at', '');

  const runSpSync = async () => {
    setSpSyncing(true);
    setSpSyncResult(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const data = await callEdgeFunction('/functions/v1/sync-sp-products', {
        method: 'GET',
        token: session?.access_token,
      });
      setSpSyncResult(data);
      queryClient.invalidateQueries({ queryKey: ['siteSettings'] });
      queryClient.invalidateQueries({ queryKey: ['financialOffersBundle'] });
      toast.success(`Synchronizacja SP: ${data?.total_products ?? 0} produktów w API`);
    } catch (e) {
      toast.error(e?.message || 'Błąd synchronizacji SystemPartnerski');
    } finally {
      setSpSyncing(false);
    }
  };

  const SP_CATEGORY_LABELS = {
    kredyt_gotowkowy: 'Kredyt gotówkowy',
    kredyt_konsolidacyjny: 'Kredyt konsolidacyjny',
    konto_osobiste: 'Konto osobiste',
    konto_firmowe: 'Konto firmowe',
    konto_oszczednosciowe: 'Konto oszczędnościowe',
    lokata: 'Lokata',
    kredyt_hipoteczny: 'Kredyt hipoteczny',
  };
  const { data: transactions = [] } = useQuery({
    queryKey: ['partnerTransactions', user?.id, 'all'],
    queryFn: async () => {
      const { data } = await supabase.from('partner_transactions').select('*').eq('user_id', user.id).order('created_date', { ascending: false });
      return data ?? [];
    },
    enabled: !!user?.id,
  });

  const handleSpProductClick = async (product, category) => {
    const safeLead = productOutboundUrl(product);
    if (!safeLead || !user) return;
    setClicking(`sp:${product.product_id}`);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const url = await buildFunctionsUrl('/functions/v1/proxy-sp-products?action=click');
      await fetch(url, {
        method: 'POST',
        headers: supabaseAuthHeaders(session?.access_token),
        body: JSON.stringify({
          product_id: product.product_id, product_name: product.product_name,
          bank_name: product.bank_name, action_type: category.key, lead_url: safeLead,
          amount_pln: product.amount_max || product.amount || null,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ['partnerTransactions', user.id] });
    } catch {}
    if (!openExternalUrl(safeLead)) {
      toast.error('Nieprawidłowy adres oferty.');
    } else {
      toast.info('Otwarto wniosek u partnera. netPunktów zostaną naliczone po potwierdzeniu.', { duration: 5000 });
    }
    setClicking(null);
  };

  const handleTdProductClick = async (product, category) => {
    const safeTrack = productOutboundUrl(product);
    if (!safeTrack || !user) return;
    setClicking(`td:${category.key}`);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const url = await buildFunctionsUrl('/functions/v1/proxy-td-products?action=click');
      await fetch(url, {
        method: 'POST',
        headers: supabaseAuthHeaders(session?.access_token),
        body: JSON.stringify({ program_id: category.program_id, action_type: category.key, tracking_url: safeTrack, product_name: product.product_name }),
      });
      queryClient.invalidateQueries({ queryKey: ['partnerTransactions', user.id] });
    } catch {}
    if (!openExternalUrl(safeTrack)) {
      toast.error('Nieprawidłowy adres oferty.');
    } else {
      toast.info('Otwarto stronę partnera. netPunktów zostaną naliczone po potwierdzeniu konwersji.', { duration: 5000 });
    }
    setClicking(null);
  };

  const handleClProductClick = async (product, category) => {
    const url = productOutboundUrl(product);
    if (!url || !user) return;
    setClicking(`cl:${product.product_id}`);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const clickUrl = await buildFunctionsUrl('/functions/v1/proxy-comperialead?action=click');
      const res = await fetch(clickUrl, {
        method: 'POST',
        headers: supabaseAuthHeaders(session?.access_token),
        body: JSON.stringify({
          product_id: product.product_id,
          product_name: product.product_name,
          lead_url: url,
          action_type: category?.key?.replace(/^cl_/, '') || product.product_type,
        }),
      });
      const { data: payload, parseError } = await readFunctionsJson(res);
      if (parseError || !res.ok) throw new Error(payload?.error || parseError || 'Błąd linku ComperiaLead');
      const openUrl = sanitizeExternalUrl(payload?.tracking_url) || url;
      queryClient.invalidateQueries({ queryKey: ['partnerTransactions', user.id] });
      if (!openExternalUrl(openUrl)) {
        toast.error('Nieprawidłowy adres oferty.');
      } else {
        toast.info('Otwarto ofertę ComperiaLead. netPunktów po potwierdzeniu wniosku.', { duration: 5000 });
      }
    } catch {
      toast.error('Nie udało się otworzyć oferty ComperiaLead.');
    } finally {
      setClicking(null);
    }
  };

  const handleOtherProductClick = async (rule) => {
    const program = programBySlug(rule.partner_slug);
    if (!program?.is_enabled) { toast.error('Program partnerski jest tymczasowo wyłączony.'); return; }
    if (!user) return;
    setClicking(`${rule.partner_slug}:${rule.action_type}`);
    let trackingUrl = '';
    try {
      const subid = user.referral_code || user.id;
      const defaultBase = rule.partner_slug === 'tradedoubler' ? 'https://api.tradedoubler.com' : rule.partner_slug === 'awin' ? 'https://api.awin.com' : 'https://systempartnerski.pl';
      const baseUrl = program.api_url || defaultBase;
      const candidate = `${baseUrl}?subid=${encodeURIComponent(subid)}&action=${encodeURIComponent(rule.action_type)}&utm_source=netPunkt`;
      trackingUrl = sanitizeExternalUrl(candidate) || sanitizeExternalUrl(rule.offer_url) || '';
      if (!trackingUrl) throw new Error('invalid url');
      await base44.entities.PartnerTransaction.create({ user_id: user.id, partner_slug: rule.partner_slug, action_type: rule.action_type, action_description: `Kliknięcie: ${rule.action_label}`, points_earned: rule.points_awarded, status: 'pending' });
      queryClient.invalidateQueries({ queryKey: ['partnerTransactions', user.id] });
    } catch { toast.error('Nie udało się przygotować oferty partnera.'); setClicking(null); return; }
    if (!openExternalUrl(trackingUrl)) {
      toast.error('Nieprawidłowy adres oferty.');
    } else {
      toast.info('Otwarto stronę partnera. netPunktów zostaną naliczone po potwierdzeniu transakcji.', { duration: 5000 });
    }
    setClicking(null);
  };

  const resolveProductClick = (product, category, isLoggedIn) => {
    if (product.partner === 'comperialead') {
      return isLoggedIn ? handleClProductClick : handleGuestClick;
    }
    if (product.partner === 'tradedoubler') {
      return isLoggedIn ? handleTdProductClick : handleGuestClick;
    }
    return isLoggedIn ? handleSpProductClick : handleGuestClick;
  };

  const openDetails = (product, category) => { setDetailProduct(product); setDetailCategory(category); };
  const closeDetails = () => { setDetailProduct(null); setDetailCategory(null); };

  const handleGuestClick = (product) => {
    const url = productOutboundUrl(product);
    if (!url) return;
    setGuestClicking(product.product_id);
    openExternalUrl(url);
    setGuestClicking(null);
  };

  const allCategories = (offersPayload?.categories || []).map((c) => ({
    ...c,
    products: (c.products || []).map((p) => ({ ...p, lead_url: p.lead_url || p.tracking_url })),
  }));
  const offersError = offersPayload?.error || null;
  const spDiagnostics = offersPayload?.diagnostics;
  const spFailedCategories = useMemo(() => {
    const status = spDiagnostics?.sp_category_status;
    if (!Array.isArray(status)) return [];
    return status.filter((s) => s.error || s.skipped_no_key);
  }, [spDiagnostics]);

  const { data: contestsBannerSetting = [] } = useQuery({
    queryKey: ['financialContestsBannerSetting'],
    queryFn: async () => {
      const { data } = await supabase.rpc('get_public_site_settings', {
        p_keys: ['financial_contests_banner_enabled'],
      });
      return data ?? [];
    },
  });
  const contestsBannerEnabled = contestsBannerSetting.find(s => s.setting_key === 'financial_contests_banner_enabled')?.setting_value !== 'false';

  // Apply sorting
  const sortedCategories = useMemo(() => {
    return allCategories.map(cat => ({ ...cat, products: sortProducts(cat.products, sortBy) }));
  }, [allCategories, sortBy]);

  const filteredCategories = activeCategory === 'all' ? sortedCategories : sortedCategories.filter(c => c.key === activeCategory);

  const totalEarned = transactions.reduce((s, t) => s + (t.points_earned || 0), 0);
  const confirmedPts = transactions.filter(t => t.status === 'confirmed' || t.status === 'paid').reduce((s, t) => s + (t.points_earned || 0), 0);
  const pendingPts = transactions.filter(t => t.status === 'pending').reduce((s, t) => s + (t.points_earned || 0), 0);

  const SortIcon = SORT_OPTIONS.find(o => o.value === sortBy)?.icon || Star;

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Hero Banner (light) */}
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="relative rounded-3xl overflow-hidden mb-8 border border-cyan-200 bg-gradient-to-br from-white via-cyan-50 to-blue-50">
          <div className="absolute inset-0 opacity-40" style={{ background: 'radial-gradient(ellipse at 70% 50%, rgba(6,182,212,0.15) 0%, transparent 60%)' }} />
          <div className="relative p-8 md:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Landmark className="w-6 h-6 text-cyan-600" />
                <span className="text-cyan-700 text-sm font-semibold uppercase tracking-widest">Centrum Finansowe</span>
              </div>
              <h1 className="text-3xl md:text-4xl font-black text-slate-900 mb-3 leading-tight">
                Zarabiaj netPunktów na<br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-600 to-blue-600">produktach finansowych</span>
              </h1>
              <p className="text-slate-600 text-base max-w-lg">
                Porównaj realne oferty bankowe z <strong className="text-slate-900">SystemPartnerski.pl</strong> —
                kredyty, konta, lokaty i kredyty hipoteczne. Złóż wniosek i otrzymaj netPunktów automatycznie po potwierdzeniu.
              </p>
            </div>
            {user ? (
              <div className="flex flex-col items-center justify-center bg-white/80 border border-cyan-200 rounded-2xl p-6 min-w-[160px] text-center flex-shrink-0">
                <Coins className="w-8 h-8 text-yellow-600 mb-2" />
                <p className="text-3xl font-black text-slate-900">{confirmedPts.toLocaleString()}</p>
                <p className="text-slate-500 text-xs mt-1">zdobytych netPunktów</p>
                {pendingPts > 0 && <p className="text-amber-600 text-xs mt-2">+{pendingPts} oczekuje</p>}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center bg-white/80 border border-amber-300 rounded-2xl p-6 min-w-[220px] max-w-[280px] text-center flex-shrink-0">
                <UserPlus className="w-8 h-8 text-amber-600 mb-2" />
                <p className="text-slate-900 text-sm font-semibold">
                  Będąc zarejestrowanym użytkownikiem możesz otrzymać netPunktów, które wymienisz na nagrody
                </p>
                <Link to="/login" className="mt-3 w-full">
                  <Button className="w-full bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-900 font-bold">
                    ZAREJESTRUJ SIĘ
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </motion.div>

        {/* Info banner */}
        <div className="flex items-start gap-3 bg-blue-500/5 border border-blue-500/20 rounded-xl p-4 mb-6 text-sm text-slate-600">
          <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <span className="text-slate-900 font-medium">Jak to działa? </span>
            Wybierz produkt → złóż wniosek na stronie banku → po zatwierdzeniu wniosku przez bank
            netPunktów zostaną <strong className="text-slate-900">automatycznie</strong> dodane do Twojego konta.
            Czas weryfikacji: 1–14 dni roboczych.
          </div>
        </div>

        <Link
          to="/Cashback"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6 p-4 rounded-xl border border-emerald-200 bg-emerald-50/90 hover:border-emerald-400 transition-colors"
          data-testid="financial-cashback-bridge"
        >
          <div className="flex items-start gap-3">
            <Ticket className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-slate-900 font-semibold text-sm">Cashback ze sklepów internetowych</p>
              <p className="text-slate-600 text-xs mt-0.5">
                Zwrot netPunktów za zakupy u partnerów — osobna ścieżka niż wnioski bankowe w tym centrum.
                {cashbackBridge.storeCount > 0 && ` Aktywnych sklepów: ${cashbackBridge.storeCount}.`}
              </p>
            </div>
          </div>
          {user && cashbackBridge.pendingPoints > 0 ? (
            <div className="flex items-center gap-2 sm:flex-shrink-0">
              <span className="text-slate-600 text-xs">Oczekuje:</span>
              <NetPunktAmount
                value={cashbackBridge.pendingPoints}
                showWord={false}
                numberClassName="text-base font-bold text-amber-700"
                iconClassName="w-4 h-4 text-amber-600"
              />
            </div>
          ) : (
            <span className="text-emerald-700 text-sm font-semibold sm:flex-shrink-0">Zobacz sklepy →</span>
          )}
        </Link>

        <FinancialEditorialSection />

        {/* Neon contests banner */}
        {contestsBannerEnabled && (
          <Link to="/Contests" className="block mb-8 group">
            <div className="relative rounded-xl p-[2px] transition-all group-hover:scale-[1.01]" style={{ background: 'linear-gradient(90deg, #06b6d4, #a855f7, #ec4899, #06b6d4)', backgroundSize: '300% 100%', animation: 'neonBannerShift 4s linear infinite' }}>
              <div className="rounded-[10px] bg-white px-6 py-4 flex items-center justify-center gap-3">
                <Ticket className="w-5 h-5 text-pink-500" style={{ filter: 'drop-shadow(0 0 6px rgba(236,72,153,0.8))' }} />
                <span className="text-lg md:text-xl font-black uppercase tracking-widest text-transparent bg-clip-text" style={{ backgroundImage: 'linear-gradient(90deg, #0891b2, #a855f7, #ec4899)', filter: 'drop-shadow(0 0 8px rgba(168,85,247,0.5))', animation: 'neonBannerGlow 1.6s ease-in-out infinite' }}>
                  Sprawdź aktualne konkursy
                </span>
                <Ticket className="w-5 h-5 text-cyan-500" style={{ filter: 'drop-shadow(0 0 6px rgba(6,182,212,0.8))' }} />
              </div>
            </div>
          </Link>
        )}
        <style>{`
          @keyframes neonBannerShift { 0% { background-position: 0% 50%; } 100% { background-position: 300% 50%; } }
          @keyframes neonBannerGlow { 0%, 100% { opacity: 1; } 50% { opacity: 0.65; } }
        `}</style>

        <Tabs defaultValue="products">
          <TabsList className="bg-slate-100/80 border border-purple-200 mb-6">
            <TabsTrigger value="products" className="data-[state=active]:bg-cyan-600 data-[state=active]:text-white">Oferty finansowe</TabsTrigger>
            <TabsTrigger value="history" className="data-[state=active]:bg-purple-600 data-[state=active]:text-white">
              Historia
              {transactions.length > 0 && <Badge className="ml-2 bg-slate-200/60 text-slate-900 text-xs">{transactions.length}</Badge>}
            </TabsTrigger>
          </TabsList>

          {/* PRODUCTS TAB */}
          <TabsContent value="products">
            {!user && (
              <div className="flex items-start gap-3 bg-amber-100 border border-amber-500/30 rounded-xl p-4 mb-6 text-sm">
                <UserPlus className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="text-slate-700">
                  Będąc zarejestrowanym użytkownikiem możesz otrzymać również punkty które wymienisz na nagrody —{' '}
                  <Link to="/login" className="text-amber-600 font-bold underline hover:text-amber-700">sprawdź ZAREJESTRUJ SIĘ</Link>
                </div>
              </div>
            )}

            {!offersLoading && spFailedCategories.length > 0 && allCategories.length > 0 && (
              <div className="flex items-start gap-3 bg-amber-50 border border-amber-300 rounded-xl p-4 mb-6 text-sm text-slate-800">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-700" />
                <div>
                  <span className="font-medium">
                    Część kategorii SystemPartnerski nie załadowała się ({spFailedCategories.length}/7):
                  </span>{' '}
                  {spFailedCategories.map((s) => s.label).join(', ')}. Sprawdź klucze API i{' '}
                  <code className="text-xs">sp_publisher_domain</code> w panelu administracyjnym.
                </div>
              </div>
            )}

            {!offersLoading && allCategories.length > 0 && offersPayload?.usedClientCatalog && (
              <div className="flex items-start gap-3 bg-cyan-50 border border-cyan-200 rounded-xl p-4 mb-6 text-sm text-slate-700">
                <Info className="w-4 h-4 flex-shrink-0 mt-0.5 text-cyan-700" />
                <div>
                  Wyświetlamy katalog programów partnerskich z bazy — pełne oferty bankowe pojawią się po skonfigurowaniu
                  kluczy SystemPartnerski / ComperiaLead w panelu administracyjnym.
                </div>
              </div>
            )}

            {offersError && !offersLoading && allCategories.length === 0 && (
              <div className="flex items-start gap-3 bg-amber-100 border border-amber-500/30 rounded-xl p-4 mb-6 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-700" />
                <div className="text-slate-800">
                  <span className="font-medium">Nie udało się załadować ofert: </span>
                  {offersError}
                </div>
              </div>
            )}

            {!offersError && !offersLoading && allCategories.length === 0 && (
              <div className="flex items-start gap-3 bg-slate-100 border border-slate-200 rounded-xl p-4 mb-6 text-sm text-slate-700">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <div>
                  Brak ofert bankowych. Administrator powinien w <strong>Ustawieniach</strong> uzupełnić klucze{' '}
                  <code className="text-xs">sp_api_key_*</code>, <code className="text-xs">sp_publisher_domain</code> oraz opcjonalnie programy TradeDoubler.
                </div>
              </div>
            )}

            {offersLoading && (
              <div className="flex flex-col items-center py-20">
                <Loader2 className="w-10 h-10 animate-spin text-cyan-500 mb-4" />
                <p className="text-slate-500 text-sm">Pobieranie ofert z partnerów (do 7 kategorii SystemPartnerski)…</p>
                <p className="text-slate-400 text-xs mt-1">Pierwsze ładowanie może potrwać ok. 10–30 s.</p>
              </div>
            )}

            {isModerator && spEnabled && (
              <Card className="mb-6 border-cyan-200 bg-cyan-50/50">
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-slate-900 font-semibold text-sm flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-cyan-700" />
                        SystemPartnerski — synchronizacja ofert
                      </p>
                      <p className="text-xs text-slate-600 mt-1">
                        Sprawdza połączenie z API i liczbę produktów per kategoria (wymaga kluczy w panelu admina).
                        {spLastSync && (
                          <span className="block mt-0.5">Ostatnia synchronizacja: {new Date(spLastSync).toLocaleString('pl-PL')}</span>
                        )}
                      </p>
                    </div>
                    <Button type="button" onClick={runSpSync} disabled={spSyncing} className="bg-cyan-700 hover:bg-cyan-600 text-white shrink-0">
                      {spSyncing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
                      Synchronizuj SP
                    </Button>
                  </div>
                  {spSyncResult && (
                    <div className="rounded-lg border border-cyan-200 bg-white p-3 text-xs text-slate-700 space-y-2">
                      <p className="font-medium text-slate-900">
                        Wynik: {spSyncResult.total_products ?? 0} produktów · kategorie OK: {spSyncResult.categories_ok ?? 0}/{spSyncResult.categories_total ?? 7}
                        {spSyncResult.synced_at && (
                          <span className="text-slate-500 font-normal"> · {new Date(spSyncResult.synced_at).toLocaleString('pl-PL')}</span>
                        )}
                      </p>
                      {spSyncResult.message && <p className="text-amber-700">{spSyncResult.message}</p>}
                      {Array.isArray(spSyncResult.categories) && (
                        <ul className="grid sm:grid-cols-2 gap-1">
                          {spSyncResult.categories.map((c) => (
                            <li key={c.category} className="flex justify-between gap-2 border-b border-slate-100 py-0.5">
                              <span>{SP_CATEGORY_LABELS[c.category] || c.category}</span>
                              <span className={c.status === 'ok' ? 'text-emerald-700' : 'text-red-600'}>
                                {c.status} · {c.count ?? 0}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {!offersLoading && allCategories.length > 0 && (
              <>
                {/* Filters row: category + sort */}
                <div className="flex items-center justify-between gap-3 flex-wrap mb-6">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Filter className="w-4 h-4 text-slate-500 flex-shrink-0" />
                    <button onClick={() => setActiveCategory('all')} className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${activeCategory === 'all' ? 'bg-cyan-600 text-slate-900 border-cyan-500' : 'border-slate-300 text-slate-500 hover:text-slate-900 hover:bg-slate-200/50'}`}>
                      Wszystkie ({allCategories.reduce((s, c) => s + c.products.length, 0)})
                    </button>
                    {allCategories.map(cat => (
                      <button key={cat.key} onClick={() => setActiveCategory(cat.key)} className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${activeCategory === cat.key ? 'bg-cyan-600 text-slate-900 border-cyan-500' : 'border-slate-300 text-slate-500 hover:text-slate-900 hover:bg-slate-200/50'}`}>
                        {cat.label} ({cat.products.length})
                      </button>
                    ))}
                  </div>

                  {/* Sort dropdown */}
                  <div className="flex items-center gap-2">
                    <ArrowDownUp className="w-4 h-4 text-slate-500" />
                    <select value={sortBy} onChange={e => setSortBy(e.target.value)} className="bg-slate-100 border border-slate-300 text-slate-900 text-xs rounded-lg px-3 py-1.5">
                      {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                </div>

                {/* Products by category */}
                {filteredCategories.map((cat) => {
                  const Icon = CATEGORY_ICONS[cat.key] || Landmark;
                  return (
                    <div key={cat.key} className="mb-8">
                      <div className="flex items-center gap-2 mb-4">
                        <Icon className="w-5 h-5 text-cyan-600" />
                        <h2 className="text-slate-900 font-bold text-lg">{cat.label}</h2>
                        <Badge className="bg-cyan-100 text-cyan-600 text-xs">{cat.products.length}</Badge>
                        <div className="flex-1 h-px bg-slate-200/50 ml-2" />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {cat.products.slice(0, 12).map((product, i) => {
                          const isTd = product.partner === 'tradedoubler';
                          const isCl = product.partner === 'comperialead';
                          const isBest = sortBy === 'recommended' && i === 0 && product.aprc != null && cat.products.length > 1;
                          const clickHandler = resolveProductClick(product, cat, !!user);
                          const clickingKey = user
                            ? (isCl ? `cl:${product.product_id}` : isTd ? `td:${cat.key}` : `sp:${product.product_id}`)
                            : null;
                          return (
                            <motion.div key={`${cat.key}-${product.product_id}-${i}`} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                              <ProductCard
                                product={product} category={cat}
                                onClick={clickHandler}
                                isClicking={user ? clicking === clickingKey : guestClicking === product.product_id}
                                onDetails={openDetails} isBest={isBest}
                              />
                            </motion.div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            {/* Other partner programs */}
            {rules.length > 0 && (
              <div className="mt-8">
                <div className="flex items-center gap-2 mb-4">
                  <NetPunktIcon className="w-5 h-5 text-purple-600" />
                  <h2 className="text-slate-900 font-bold text-lg">Inni partnerzy</h2>
                  <div className="flex-1 h-px bg-slate-200/50 ml-2" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {rules.map((rule, i) => {
                    const Icon = ACTION_ICONS[rule.action_type] ?? Landmark;
                    const prog = programBySlug(rule.partner_slug);
                    const isClicking = clicking === `${rule.partner_slug}:${rule.action_type}`;
                    const partnerName = rule.partner_slug === 'tradedoubler' ? 'TradeDoubler' : rule.partner_slug === 'awin' ? 'AWIN' : 'SystemPartnerski';
                    return (
                      <motion.div key={rule.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}>
                        <Card className="bg-white/60 border-purple-200 hover:border-purple-400/40 transition-all group overflow-hidden h-full flex flex-col">
                          {user ? (
                            <CardContent className="p-5 flex flex-col flex-1">
                              <div className="flex items-start justify-between mb-4">
                                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/20 to-pink-600/20 border border-purple-200 flex items-center justify-center group-hover:scale-110 transition-transform">
                                  <Icon className="w-6 h-6 text-purple-600" />
                                </div>
                                <div className="text-right">
                                  <NetPunktAmount
                                    value={rule.points_awarded}
                                    className="justify-end text-yellow-600"
                                    numberClassName="text-xl font-black text-yellow-600"
                                    wordClassName="text-slate-500 text-xs font-normal"
                                  />
                                </div>
                              </div>
                              <h3 className="text-slate-900 font-bold text-lg mb-1">{rule.action_label}</h3>
                              <p className="text-purple-600/70 text-xs mb-1">{partnerName}</p>
                              {rule.description && <p className="text-slate-500 text-sm mb-3">{rule.description}</p>}
                              {rule.min_value_pln > 0 && <p className="text-slate-500 text-sm mb-1">Min. kwota: {rule.min_value_pln.toLocaleString('pl-PL')} PLN</p>}
                              <div className="flex items-center gap-0.5 mt-1 mb-4">
                                {Array.from({ length: Math.min(5, Math.ceil(rule.points_awarded / 200)) }).map((_, j) => <Star key={j} className="w-3 h-3 fill-yellow-400 text-yellow-600" />)}
                              </div>
                              <div className="mt-auto">
                                <Button onClick={() => handleOtherProductClick(rule)} disabled={isClicking || !prog?.is_enabled} className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-semibold">
                                  {isClicking ? (
                                    'Otwieranie...'
                                  ) : (
                                    <span className="flex items-center justify-center gap-2 flex-wrap">
                                      Zdobądź <NetPunktAmount value={rule.points_awarded} />
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </span>
                                  )}
                                </Button>
                              </div>
                            </CardContent>
                          ) : (
                            <CardContent className="p-5 flex flex-col flex-1">
                              <div className="flex items-start justify-between mb-4">
                                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/20 to-pink-600/20 border border-purple-200 flex items-center justify-center">
                                  <Icon className="w-6 h-6 text-purple-600" />
                                </div>
                              </div>
                              <h3 className="text-slate-900 font-bold text-lg mb-1">{rule.action_label}</h3>
                              <p className="text-purple-600/70 text-xs mb-1">{partnerName}</p>
                              {rule.description && <p className="text-slate-500 text-sm mb-3">{rule.description}</p>}
                              <div className="mt-auto space-y-2">
                                <Button onClick={() => handleGuestClick({ product_id: `rule-${rule.id}`, lead_url: null, tracking_url: null })} disabled className="w-full bg-slate-300 text-slate-500 font-semibold cursor-not-allowed">
                                  Zaloguj się, aby skorzystać
                                </Button>
                                <p className="text-slate-500 text-xs text-center">Ta oferta wymaga konta (przyznaje punkty)</p>
                              </div>
                            </CardContent>
                          )}
                        </Card>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            )}

          </TabsContent>

          {/* HISTORY TAB */}
          <TabsContent value="history">
            <div className="grid grid-cols-3 gap-4 mb-6">
              {[
                { label: 'Łącznie', value: totalEarned, color: 'text-purple-600' },
                { label: 'Potwierdzone', value: confirmedPts, color: 'text-emerald-600' },
                { label: 'Oczekujące', value: pendingPts, color: 'text-amber-600' },
              ].map((s, i) => (
                <Card key={i} className="bg-slate-200/500 border-purple-200 text-center">
                  <CardContent className="p-4">
                    <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                    <p className="text-slate-500 text-xs">{s.label} netPunktów</p>
                  </CardContent>
                </Card>
              ))}
            </div>
            {transactions.length === 0 ? (
              <div className="text-center py-16 text-slate-500">
                <Coins className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>Brak transakcji. Kliknij produkt aby zacząć zarabiać!</p>
              </div>
            ) : (
              <div className="space-y-3">
                {transactions.map((tx, i) => {
                  const cfg = STATUS_CFG[tx.status] ?? STATUS_CFG.pending;
                  const Icon = cfg.icon;
                  const PIcon = ACTION_ICONS[tx.action_type] ?? Landmark;
                  return (
                    <motion.div key={tx.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="flex items-center gap-4 p-4 rounded-xl bg-slate-200/500 border border-purple-500/10">
                      <div className="w-10 h-10 rounded-lg bg-cyan-100 border border-cyan-200 flex items-center justify-center flex-shrink-0">
                        <PIcon className="w-5 h-5 text-cyan-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-slate-900 font-medium text-sm truncate">{tx.action_description}</p>
                        <p className="text-slate-500 text-xs">{new Date(tx.created_date).toLocaleDateString('pl-PL', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-emerald-600 font-bold">+{tx.points_earned} netPunktów</p>
                        <Badge className={`text-xs ${cfg.color}`}><Icon className="w-3 h-3 mr-1" />{cfg.label}</Badge>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </TabsContent>
        </Tabs>

        {/* Product Detail Modal */}
        <ProductDetailModal
          product={detailProduct}
          category={detailCategory}
          user={user}
          onClose={closeDetails}
          onApply={() => {
            if (detailProduct && detailCategory) {
              if (!user) { handleGuestClick(detailProduct); closeDetails(); return; }
              const handler = resolveProductClick(detailProduct, detailCategory, true);
              handler(detailProduct, detailCategory);
              closeDetails();
            }
          }}
          isClicking={clicking === `sp:${detailProduct?.product_id}` || guestClicking === detailProduct?.product_id}
        />

        {/* Disclaimer */}
        <p className="text-center text-slate-600 text-xs mt-10 leading-relaxed max-w-2xl mx-auto">
          Oferty finansowe są prezentowane we współpracy z SystemPartnerski.pl{clEnabled ? `, ${clDisplayName}` : ''}, TradeDoubler.com oraz AWIN.
          <NetPunktIcon className="inline-block w-3 h-3 align-text-bottom text-purple-600" />netpunkt.pl nie jest instytucją finansową i nie udziela porad finansowych. Przed złożeniem wniosku zapoznaj się
          z warunkami oferty dostępnymi na stronie partnera.
        </p>
      </div>
    </div>
  );
}
