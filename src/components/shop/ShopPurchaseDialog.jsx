import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { buildFunctionsUrl, readFunctionsJson, supabaseAuthHeaders } from '@/lib/functionsHttp';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Coins, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { computeHybridSplit, getShopPaymentOptions } from '@/lib/shopPricing';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';

export default function ShopPurchaseDialog({ product, user, pointRate, open, onOpenChange }) {
  const queryClient = useQueryClient();
  const [paymentMode, setPaymentMode] = useState('points');
  const [hybridPoints, setHybridPoints] = useState(0);

  const opts = useMemo(
    () => (product ? getShopPaymentOptions(product, pointRate) : null),
    [product, pointRate],
  );

  const hybrid = useMemo(() => {
    if (!product) return { points: 0, cashGroszeDue: 0 };
    return computeHybridSplit(product, pointRate, user?.points_balance, hybridPoints);
  }, [product, pointRate, user?.points_balance, hybridPoints]);

  useEffect(() => {
    if (!product || !opts) return;
    setPaymentMode(opts.allowsPoints ? 'points' : 'cash');
    const max = Math.min(user?.points_balance || 0, opts.pointsPrice);
    setHybridPoints(Math.floor(max / 2));
  }, [product?.id, opts, user?.points_balance]);

  const purchaseMutation = useMutation({
    mutationFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) throw new Error('Nie jesteś zalogowany');
      const url = await buildFunctionsUrl('/functions/v1/proxy-shop-purchase');
      const points_to_use = paymentMode === 'hybrid' ? hybrid.points : paymentMode === 'points' ? opts.pointsPrice : 0;
      const res = await fetch(url, {
        method: 'POST',
        headers: supabaseAuthHeaders(session.session.access_token),
        body: JSON.stringify({
          product_id: product.id,
          payment_mode: paymentMode,
          points_to_use,
        }),
      });
      const { data: json, parseError } = await readFunctionsJson(res);
      if (parseError) throw new Error(parseError);
      if (!res.ok) throw new Error(json?.error || json?.message || `Błąd ${res.status}`);
      return json;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      onOpenChange(false);
      if (data.checkout_url) {
        toast.message('Przekierowanie do bezpiecznej płatności Stripe…');
        window.location.href = data.checkout_url;
        return;
      }
      if (data.payment_pending) {
        toast.warning(data.message || `Do zapłaty: ${data.cash_due_pln} zł.`);
      } else {
        toast.success('Zakup udany!');
      }
    },
    onError: (e) => toast.error(e.message),
  });

  if (!product || !opts) return null;

  const balance = user?.points_balance || 0;
  const cashPln = (opts.totalGrosze / 100).toFixed(2);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="bg-white border-purple-200 max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-slate-900">Zakup: {product.name}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-4 text-left">
              <p className="text-slate-600 text-sm">
                Wybierz sposób płatności. Kurs: 1 netpunktów = {pointRate} zł.
              </p>
              <div className="flex flex-wrap gap-2">
                {opts.allowsPoints && (
                  <Button
                    type="button"
                    size="sm"
                    variant={paymentMode === 'points' ? 'default' : 'outline'}
                    onClick={() => setPaymentMode('points')}
                    disabled={balance < opts.pointsPrice}
                  >
                    <Coins className="w-3.5 h-3.5 mr-1" />
                    <NetPunktAmount value={opts.pointsPrice} />
                  </Button>
                )}
                {opts.allowsCash && (
                  <Button
                    type="button"
                    size="sm"
                    variant={paymentMode === 'cash' ? 'default' : 'outline'}
                    onClick={() => setPaymentMode('cash')}
                  >
                    {cashPln} zł
                  </Button>
                )}
                {opts.allowsHybrid && balance > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant={paymentMode === 'hybrid' ? 'default' : 'outline'}
                    onClick={() => setPaymentMode('hybrid')}
                  >
                    Punkty + zł
                  </Button>
                )}
              </div>

              {paymentMode === 'hybrid' && (
                <div className="space-y-2 rounded-lg border border-purple-100 p-3">
                  <p className="text-sm text-slate-700">
                    Punkty do użycia: <strong>{hybrid.points.toLocaleString()}</strong>
                  </p>
                  <Slider
                    min={0}
                    max={Math.min(balance, opts.pointsPrice)}
                    step={1}
                    value={[hybridPoints]}
                    onValueChange={(v) => setHybridPoints(v[0] ?? 0)}
                  />
                  <p className="text-sm text-slate-600">
                    Do zapłaty gotówką: <strong>{(hybrid.cashGroszeDue / 100).toFixed(2)} zł</strong>
                  </p>
                </div>
              )}

              {paymentMode === 'points' && balance < opts.pointsPrice && (
                <p className="text-red-600 text-sm">Za mało punktów na pełną zapłatę.</p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="border-purple-200">Anuluj</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              purchaseMutation.mutate();
            }}
            disabled={purchaseMutation.isPending}
            className="bg-gradient-to-r from-purple-600 to-cyan-600"
          >
            {purchaseMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <Check className="w-4 h-4 mr-2" />
            )}
            Potwierdź
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}