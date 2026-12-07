import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { buildFunctionsUrl, readFunctionsJson, supabaseAuthHeaders } from '@/lib/functionsHttp';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import {
  ShoppingBag, Coins, Star, Zap, Gift, Crown, Tag, Search,
  Loader2, ShoppingCart, Check, ExternalLink, Grid3X3, List,
  ChevronRight, Package, Lock, Sparkles, Filter, X, Truck
} from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const PRODUCT_TYPE_CONFIG = {
  vip:           { name: 'VIP',           icon: Crown,      color: 'from-yellow-500 to-amber-600',  badge: 'bg-yellow-100 text-yellow-300' },
  boost:         { name: 'Boost',         icon: Zap,        color: 'from-purple-500 to-pink-500',   badge: 'bg-purple-100 text-purple-600' },
  voucher:       { name: 'Voucher',       icon: Gift,       color: 'from-emerald-500 to-teal-500',  badge: 'bg-emerald-100 text-emerald-300' },
  physical:      { name: 'Fizyczny',      icon: ShoppingBag,color: 'from-blue-500 to-indigo-500',   badge: 'bg-blue-100 text-blue-300' },
  aliexpress:    { name: 'AliExpress',    icon: Tag,        color: 'from-orange-500 to-red-500',    badge: 'bg-orange-100 text-orange-300' },
  avatar:        { name: 'Awatar',        icon: Star,       color: 'from-pink-500 to-rose-600',     badge: 'bg-pink-100 text-pink-300' },
  chat_emoji:    { name: 'Emotki',        icon: Star,       color: 'from-violet-500 to-purple-600', badge: 'bg-violet-500/20 text-violet-300' },
  profile_frame: { name: 'Ramka',         icon: Crown,      color: 'from-cyan-500 to-blue-600',     badge: 'bg-cyan-100 text-cyan-600' },
};

function ProductCard({ product, user, onBuy, viewMode }) {
  const config = PRODUCT_TYPE_CONFIG[product.product_type] || PRODUCT_TYPE_CONFIG.voucher;
  const Icon = config.icon;
  const affordable = (user?.points_balance || 0) >= product.points_price;
  const alreadyOwned = ['avatar', 'chat_emoji', 'profile_frame'].includes(product.product_type) &&
    (() => { try { return JSON.parse(user?.[{ avatar: 'owned_avatars', chat_emoji: 'owned_emojis', profile_frame: 'owned_frames' }[product.product_type]] || '[]').includes(product.item_key || product.name); } catch { return false; } })();

  if (viewMode === 'list') {
    return (
      <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
        className={`flex items-center gap-4 p-4 rounded-2xl bg-white/60 border border-purple-500/15 hover:border-purple-500/35 transition-all group ${!affordable && !alreadyOwned ? 'opacity-60' : ''}`}>
        <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${config.color} flex items-center justify-center flex-shrink-0 overflow-hidden`}>
          {product.image_url ? <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" /> : <Icon className="w-7 h-7 text-slate-900" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-slate-900 font-semibold">{product.name}</p>
            <Badge className={`text-[10px] ${config.badge}`}>{config.name}</Badge>
            {product.stock !== null && product.stock <= 5 && product.stock > 0 && (
              <Badge className="bg-red-100 text-red-500 text-[10px]">Ostatnie {product.stock}!</Badge>
            )}
          </div>
          <p className="text-slate-500 text-sm truncate mt-0.5">{product.description}</p>
        </div>
        <div className="flex items-center gap-4 flex-shrink-0">
          <div className="text-right">
            <div className="flex items-center gap-1 text-yellow-600 font-bold">
              <Coins className="w-4 h-4" />
              <span>{Number(product.points_price).toLocaleString()}</span>
            </div>
            <p className="text-slate-500 text-xs">punktów</p>
          </div>
          <Button onClick={() => onBuy(product)} disabled={!affordable || alreadyOwned}
            size="sm" className={`${affordable && !alreadyOwned ? `bg-gradient-to-r ${config.color}` : 'bg-slate-200'} text-slate-900 min-w-24`}>
            {alreadyOwned ? <><Check className="w-3.5 h-3.5 mr-1" /> Masz</> :
              affordable ? <><ShoppingCart className="w-3.5 h-3.5 mr-1" /> Kup</> : <><Lock className="w-3.5 h-3.5 mr-1" /> Za mało</>}
          </Button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
      className={`group ${!affordable && !alreadyOwned ? 'opacity-60' : ''}`}>
      <Card className="bg-white/60 border-purple-500/15 hover:border-purple-300 overflow-hidden transition-all hover:shadow-lg hover:shadow-purple-500/10 h-full flex flex-col">
        {/* Image */}
        <div className={`relative h-40 overflow-hidden flex-shrink-0 bg-gradient-to-br ${config.color}`}>
          {product.image_url ? (
            <img src={product.image_url} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Icon className="w-14 h-14 text-slate-900/70" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1a1a2e] via-transparent to-transparent" />
          <div className="absolute top-3 left-3 flex gap-1.5 flex-wrap">
            <Badge className={`text-[10px] ${config.badge} backdrop-blur-sm`}>{config.name}</Badge>
            {product.stock !== null && product.stock <= 5 && product.stock > 0 && (
              <Badge className="bg-red-500/80 text-slate-900 text-[10px]">Ostatnie {product.stock}!</Badge>
            )}
            {alreadyOwned && <Badge className="bg-emerald-500/80 text-slate-900 text-[10px]"><Check className="w-2.5 h-2.5 mr-0.5" /> Posiadasz</Badge>}
          </div>
        </div>

        <CardContent className="p-4 flex flex-col flex-1">
          <h3 className="font-bold text-slate-900 text-base mb-1 line-clamp-1">{product.name}</h3>
          <p className="text-slate-500 text-sm line-clamp-2 mb-3 flex-1">{product.description}</p>

          {/* Extra info */}
          {product.product_type === 'vip' && product.vip_days && (
            <p className="text-yellow-300 text-xs mb-2 flex items-center gap-1"><Crown className="w-3 h-3" /> {product.vip_days} dni VIP</p>
          )}
          {product.product_type === 'boost' && product.boost_multiplier && (
            <p className="text-purple-600 text-xs mb-2 flex items-center gap-1"><Zap className="w-3 h-3" /> x{product.boost_multiplier} przez {product.boost_hours}h</p>
          )}

          {/* Price */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5 text-yellow-600">
              <Coins className="w-5 h-5" />
              <span className="font-bold text-xl">{Number(product.points_price).toLocaleString()}</span>
              <span className="text-slate-500 text-sm">pkt</span>
            </div>
            {product.cash_price > 0 && (
              <span className="text-slate-500 text-xs">lub {(product.cash_price / 100).toFixed(2)} zł</span>
            )}
          </div>

          <Button onClick={() => onBuy(product)} disabled={!affordable || alreadyOwned}
            className={`w-full ${affordable && !alreadyOwned ? `bg-gradient-to-r ${config.color} hover:opacity-90` : 'bg-slate-200 cursor-not-allowed'} text-slate-900`}>
            {alreadyOwned ? <><Check className="w-4 h-4 mr-2" /> Już posiadasz</> :
              affordable ? <><ShoppingCart className="w-4 h-4 mr-2" /> Wymień punkty</> : <><Lock className="w-4 h-4 mr-2" /> Brak punktów</>}
          </Button>

          {product.aliexpress_url && (
            <a href={product.aliexpress_url} target="_blank" rel="noopener noreferrer" className="block mt-2">
              <Button variant="outline" size="sm" className="w-full border-orange-500/30 text-orange-600 bg-transparent">
                <ExternalLink className="w-3.5 h-3.5 mr-1.5" /> AliExpress
              </Button>
            </a>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

function AffiliateOfferCard({ offer, user, onOrder, index }) {
  const affordable = (user?.points_balance || 0) >= offer.points_price;
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.03 }}
      className={`group ${!affordable ? 'opacity-60' : ''}`}>
      <Card className={`bg-white/60 ${offer.is_featured ? 'border-orange-500/40 ring-1 ring-orange-500/20' : 'border-orange-500/15 hover:border-orange-500/40'} overflow-hidden transition-all h-full flex flex-col`}>
        <div className="relative h-36 overflow-hidden flex-shrink-0 bg-gradient-to-br from-orange-500 to-red-500">
          {offer.image_url ? (
            <img src={offer.image_url} alt={offer.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" onError={(e) => { e.target.style.display = 'none'; }} />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Tag className="w-12 h-12 text-slate-900/70" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1a1a2e] via-transparent to-transparent" />
          <div className="absolute top-2 left-2 flex gap-1.5">
            <Badge className={`${offer.marketplace === 'allegro' ? 'bg-orange-600/90' : 'bg-orange-500/80'} text-slate-900 text-[10px] backdrop-blur-sm`}>
              {offer.marketplace === 'allegro' ? 'Allegro' : 'AliExpress'}
            </Badge>
            {offer.is_featured && <Badge className="bg-yellow-500/80 text-black text-[10px] backdrop-blur-sm"><Star className="w-2.5 h-2.5 mr-0.5 fill-black" /> Hit</Badge>}
          </div>
          <div className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-black/15 backdrop-blur-sm">
            <span className="text-slate-900 text-xs font-bold capitalize">{offer.source_network}</span>
          </div>
        </div>
        <CardContent className="p-3 flex flex-col flex-1">
          <h4 className="font-semibold text-slate-900 text-sm mb-1 line-clamp-2">{offer.name}</h4>
          {offer.description && <p className="text-slate-500 text-xs line-clamp-2 mb-2 flex-1">{offer.description}</p>}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5 text-yellow-600">
              <Coins className="w-4 h-4" />
              <span className="font-bold text-lg">{Number(offer.points_price).toLocaleString()}</span>
              <span className="text-slate-500 text-xs">pkt</span>
            </div>
            {offer.price_pln && <span className="text-slate-500 text-xs">{offer.price_pln} zł</span>}
          </div>
          <Button onClick={onOrder} disabled={!affordable}
            className={`w-full ${affordable ? 'bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500' : 'bg-slate-200 cursor-not-allowed'} text-slate-900`}>
            {affordable ? <><ShoppingCart className="w-3.5 h-3.5 mr-1.5" /> Zamów za punkty</> : <><Lock className="w-3.5 h-3.5 mr-1.5" /> Za mało pkt</>}
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}

export default function RewardsCatalog() {
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [affiliateCheckout, setAffiliateCheckout] = useState(null);
  const [viewMode, setViewMode] = useState('grid');
  const [activeCategoryId, setActiveCategoryId] = useState('all');
  const [activeType, setActiveType] = useState('all');
  const [search, setSearch] = useState('');
  const queryClient = useQueryClient();

  const { data: user } = useQuery({ queryKey: ['currentUser'], queryFn: () => base44.auth.me() });
  const { data: rawProducts = [], isLoading: productsLoading } = useQuery({
    queryKey: ['shopProducts'], queryFn: () => base44.entities.ShopProduct.filter({ status: 'active' })
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['shopCategories'], queryFn: () => base44.entities.ShopCategory.filter({ status: 'active' }, 'sort_order', 50)
  });
  const { data: settings = [] } = useQuery({ queryKey: ['siteSettings'], queryFn: () => base44.entities.SiteSettings.list() });

  // Affiliate offers from Admitad/MyLead
  const { data: affiliateData, isLoading: affiliateLoading, error: affiliateLoadError } = useQuery({
    queryKey: ['affiliateOffers'],
    retry: 1,
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) return { offers: [] };
      const url = await buildFunctionsUrl('/functions/v1/proxy-affiliate-products?action=products');
      const res = await fetch(url, { headers: supabaseAuthHeaders(session.session.access_token) });
      const { data, parseError } = await readFunctionsJson(res);
      if (parseError) throw new Error(parseError);
      if (!res.ok) {
        const err = data?.error || `Błąd ${res.status}`;
        if (res.status === 403 && String(err).toLowerCase() === 'forbidden') {
          throw new Error(
            'API odrzuciło żądanie (403 Forbidden). Na VPS w deploy/stack/.env ustaw ALLOWED_ORIGINS '
              + '(https://netpunkt.pl, podgląd Publish) i uruchom deploy/update-vps.sh lub deploy/fix-vps-edge-functions.sh.',
          );
        }
        return { offers: [], error: err };
      }
      return data;
    },
  });

  // User's affiliate orders
  const { data: affiliateOrdersData } = useQuery({
    queryKey: ['myAffiliateOrders'],
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) return { orders: [] };
      const url = await buildFunctionsUrl('/functions/v1/proxy-affiliate-products?action=my-orders');
      const res = await fetch(url, { headers: supabaseAuthHeaders(session.session.access_token) });
      const { data, parseError } = await readFunctionsJson(res);
      if (parseError || !res.ok) return { orders: [] };
      return data;
    },
  });

  const getSetting = (key, def) => settings.find(s => s.setting_key === key)?.setting_value ?? def;

  const catalogEnabled = getSetting('reward_catalog_enabled', 'true') !== 'false';
  const catalogTitle = getSetting('reward_catalog_title', 'Katalog Nagród');

  const filtered = useMemo(() => {
    return rawProducts.filter(p => {
      if (activeCategoryId !== 'all' && p.category_id !== activeCategoryId) return false;
      if (activeType !== 'all' && p.product_type !== activeType) return false;
      if (search && !p.name.toLowerCase().includes(search.toLowerCase()) && !p.description?.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [rawProducts, activeCategoryId, activeType, search]);

  const purchaseMutation = useMutation({
    mutationFn: async (product) => {
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) throw new Error('Nie jesteś zalogowany');

      const url = await buildFunctionsUrl('/functions/v1/proxy-shop-purchase');
      const res = await fetch(url, {
        method: 'POST',
        headers: supabaseAuthHeaders(session.session.access_token),
        body: JSON.stringify({ product_id: product.id }),
      });
      const { data: json, parseError } = await readFunctionsJson(res);
      if (parseError) throw new Error(parseError);
      if (!res.ok) throw new Error(json?.error || `Błąd ${res.status}`);
      return json;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['currentUser'] }); setSelectedProduct(null); toast.success('Zakup udany!'); },
    onError: (e) => toast.error(e.message)
  });

  const affiliateOffers = affiliateData?.offers || [];
  const affiliateAli = useMemo(
    () => affiliateOffers.filter((o) => (o.marketplace || 'aliexpress') === 'aliexpress'),
    [affiliateOffers],
  );
  const affiliateAllegro = useMemo(
    () => affiliateOffers.filter((o) => o.marketplace === 'allegro'),
    [affiliateOffers],
  );
  const myAffiliateOrders = affiliateOrdersData?.orders || [];

  const affiliateOrderMutation = useMutation({
    mutationFn: async ({ offer_id, shipping_address, user_notes }) => {
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) throw new Error('Nie jesteś zalogowany');
      const url = await buildFunctionsUrl('/functions/v1/proxy-affiliate-products?action=place-order');
      const res = await fetch(url, {
        method: 'POST',
        headers: supabaseAuthHeaders(session.session.access_token),
        body: JSON.stringify({ offer_id, shipping_address, user_notes }),
      });
      const { data: json, parseError } = await readFunctionsJson(res);
      if (parseError) throw new Error(parseError);
      if (!res.ok) throw new Error(json?.error || `Błąd ${res.status}`);
      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      queryClient.invalidateQueries({ queryKey: ['myAffiliateOrders'] });
      setAffiliateCheckout(null);
      toast.success('Zamówienie złożone! Oczekuje na akceptację administratora.');
    },
    onError: (e) => toast.error(e.message),
  });

  if (!catalogEnabled) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="text-center">
        <Package className="w-16 h-16 mx-auto text-slate-600 mb-4" />
        <h2 className="text-2xl font-bold text-slate-900 mb-2">Katalog niedostępny</h2>
        <p className="text-slate-500">Administrator tymczasowo wyłączył katalog nagród.</p>
      </div>
    </div>
  );

  const uniqueTypes = [...new Set(rawProducts.map(p => p.product_type))];

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Hero header */}
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-purple-900/60 to-cyan-900/40 border border-purple-200 p-8">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.15),transparent_70%)]" />
            <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="w-6 h-6 text-yellow-600" />
                  <h1 className="text-3xl font-bold text-slate-900">{catalogTitle}</h1>
                </div>
                <p className="text-slate-500">Wymieniaj punkty na fantastyczne nagrody</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-5 py-3 bg-gradient-to-r from-yellow-500/20 to-amber-500/20 rounded-2xl border border-yellow-500/30">
                  <div className="flex items-center gap-2">
                    <Coins className="w-5 h-5 text-yellow-600" />
                    <span className="font-bold text-slate-900 text-xl">{(user?.points_balance || 0).toLocaleString()}</span>
                    <span className="text-slate-500">pkt</span>
                  </div>
                  <p className="text-slate-500 text-xs text-center mt-0.5">Twoje saldo</p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        <div className="flex gap-6">
          {/* Sidebar categories */}
          {categories.length > 0 && (
            <div className="hidden lg:block w-56 flex-shrink-0 space-y-2">
              <p className="text-slate-500 text-xs font-semibold uppercase tracking-wide px-2 mb-3">Kategorie</p>
              <button onClick={() => setActiveCategoryId('all')}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm transition-all ${activeCategoryId === 'all' ? 'bg-purple-600 text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'}`}>
                <Grid3X3 className="w-4 h-4" /> Wszystkie
                <span className="ml-auto text-xs opacity-60">{rawProducts.length}</span>
              </button>
              {categories.map(cat => {
                const count = rawProducts.filter(p => p.category_id === cat.id).length;
                return (
                  <button key={cat.id} onClick={() => setActiveCategoryId(cat.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm transition-all ${activeCategoryId === cat.id ? 'bg-purple-600 text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'}`}>
                    {cat.image_url ? <img src={cat.image_url} alt="" className="w-4 h-4 rounded object-cover" /> : <Package className="w-4 h-4" />}
                    <span className="truncate">{cat.name}</span>
                    <span className="ml-auto text-xs opacity-60">{count}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Main content */}
          <div className="flex-1 min-w-0">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-3 mb-5">
              <div className="relative flex-1 min-w-52">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <Input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Szukaj nagrody..." className="pl-9 bg-slate-100/80 border-purple-200 text-slate-900 h-9" />
                {search && <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2"><X className="w-3.5 h-3.5 text-slate-500" /></button>}
              </div>

              {/* Type filter pills */}
              <div className="flex gap-1.5 flex-wrap">
                {[{v:'all',l:'Wszystkie'}, ...uniqueTypes.map(t => ({v:t, l: PRODUCT_TYPE_CONFIG[t]?.name || t}))].map(f => (
                  <button key={f.v} onClick={() => setActiveType(f.v)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${activeType===f.v ? 'bg-purple-600 text-slate-900' : 'bg-slate-100/80 text-slate-500 hover:text-slate-900'}`}>
                    {f.l}
                  </button>
                ))}
              </div>

              {/* View toggle */}
              <div className="flex gap-1 bg-slate-100/80 rounded-lg p-0.5">
                <button onClick={() => setViewMode('grid')} className={`p-1.5 rounded ${viewMode==='grid' ? 'bg-purple-600 text-slate-900' : 'text-slate-500'}`}><Grid3X3 className="w-4 h-4" /></button>
                <button onClick={() => setViewMode('list')} className={`p-1.5 rounded ${viewMode==='list' ? 'bg-purple-600 text-slate-900' : 'text-slate-500'}`}><List className="w-4 h-4" /></button>
              </div>
            </div>

            {/* Mobile categories */}
            {categories.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-3 mb-4 lg:hidden scrollbar-hide">
                <button onClick={() => setActiveCategoryId('all')}
                  className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm ${activeCategoryId==='all' ? 'bg-purple-600 text-slate-900' : 'bg-slate-100 text-slate-500'}`}>Wszystkie</button>
                {categories.map(cat => (
                  <button key={cat.id} onClick={() => setActiveCategoryId(cat.id)}
                    className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm ${activeCategoryId===cat.id ? 'bg-purple-600 text-slate-900' : 'bg-slate-100 text-slate-500'}`}>
                    {cat.image_url && <img src={cat.image_url} alt="" className="w-4 h-4 rounded object-cover" />}
                    {cat.name}
                  </button>
                ))}
              </div>
            )}

            {/* Results count */}
            {(search || activeCategoryId !== 'all' || activeType !== 'all') && (
              <p className="text-slate-500 text-sm mb-4">Znaleziono: <span className="text-slate-900 font-medium">{filtered.length}</span> nagród</p>
            )}

            {productsLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-purple-500" /></div>
            ) : filtered.length === 0 ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-20">
                <Package className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                <h3 className="text-xl font-semibold text-slate-900 mb-2">{search ? 'Brak wyników' : 'Brak nagród'}</h3>
                <p className="text-slate-500">{search ? `Nic nie pasuje do "${search}"` : 'Administrator wkrótce doda nagrody'}</p>
                {(search || activeCategoryId !== 'all' || activeType !== 'all') && (
                  <Button onClick={() => { setSearch(''); setActiveCategoryId('all'); setActiveType('all'); }} variant="outline" className="mt-4 border-purple-200 text-purple-600 bg-transparent">
                    Pokaż wszystkie
                  </Button>
                )}
              </motion.div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {filtered.map((p, i) => (
                  <motion.div key={p.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                    <ProductCard product={p} user={user} onBuy={setSelectedProduct} viewMode="grid" />
                  </motion.div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {filtered.map((p, i) => (
                  <motion.div key={p.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }}>
                    <ProductCard product={p} user={user} onBuy={setSelectedProduct} viewMode="list" />
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </div>

        {affiliateLoadError && (
          <div className="mt-10 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-medium">Sklep partnerski — błąd połączenia z API</p>
            <p className="mt-1 text-amber-900">{affiliateLoadError.message}</p>
          </div>
        )}
        {affiliateLoading && (affiliateAli.length + affiliateAllegro.length) === 0 && !affiliateLoadError && (
          <div className="flex justify-center py-10 mt-10"><Loader2 className="w-6 h-6 animate-spin text-orange-500" /></div>
        )}
        {affiliateAli.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mt-10">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center">
                <Tag className="w-5 h-5 text-slate-900" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  AliExpress <Badge className="bg-orange-100 text-orange-300 text-[10px]">Za punkty</Badge>
                </h2>
                <p className="text-slate-500 text-sm">Oferty z sieci partnerskich (Admitad / MyLead / TradeDoubler)</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {affiliateAli.slice(0, 20).map((offer, i) => (
                <AffiliateOfferCard key={offer.id} offer={offer} user={user} index={i} onOrder={() => setAffiliateCheckout(offer)} />
              ))}
            </div>
          </motion.div>
        )}
        {affiliateAllegro.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mt-10">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-600 to-amber-500 flex items-center justify-center">
                <Tag className="w-5 h-5 text-slate-900" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  Allegro <Badge className="bg-orange-100 text-orange-700 text-[10px]">Za punkty</Badge>
                </h2>
                <p className="text-slate-500 text-sm">Promocje Allegro z sieci afiliacyjnych</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {affiliateAllegro.slice(0, 20).map((offer, i) => (
                <AffiliateOfferCard key={offer.id} offer={offer} user={user} index={i} onOrder={() => setAffiliateCheckout(offer)} />
              ))}
            </div>
          </motion.div>
        )}

        {/* My AliExpress Orders */}
        {myAffiliateOrders.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mt-10">
            <div className="flex items-center gap-3 mb-4">
              <Truck className="w-5 h-5 text-orange-600" />
              <h2 className="text-lg font-bold text-slate-900">Moje zamówienia AliExpress</h2>
            </div>
            <div className="space-y-2">
              {myAffiliateOrders.map(order => (
                <div key={order.id} className="flex items-center gap-3 p-3 rounded-xl bg-white/60 border border-orange-500/15">
                  {order.product_image ? (
                    <img src={order.product_image} alt="" className="w-10 h-10 rounded-lg object-cover flex-shrink-0" onError={(e) => { e.target.style.display = 'none'; }} />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-orange-100 flex items-center justify-center flex-shrink-0"><Tag className="w-4 h-4 text-orange-600" /></div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-900 text-sm font-medium truncate">{order.product_name}</p>
                    <p className="text-slate-500 text-xs">{Number(order.points_paid).toLocaleString()} pkt</p>
                  </div>
                  <Badge className={`text-[10px] ${
                    order.status === 'completed' ? 'bg-emerald-100 text-emerald-300' :
                    order.status === 'rejected' ? 'bg-red-100 text-red-300' :
                    order.status === 'approved' ? 'bg-blue-100 text-blue-300' :
                    order.status === 'ordered' ? 'bg-cyan-100 text-cyan-600' :
                    'bg-yellow-100 text-yellow-300'
                  }`}>
                    {order.status === 'pending' ? 'Oczekuje' :
                     order.status === 'approved' ? 'Zatwierdzono' :
                     order.status === 'ordered' ? 'Zamówiono' :
                     order.status === 'confirmed' ? 'Potwierdzono' :
                     order.status === 'completed' ? 'Zrealizowano' :
                     order.status === 'rejected' ? 'Odrzucono' : order.status}
                  </Badge>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </div>

      {/* Purchase dialog */}
      <AlertDialog open={!!selectedProduct} onOpenChange={() => setSelectedProduct(null)}>
        <AlertDialogContent className="bg-white border-purple-200">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-900">Potwierdzenie wymiany</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p className="text-slate-500">Czy na pewno chcesz wymienić punkty na:</p>
                <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-100/80 border border-purple-200">
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${PRODUCT_TYPE_CONFIG[selectedProduct?.product_type]?.color || 'from-slate-500 to-slate-700'} flex items-center justify-center overflow-hidden flex-shrink-0`}>
                    {selectedProduct?.image_url ? <img src={selectedProduct.image_url} alt="" className="w-full h-full object-cover" /> : <Gift className="w-5 h-5 text-slate-900" />}
                  </div>
                  <div>
                    <p className="text-slate-900 font-semibold">{selectedProduct?.name}</p>
                    <p className="text-yellow-600 text-sm font-bold">{Number(selectedProduct?.points_price || 0).toLocaleString()} pkt</p>
                  </div>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Saldo po wymianie:</span>
                  <span className={`font-bold ${(user?.points_balance || 0) - (selectedProduct?.points_price || 0) >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                    {((user?.points_balance || 0) - (selectedProduct?.points_price || 0)).toLocaleString()} pkt
                  </span>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-slate-300 text-slate-900 bg-transparent">Anuluj</AlertDialogCancel>
            <AlertDialogAction onClick={() => purchaseMutation.mutate(selectedProduct)} disabled={purchaseMutation.isPending}
              className="bg-gradient-to-r from-purple-600 to-cyan-600">
              {purchaseMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Check className="w-4 h-4 mr-2" />}
              Wymień teraz
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Affiliate checkout dialog */}
      <AlertDialog open={!!affiliateCheckout} onOpenChange={() => setAffiliateCheckout(null)}>
        <AlertDialogContent className="bg-white border-orange-500/30 max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-900 flex items-center gap-2">
              <Tag className="w-5 h-5 text-orange-600" /> Zamówienie AliExpress
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-100/80 border border-orange-500/20">
                  {affiliateCheckout?.image_url ? (
                    <img src={affiliateCheckout.image_url} alt="" className="w-12 h-12 rounded-lg object-cover flex-shrink-0" onError={(e) => { e.target.style.display = 'none'; }} />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-orange-100 flex items-center justify-center flex-shrink-0">
                      <Tag className="w-5 h-5 text-orange-600" />
                    </div>
                  )}
                  <div>
                    <p className="text-slate-900 font-semibold text-sm">{affiliateCheckout?.name}</p>
                    <p className="text-yellow-600 text-sm font-bold">{Number(affiliateCheckout?.points_price || 0).toLocaleString()} pkt</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-600 text-sm">Adres wysyłki</Label>
                  <Textarea
                    id="shipping-address"
                    placeholder="Imię, nazwisko, ulica, nr, kod pocztowy, miasto, kraj"
                    className="bg-slate-100 border-orange-500/30 text-slate-900 min-h-[60px] text-sm"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-600 text-sm">Uwagi (opcjonalne)</Label>
                  <Textarea
                    id="order-notes"
                    placeholder="Kolor, rozmiar, wariant produktu..."
                    className="bg-slate-100 border-orange-500/30 text-slate-900 min-h-[40px] text-sm"
                  />
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Saldo po zamówieniu:</span>
                  <span className={`font-bold ${(user?.points_balance || 0) - (affiliateCheckout?.points_price || 0) >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                    {((user?.points_balance || 0) - (affiliateCheckout?.points_price || 0)).toLocaleString()} pkt
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Zamówienie zostanie złożone po akceptacji administratora. Punkty zostaną pobrane natychmiast i zwrócone w przypadku odrzucenia.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-slate-300 text-slate-900 bg-transparent">Anuluj</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const addr = document.getElementById('shipping-address')?.value || '';
                const notes = document.getElementById('order-notes')?.value || '';
                if (!addr.trim()) { toast.error('Podaj adres wysyłki'); return; }
                affiliateOrderMutation.mutate({ offer_id: affiliateCheckout.id, shipping_address: addr, user_notes: notes });
              }}
              disabled={affiliateOrderMutation.isPending || (user?.points_balance || 0) < (affiliateCheckout?.points_price || 0)}
              className="bg-gradient-to-r from-orange-600 to-amber-600"
            >
              {affiliateOrderMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <ShoppingCart className="w-4 h-4 mr-2" />}
              Zamów za punkty
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
