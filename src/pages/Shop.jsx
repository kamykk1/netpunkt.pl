import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { 
  ShoppingBag, Star, Zap, Gift, Crown, Tag,
  Loader2, ShoppingCart, ExternalLink, Heart
} from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ShopPurchaseDialog from '@/components/shop/ShopPurchaseDialog';
import MarketplaceShopPurchaseDialog from '@/components/shop/MarketplaceShopPurchaseDialog.jsx';
import ShopProductShowcase from '@/components/shop/ShopProductShowcase.jsx';
import ShopProductGallery from '@/components/shop/ShopProductGallery.jsx';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import { getShopPaymentOptions } from '@/lib/shopPricing';
import {
  getProductSourceUrl,
  isMarketplaceProductType,
  MARKETPLACE_PORTAL_LABELS,
  parseGalleryImages,
  logShopProductSourceClick,
  logShopProductPurchaseClick,
  ensureShopProductMedia,
  subscribeShopProductAvailabilityWatch,
  toggleShopWishlist,
} from '@/lib/marketplaceShop';
import { getEffectiveShopPlnPrice, getEffectiveShopPointsPrice } from '@/lib/marketplaceShopPricing';
import ShopPriceDisplay from '@/components/shop/ShopPriceDisplay.jsx';

const PRODUCT_TYPE_CONFIG = {
  vip: { name: 'VIP', icon: Crown, color: 'from-yellow-500 to-amber-600' },
  boost: { name: 'Boost', icon: Zap, color: 'from-purple-500 to-pink-500' },
  voucher: { name: 'Voucher', icon: Gift, color: 'from-emerald-500 to-teal-500' },
  physical: { name: 'Fizyczny', icon: ShoppingBag, color: 'from-blue-500 to-indigo-500' },
  aliexpress: { name: 'AliExpress', icon: Tag, color: 'from-orange-500 to-red-500' },
  temu: { name: 'Temu', icon: Tag, color: 'from-red-500 to-rose-600' },
  allegro: { name: 'Allegro', icon: Tag, color: 'from-orange-400 to-amber-600' },
  custom: { name: 'Sklep', icon: ShoppingBag, color: 'from-slate-500 to-slate-700' },
  avatar: { name: 'Awatar', icon: Star, color: 'from-pink-500 to-rose-600' },
  chat_emoji: { name: 'Emotki', icon: Star, color: 'from-violet-500 to-purple-600' },
  profile_frame: { name: 'Ramka', icon: Crown, color: 'from-cyan-500 to-blue-600' },
};

export default function Shop() {
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [activeType, setActiveType] = useState('all');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get('shop_payment');
    if (!payment) return;
    if (payment === 'success') {
      toast.success('Dziękujemy! Płatność Stripe zakończona — nagroda pojawi się po potwierdzeniu webhooka.');
    } else if (payment === 'cancel') {
      toast.message('Płatność anulowana. Możesz spróbować ponownie.');
    }
    params.delete('shop_payment');
    params.delete('order_id');
    const qs = params.toString();
    const next = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
    window.history.replaceState({}, '', next);
  }, []);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me()
  });

  const queryClient = useQueryClient();

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['shopProducts'],
    queryFn: () => base44.entities.ShopProduct.filter({ status: 'active' })
  });

  const marketplaceProductIds = useMemo(
    () => products.filter((p) => isMarketplaceProductType(p.product_type)).map((p) => p.id).join(','),
    [products],
  );

  useEffect(() => {
    if (!user?.id || !marketplaceProductIds) return;
    let cancelled = false;
    (async () => {
      let refreshed = false;
      for (const id of marketplaceProductIds.split(',').slice(0, 6)) {
        if (cancelled || !id) break;
        const res = await ensureShopProductMedia(id);
        if (res?.ok) refreshed = true;
      }
      if (refreshed && !cancelled) {
        queryClient.invalidateQueries({ queryKey: ['shopProducts'] });
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id, marketplaceProductIds, queryClient]);

  const { data: settings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list()
  });

  const getSetting = (key, defaultValue) => {
    const setting = settings.find(s => s.setting_key === key);
    return setting ? setting.setting_value : defaultValue;
  };

  const pointRate = parseFloat(getSetting('point_rate', '0.10'));
  const marketplacePointsEnabled = getSetting('shop_marketplace_points_enabled', 'true');
  const marketplacePricingOpts = useMemo(() => ({
    pointRate,
    serviceFeePercent: parseFloat(getSetting('shop_marketplace_service_fee_percent', '5')) || 5,
    fxUsdPln: parseFloat(getSetting('shop_fx_usd_pln', '4')) || 4,
    fxEurPln: parseFloat(getSetting('shop_fx_eur_pln', '4.3')) || 4.3,
  }), [settings, pointRate]);

  const { data: bestsellerRows = [] } = useQuery({
    queryKey: ['shopBestsellers'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_shop_bestseller_product_ids', { p_limit: 3 });
      if (error) throw error;
      return data || [];
    },
    staleTime: 60_000,
  });

  const promotedProducts = useMemo(
    () => products
      .filter((p) => p.shop_promoted && p.status === 'active')
      .sort((a, b) => (a.shop_promoted_sort || 99) - (b.shop_promoted_sort || 99)),
    [products],
  );

  const bestsellerProducts = useMemo(() => {
    const ids = bestsellerRows
      .filter((r) => Number(r.purchase_score) > 0)
      .map((r) => r.product_id);
    const byId = new Map(products.map((p) => [p.id, p]));
    return ids.map((id) => byId.get(id)).filter(Boolean);
  }, [bestsellerRows, products]);

  const handleSeeMore = (product) => {
    setActiveType('all');
    window.requestAnimationFrame(() => {
      document.getElementById(`shop-product-${product.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
  };

  const filteredProducts = products.filter(p => {
    if (activeType === 'all') return true;
    if (activeType === 'marketplace') return isMarketplaceProductType(p.product_type);
    return p.product_type === activeType;
  });

  const shopOptsFor = (product) => {
    const effPts = isMarketplaceProductType(product?.product_type)
      ? getEffectiveShopPointsPrice(product, marketplacePricingOpts)
      : undefined;
    return getShopPaymentOptions(product, pointRate, {
      pointsPrice: effPts,
      allowPointsPayment: isMarketplaceProductType(product?.product_type)
        ? product?.allow_points_payment !== false && marketplacePointsEnabled !== false && marketplacePointsEnabled !== 'false'
        : true,
    });
  };

  const canPurchase = (product) => {
    const opts = shopOptsFor(product);
    const balance = user?.points_balance || 0;
    if (opts.allowsCash) return true;
    if (opts.allowsPoints && balance >= opts.pointsPrice) return true;
    if (opts.allowsHybrid && balance > 0) return true;
    return false;
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-slate-900">Sklep z nagrodami</h1>
              <p className="text-slate-500 mt-1">Płać punktami, złotówkami lub kombinacją (hybryda)</p>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-500/20 to-cyan-500/20 rounded-full border border-purple-200">
              <NetPunktAmount
                value={user?.points_balance || 0}
                showWord={false}
                numberClassName="font-bold text-slate-900 text-lg"
                iconClassName="w-5 h-5 text-amber-500 shrink-0"
              />
            </div>
          </div>
        </motion.div>

        <ShopProductShowcase
          title="Promowane"
          subtitle="Wybrane przez administratora"
          products={promotedProducts}
          onSeeMore={handleSeeMore}
        />
        <ShopProductShowcase
          title="Najczęściej kupowane"
          subtitle="Na podstawie kliknięć „Kup” i zamówień"
          products={bestsellerProducts}
          onSeeMore={handleSeeMore}
        />

        {/* Tabs */}
        <Tabs value={activeType} onValueChange={setActiveType} className="mb-6">
          <TabsList className="bg-white border border-purple-200 p-1 flex-wrap h-auto">
            <TabsTrigger value="all" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
              Wszystkie
            </TabsTrigger>
            <TabsTrigger value="vip" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
              <Crown className="w-4 h-4 mr-1" /> VIP
            </TabsTrigger>
            <TabsTrigger value="boost" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
              <Zap className="w-4 h-4 mr-1" /> Boost
            </TabsTrigger>
            <TabsTrigger value="voucher" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
              <Gift className="w-4 h-4 mr-1" /> Vouchery
            </TabsTrigger>
            <TabsTrigger value="marketplace" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
              <Tag className="w-4 h-4 mr-1" /> Portale (AE / Temu / Allegro)
            </TabsTrigger>
            <TabsTrigger value="avatar" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
              <Star className="w-4 h-4 mr-1" /> Awatary
            </TabsTrigger>
            <TabsTrigger value="chat_emoji" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
              <Star className="w-4 h-4 mr-1" /> Emotki
            </TabsTrigger>
            <TabsTrigger value="profile_frame" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
              <Crown className="w-4 h-4 mr-1" /> Ramki
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Products Grid */}
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredProducts.map((product, index) => {
              const config = PRODUCT_TYPE_CONFIG[product.product_type] || PRODUCT_TYPE_CONFIG.voucher;
              const Icon = config.icon;
              const affordable = canPurchase(product);
              
              return (
                <motion.div
                  key={product.id}
                  id={`shop-product-${product.id}`}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <Card className={`bg-slate-200/500 border-purple-200 overflow-hidden group scroll-mt-24 ${!affordable ? 'opacity-60' : ''}`}>
                    {product.image_url || (isMarketplaceProductType(product.product_type) && parseGalleryImages(product.gallery_images).length) ? (
                      <div className="relative">
                        {isMarketplaceProductType(product.product_type) ? (
                          <ShopProductGallery product={product} compact className="[&_img]:group-hover:scale-105 [&_img]:transition-transform" />
                        ) : (
                          <div className="relative h-40 overflow-hidden">
                            <img
                              src={product.image_url}
                              alt={product.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#1a1a2e] to-transparent" />
                          </div>
                        )}
                        <Badge className={`absolute top-3 left-3 z-10 bg-gradient-to-r ${config.color} text-slate-900`}>
                          <Icon className="w-3 h-3 mr-1" />
                          {config.name}
                        </Badge>
                      </div>
                    ) : (
                      <div className={`h-32 bg-gradient-to-br ${config.color} flex items-center justify-center`}>
                        <Icon className="w-12 h-12 text-slate-900/80" />
                      </div>
                    )}
                    <CardContent className="p-5">
                      <h3 className="font-semibold text-slate-900 text-lg mb-2">{product.name}</h3>
                      <p className="text-slate-500 text-sm line-clamp-2 mb-4">{product.description}</p>
                      
                      {/* Benefits */}
                      {product.product_type === 'vip' && product.vip_days && (
                        <p className="text-purple-600 text-sm mb-2">🎖️ {product.vip_days} dni VIP</p>
                      )}
                      {product.product_type === 'boost' && product.boost_multiplier && (
                        <p className="text-pink-600 text-sm mb-2">⚡ x{product.boost_multiplier} przez {product.boost_hours}h</p>
                      )}
                      {product.product_type === 'avatar' && (
                        <p className="text-pink-600 text-sm mb-2">{product.item_value ? `Awatar: ${product.item_value}` : 'Specjalny awatar'}</p>
                      )}
                      {product.product_type === 'chat_emoji' && (
                        <p className="text-violet-400 text-sm mb-2">Unikalne emotki do czatu w grze</p>
                      )}
                      {product.product_type === 'profile_frame' && (
                        <p className="text-cyan-600 text-sm mb-2">Unikalna ramka dla Twojego profilu</p>
                      )}
                      
                      <div className="mb-4">
                        {isMarketplaceProductType(product.product_type) ? (
                          <ShopPriceDisplay
                            plnValue={getEffectiveShopPlnPrice(product, marketplacePricingOpts)}
                            pointsValue={getEffectiveShopPointsPrice(product, marketplacePricingOpts)}
                          />
                        ) : (
                          <div className="flex items-center justify-between">
                            <NetPunktAmount
                              value={product.points_price}
                              showWord={false}
                              numberClassName="font-bold text-lg text-yellow-600"
                              iconClassName="w-5 h-5 text-amber-500 shrink-0"
                              className="text-yellow-600"
                            />
                            {product.cash_price > 0 && (
                              <span className="text-slate-500 text-sm">
                                lub {(product.cash_price / 100).toFixed(2)} zł
                              </span>
                            )}
                          </div>
                        )}
                        {isMarketplaceProductType(product.product_type) && product.source_price_text && (
                          <p className="text-[11px] text-slate-500 mt-2 leading-snug">
                            Porównanie: tutaj płacisz netPunktami z opłatą serwisową i obsługą zamówienia;
                            na portalu zewnętrznym płacisz samodzielnie (możliwe cło i opłaty lokalne).
                          </p>
                        )}
                        {isMarketplaceProductType(product.product_type)
                          && (product.estimated_delivery_days || product.delivery_estimate_text) && (
                          <p className="text-xs text-slate-600 mt-1">
                            Szac. dostawa:{' '}
                            {product.delivery_estimate_text
                              || `ok. ${product.estimated_delivery_days} dni roboczych`}
                          </p>
                        )}
                      </div>

                      {user?.id && isMarketplaceProductType(product.product_type) && (
                        <div className="flex flex-col gap-1 mb-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="w-full text-xs text-slate-600"
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                const r = await toggleShopWishlist(product.id);
                                toast.success(r?.in_wishlist ? 'Dodano do listy życzeń.' : 'Usunięto z listy życzeń.');
                              } catch (err) {
                                toast.error(err?.message || 'Lista życzeń');
                              }
                            }}
                          >
                            <Heart className="w-3.5 h-3.5 mr-1" />
                            Lista życzeń
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="w-full text-xs text-slate-600"
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                await subscribeShopProductAvailabilityWatch(product.id, 'unavailable');
                                toast.success('Powiadomimy, gdy produkt stanie się niedostępny.');
                              } catch (err) {
                                toast.error(err?.message || 'Obserwacja');
                              }
                            }}
                          >
                            Powiadom, gdy niedostępny
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="w-full text-xs text-slate-600"
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                await subscribeShopProductAvailabilityWatch(product.id, 'available');
                                toast.success('Powiadomimy, gdy produkt wróci do sklepu.');
                              } catch (err) {
                                toast.error(err?.message || 'Obserwacja');
                              }
                            }}
                          >
                            Powiadom, gdy znów dostępny
                          </Button>
                        </div>
                      )}

                      <Button
                        onClick={() => {
                          logShopProductPurchaseClick(product.id);
                          setSelectedProduct(product);
                        }}
                        disabled={!affordable}
                        className={`w-full ${affordable 
                          ? `bg-gradient-to-r ${config.color} hover:opacity-90` 
                          : 'bg-slate-200 cursor-not-allowed'} text-slate-900`}
                      >
                        {affordable ? (
                          <>
                            <ShoppingCart className="w-4 h-4 mr-2" />
                            Kup
                          </>
                        ) : (
                          'Niedostępne'
                        )}
                      </Button>

                      {(() => {
                        const sourceUrl = getProductSourceUrl(product);
                        if (!sourceUrl) return null;
                        const portalLabel = MARKETPLACE_PORTAL_LABELS[product.product_type] || 'źródle';
                        return (
                          <>
                            <a
                              href={sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block mt-2"
                              onClick={() => logShopProductSourceClick(product.id)}
                            >
                              <Button variant="outline" className="w-full border-orange-500/30 text-orange-600">
                                <ExternalLink className="w-4 h-4 mr-2" />
                                Zobacz w {portalLabel}
                              </Button>
                            </a>
                          </>
                        );
                      })()}
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-16"
          >
            <ShoppingBag className="w-16 h-16 mx-auto text-slate-600 mb-4" />
            <h3 className="text-xl font-semibold text-slate-900 mb-2">Brak produktów</h3>
            <p className="text-slate-500">Wróć później, aby zobaczyć nowe nagrody</p>
          </motion.div>
        )}
      </div>

      {selectedProduct && isMarketplaceProductType(selectedProduct.product_type) ? (
        <MarketplaceShopPurchaseDialog
          product={selectedProduct}
          user={user}
          pointRate={pointRate}
          marketplacePointsEnabled={marketplacePointsEnabled}
          marketplacePricingOpts={marketplacePricingOpts}
          open
          onOpenChange={(open) => { if (!open) setSelectedProduct(null); }}
        />
      ) : (
        <ShopPurchaseDialog
          product={selectedProduct}
          user={user}
          pointRate={pointRate}
          open={!!selectedProduct}
          onOpenChange={(open) => { if (!open) setSelectedProduct(null); }}
        />
      )}
    </div>
  );
}