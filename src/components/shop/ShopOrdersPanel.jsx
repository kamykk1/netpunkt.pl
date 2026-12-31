import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Loader2, Package, ExternalLink, Truck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import { SHOP_ORDER_STATUSES } from '@/lib/shopOrderStatusTemplates';
import { trackingCarrierLabel } from '@/lib/shopTrackingCarrier';
import { format } from 'date-fns';
import { pl } from 'date-fns/locale';

const STATUS_CLASS = {
  pending: 'bg-amber-100 text-amber-800',
  processing: 'bg-blue-100 text-blue-800',
  ordered_at_supplier: 'bg-indigo-100 text-indigo-800',
  shipped: 'bg-sky-100 text-sky-800',
  delivered: 'bg-emerald-100 text-emerald-800',
  completed: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-red-100 text-red-700',
  awaiting_payment: 'bg-slate-200 text-slate-700',
};

export default function ShopOrdersPanel({ userId }) {
  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['myShopOrders', userId],
    queryFn: () => base44.entities.ShopOrder.filter({ user_id: userId }, '-created_date', 40),
    enabled: !!userId,
    refetchInterval: 60_000,
  });

  if (!userId) return null;
  if (isLoading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="w-7 h-7 animate-spin text-purple-500" />
      </div>
    );
  }

  return (
    <Card className="bg-white border-purple-200">
      <CardHeader>
        <CardTitle className="text-slate-900 flex items-center gap-2 text-lg">
          <Package className="w-5 h-5 text-emerald-600" />
          Zamówienia nagród
        </CardTitle>
        <p className="text-sm text-slate-500">
          Status realizacji i śledzenie przesyłek z sklepu punktowego.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {orders.length === 0 ? (
          <p className="text-slate-500 text-sm">Nie masz jeszcze zamówień ze sklepu.</p>
        ) : (
          orders.map((order) => {
            const stLabel = SHOP_ORDER_STATUSES[order.status]?.label || order.status;
            const stClass = STATUS_CLASS[order.status] || STATUS_CLASS.pending;
            const pts = order.points_cost ?? order.points_paid ?? 0;
            return (
              <div
                key={order.id}
                className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-4"
              >
                {order.product_image && (
                  <img
                    src={order.product_image}
                    alt=""
                    className="w-20 h-20 object-cover rounded-lg border border-slate-100 shrink-0"
                  />
                )}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-900">{order.product_name}</h3>
                    <Badge className={stClass}>{stLabel}</Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {order.created_date
                      ? format(new Date(order.created_date), 'd MMM yyyy, HH:mm', { locale: pl })
                      : ''}
                    {' · #'}
                    {order.id?.slice(-6).toUpperCase()}
                  </p>
                  <NetPunktAmount value={pts} numberClassName="text-amber-700 font-semibold" />
                  {order.status_message && (
                    <p className="text-sm text-slate-700 bg-slate-50 border border-slate-100 rounded-lg p-2">
                      {order.status_message}
                    </p>
                  )}
                  {order.tracking_url && (
                    <a
                      href={order.tracking_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-purple-700 font-medium hover:underline"
                    >
                      <Truck className="w-4 h-4" />
                      Śledź przesyłkę
                      {order.tracking_carrier && (
                        <span className="text-slate-500 font-normal">
                          ({trackingCarrierLabel(order.tracking_carrier)})
                        </span>
                      )}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}