import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { buildFunctionsUrl, readFunctionsJson, supabaseAuthHeaders } from '@/lib/functionsHttp';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Loader2, MapPin, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { getShopPaymentOptions } from '@/lib/shopPricing';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import { getProductSourceUrl, MARKETPLACE_PORTAL_LABELS } from '@/lib/marketplaceShop';
import ShopProductGallery from '@/components/shop/ShopProductGallery.jsx';
import ShopPriceDisplay from '@/components/shop/ShopPriceDisplay.jsx';
import ShopProductPriceTrend from '@/components/shop/ShopProductPriceTrend.jsx';
import { getEffectiveShopPlnPrice, getEffectiveShopPointsPrice } from '@/lib/marketplaceShopPricing';

const fieldClass = 'bg-white border-2 border-slate-300 text-slate-900 placeholder:text-slate-400 focus-visible:ring-purple-500';

export default function MarketplaceShopPurchaseDialog({
  product,
  user,
  pointRate,
  marketplacePointsEnabled,
  marketplacePricingOpts,
  open,
  onOpenChange,
}) {
  const queryClient = useQueryClient();
  const [delivery, setDelivery] = useState({
    full_name: '',
    street_address: '',
    postal_code: '',
    city: '',
    country: 'Polska',
    phone_number: '',
    email: '',
    notes: '',
  });

  const productAllowsPoints = product?.allow_points_payment !== false;
  const pointsGloballyOn = marketplacePointsEnabled !== false && marketplacePointsEnabled !== 'false';

  const effectivePoints = useMemo(
    () => getEffectiveShopPointsPrice(product, marketplacePricingOpts || { pointRate }),
    [product, marketplacePricingOpts, pointRate],
  );
  const effectivePln = useMemo(
    () => getEffectiveShopPlnPrice(product, marketplacePricingOpts || { pointRate }),
    [product, marketplacePricingOpts, pointRate],
  );

  const opts = useMemo(
    () => getShopPaymentOptions(product, pointRate, {
      allowPointsPayment: productAllowsPoints && pointsGloballyOn,
      pointsPrice: effectivePoints,
    }),
    [product, pointRate, productAllowsPoints, pointsGloballyOn, effectivePoints],
  );

  useEffect(() => {
    if (!product || !user || !open) return;
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
    setDelivery({
      full_name: name || user.display_name || '',
      street_address: user.street_address || '',
      postal_code: user.postal_code || '',
      city: user.city || '',
      country: user.country || 'Polska',
      phone_number: user.phone_number || '',
      email: user.email || user.billing_email || '',
      notes: '',
    });
  }, [product?.id, user, open]);

  const purchaseMutation = useMutation({
    mutationFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) throw new Error('Nie jesteś zalogowany');
      if (!opts.allowsPoints) throw new Error('Płatność punktami jest wyłączona dla tego produktu.');
      if ((user?.points_balance || 0) < opts.pointsPrice) {
        throw new Error('Nie masz wystarczającej liczby netPunktów.');
      }
      if (!delivery.full_name?.trim()) throw new Error('Podaj imię i nazwisko odbiorcy.');
      if (!delivery.street_address?.trim()) throw new Error('Podaj adres dostawy.');
      if (!delivery.postal_code?.trim() || !delivery.city?.trim()) {
        throw new Error('Podaj kod pocztowy i miasto.');
      }
      if (!delivery.phone_number?.trim()) throw new Error('Podaj numer telefonu.');
      if (!delivery.email?.trim()) throw new Error('Podaj e-mail kontaktowy.');

      const url = await buildFunctionsUrl('/functions/v1/proxy-shop-purchase');
      const res = await fetch(url, {
        method: 'POST',
        headers: supabaseAuthHeaders(session.session.access_token),
        body: JSON.stringify({
          product_id: product.id,
          payment_mode: 'points',
          points_to_use: opts.pointsPrice,
          delivery_details: {
            full_name: delivery.full_name.trim(),
            street_address: delivery.street_address.trim(),
            postal_code: delivery.postal_code.trim(),
            city: delivery.city.trim(),
            country: delivery.country.trim() || 'Polska',
            phone_number: delivery.phone_number.trim(),
            email: delivery.email.trim(),
            notes: delivery.notes?.trim() || '',
          },
        }),
      });
      const { data: json, parseError } = await readFunctionsJson(res);
      if (parseError) throw new Error(parseError);
      if (!res.ok) throw new Error(json?.error || json?.message || `Błąd ${res.status}`);
      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      onOpenChange(false);
      toast.success('Zamówienie złożone! Administrator zrealizuje wysyłkę po weryfikacji danych.');
    },
    onError: (e) => toast.error(e.message),
  });

  if (!product || !opts) return null;

  const balance = user?.points_balance || 0;
  const portalLabel = MARKETPLACE_PORTAL_LABELS[product.product_type] || 'zewnętrznym';
  const sourceUrl = getProductSourceUrl(product);
  const set = (key, val) => setDelivery((p) => ({ ...p, [key]: val }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white border-2 border-purple-300 max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-slate-900 text-xl flex items-center gap-2">
            <Package className="w-5 h-5 text-orange-600 shrink-0" />
            Zakup ze sklepu {portalLabel}
          </DialogTitle>
          <DialogDescription className="text-slate-600 text-left">
            {product.name}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <ShopProductGallery product={product} />

          <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">Cena przedmiotu</p>
            <ShopPriceDisplay
              plnValue={effectivePln}
              pointsValue={opts.pointsPrice}
              plnClassName="text-xl font-semibold text-amber-900 tabular-nums"
              pointsNumberClassName="text-2xl font-bold text-amber-800"
            />
            {product.source_price_text && (
              <p className="text-xs text-slate-600">
                Cena na stronie źródłowej: {product.source_price_text}
                {' '}(w tym ok. +{marketplacePricingOpts?.serviceFeePercent ?? 5}% opłaty serwisowej)
              </p>
            )}
            <p className="text-sm text-slate-700">
              Twoje saldo:{' '}
              <NetPunktAmount value={balance} numberClassName="font-semibold" />
            </p>
          </div>

          <ShopProductPriceTrend productId={product.id} compact />

          {!opts.allowsPoints && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              Administrator wyłączył zapłatę netPunktami za ten produkt. Skontaktuj się z supportem.
            </p>
          )}

          {opts.allowsPoints && balance < opts.pointsPrice && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              Brakuje Ci netPunktów na pełny zakup (potrzebujesz {opts.pointsPrice.toLocaleString('pl-PL')}).
            </p>
          )}

          {opts.allowsPoints && (
            <DeliveryFieldsBlock delivery={delivery} set={set} />
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="border-slate-400">
            Anuluj
          </Button>
          <Button
            type="button"
            disabled={
              purchaseMutation.isPending
              || !opts.allowsPoints
              || balance < opts.pointsPrice
            }
            className="bg-gradient-to-r from-orange-600 to-amber-600 text-white"
            onClick={() => purchaseMutation.mutate()}
          >
            {purchaseMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <Check className="w-4 h-4 mr-2" />
            )}
            Zapłać netPunktami i złóż zamówienie
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeliveryFieldsBlock({ delivery, set }) {
  return (
    <div className="space-y-3 rounded-xl border-2 border-slate-300 bg-slate-50 p-4">
      <p className="font-semibold text-slate-900 flex items-center gap-2">
        <MapPin className="w-4 h-4 text-purple-600" />
        Potwierdź adres i dane do wysyłki
      </p>
      <p className="text-xs text-slate-600 leading-relaxed">
        Zamówienie zostanie przekazane do realizacji. Po złożeniu zamówienia zostaniesz poinformowany,
        a jak tylko będzie to możliwe otrzymasz link śledzący przesyłkę. Staramy się by przesyłki nie
        zawierały dodatkowych opłat, lecz mogą takie zawierać.
      </p>
      <DeliveryFieldGrid delivery={delivery} set={set} />
    </div>
  );
}

function DeliveryFieldGrid({ delivery, set }) {
  return (
    <>
      <DeliveryLabeledField label="Imię i nazwisko *" id="mp-name">
        <Input id="mp-name" className={fieldClass} value={delivery.full_name} onChange={(e) => set('full_name', e.target.value)} />
      </DeliveryLabeledField>
      <DeliveryLabeledField label="Ulica i numer *" id="mp-street">
        <Input id="mp-street" className={fieldClass} value={delivery.street_address} onChange={(e) => set('street_address', e.target.value)} />
      </DeliveryLabeledField>
      <div className="grid grid-cols-2 gap-3">
        <DeliveryLabeledField label="Kod pocztowy *" id="mp-postal">
          <Input id="mp-postal" className={fieldClass} value={delivery.postal_code} onChange={(e) => set('postal_code', e.target.value)} />
        </DeliveryLabeledField>
        <DeliveryLabeledField label="Miasto *" id="mp-city">
          <Input id="mp-city" className={fieldClass} value={delivery.city} onChange={(e) => set('city', e.target.value)} />
        </DeliveryLabeledField>
      </div>
      <DeliveryLabeledField label="Telefon *" id="mp-phone">
        <Input id="mp-phone" className={fieldClass} value={delivery.phone_number} onChange={(e) => set('phone_number', e.target.value)} />
      </DeliveryLabeledField>
      <DeliveryLabeledField label="E-mail *" id="mp-email">
        <Input id="mp-email" type="email" className={fieldClass} value={delivery.email} onChange={(e) => set('email', e.target.value)} />
      </DeliveryLabeledField>
      <DeliveryLabeledField label="Uwagi do zamówienia" id="mp-notes">
        <Textarea id="mp-notes" rows={2} className={fieldClass} value={delivery.notes} onChange={(e) => set('notes', e.target.value)} />
      </DeliveryLabeledField>
    </>
  );
}

function DeliveryLabeledField({ label, id, children }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-slate-800 font-medium text-sm">{label}</Label>
      {children}
    </div>
  );
}