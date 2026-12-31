import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ShoppingBag, Package, Clock, CheckCircle, XCircle, Loader2,
  User, Coins, Eye, Search, MapPin, Phone
} from 'lucide-react';
import { sendNotification } from '@/components/notifications/notificationHelpers.jsx';
import {
  SHOP_ORDER_STATUSES,
  STATUS_MESSAGE_TEMPLATES,
} from '@/lib/shopOrderStatusTemplates';
import {
  detectTrackingCarrier,
  isValidHttpUrl,
  trackingCarrierLabel,
} from '@/lib/shopTrackingCarrier';

const STATUS_ICON = {
  pending: Clock,
  processing: Package,
  ordered_at_supplier: Package,
  shipped: Package,
  delivered: CheckCircle,
  completed: CheckCircle,
  cancelled: XCircle,
  awaiting_payment: Clock,
};

const STATUS_CONFIG = Object.fromEntries(
  Object.entries(SHOP_ORDER_STATUSES).map(([key, { label }]) => [
    key,
    {
      label,
      icon: STATUS_ICON[key] || Clock,
      color: key === 'cancelled'
        ? 'bg-red-100 text-red-500 border-red-500/30'
        : key === 'completed' || key === 'delivered'
          ? 'bg-emerald-100 text-emerald-600 border-emerald-500/30'
          : 'bg-amber-100 text-amber-600 border-amber-500/30',
    },
  ]),
);

function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
  const Icon = cfg.icon;
  return (
    <Badge className={`${cfg.color} border gap-1`}>
      <Icon className="w-3 h-3" />
      {cfg.label}
    </Badge>
  );
}

function OrderDetailDialog({ order, onClose, onUpdateStatus }) {
  const [status, setStatus] = useState(order?.status || 'pending');
  const [adminNote, setAdminNote] = useState(order?.admin_note || '');
  const [statusMessage, setStatusMessage] = useState(order?.status_message || '');
  const [trackingUrl, setTrackingUrl] = useState(order?.tracking_url || '');
  const [saving, setSaving] = useState(false);

  if (!order) return null;

  const applyTemplate = () => {
    const tpl = STATUS_MESSAGE_TEMPLATES[status];
    if (tpl) setStatusMessage(tpl);
  };

  const handleSave = async () => {
    const tr = trackingUrl?.trim();
    if (tr && !isValidHttpUrl(tr)) {
      toast.error('Link śledzenia musi być poprawnym URL (http/https).');
      return;
    }
    setSaving(true);
    try {
      await onUpdateStatus(order.id, {
        status,
        admin_note: adminNote,
        status_message: statusMessage,
        tracking_url: tr || null,
        tracking_carrier: tr ? detectTrackingCarrier(tr) : null,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const details = order.delivery_details || {};

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="bg-white border-purple-200 text-slate-900 max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-slate-900 flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-emerald-600" />
            Zamówienie #{order.id?.slice(-6).toUpperCase()}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Product info */}
          <div className="flex gap-3 p-3 bg-white rounded-lg">
            {order.product_image && (
              <img src={order.product_image} alt="" className="w-16 h-16 object-cover rounded-lg" />
            )}
            <div>
              <p className="font-semibold text-slate-900">{order.product_name}</p>
              <p className="text-sm text-slate-500">{order.product_type}</p>
              <div className="flex items-center gap-1 mt-1">
                <Coins className="w-3.5 h-3.5 text-yellow-600" />
                <span className="text-yellow-600 font-bold text-sm">
                  {(order.points_cost ?? order.points_paid ?? 0).toLocaleString()} netPunktów
                </span>
              </div>
            </div>
          </div>

          {/* Customer info */}
          <div className="p-3 bg-white rounded-lg space-y-1">
            <p className="text-xs text-slate-500 uppercase tracking-wider mb-2">Klient</p>
            <div className="flex items-center gap-2 text-sm">
              <User className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-600">{order.user_name || order.user_email || order.user_id?.slice(0, 8)}</span>
            </div>
            {order.user_email && (
              <p className="text-xs text-slate-500 ml-5">{order.user_email}</p>
            )}
          </div>

          {/* Delivery details if any */}
          {(details.full_name || details.street_address || details.address || details.phone_number || details.phone) && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
              <p className="text-xs text-slate-700 font-semibold uppercase tracking-wider mb-2">Dane dostawy</p>
              {details.full_name && (
                <div className="flex items-center gap-2 text-sm">
                  <User className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-slate-900">{details.full_name}</span>
                </div>
              )}
              {(details.street_address || details.address) && (
                <div className="flex items-start gap-2 text-sm">
                  <MapPin className="w-3.5 h-3.5 text-slate-500 mt-0.5" />
                  <span className="text-slate-900">
                    {details.street_address || details.address}
                    {(details.postal_code || details.city) && (
                      <>, {details.postal_code} {details.city}</>
                    )}
                  </span>
                </div>
              )}
              {(details.phone_number || details.phone) && (
                <div className="flex items-center gap-2 text-sm">
                  <Phone className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-slate-900">{details.phone_number || details.phone}</span>
                </div>
              )}
              {details.email && (
                <p className="text-sm text-slate-800 ml-5">{details.email}</p>
              )}
            </div>
          )}
          {order.source_url && (
            <a href={order.source_url} target="_blank" rel="noopener noreferrer" className="text-sm text-purple-700 underline">
              Link produktu (źródło)
            </a>
          )}

          {/* Notes */}
          {order.notes && (
            <div className="p-3 bg-white rounded-lg">
              <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Uwagi klienta</p>
              <p className="text-sm text-slate-600">{order.notes}</p>
            </div>
          )}

          {/* Status update */}
          <div className="space-y-2">
            <label className="text-sm text-slate-500">Zmień status</label>
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                const tpl = STATUS_MESSAGE_TEMPLATES[v];
                if (tpl && !statusMessage.trim()) setStatusMessage(tpl);
              }}
            >
              <SelectTrigger className="bg-white border-purple-200 text-slate-900">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-white border-purple-200">
                {Object.entries(STATUS_CONFIG).map(([val, cfg]) => (
                  <SelectItem key={val} value={val} className="text-slate-900 hover:bg-purple-100">{cfg.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="text-sm text-slate-500">Komunikat dla użytkownika</label>
            <Button type="button" variant="ghost" size="sm" className="text-xs" onClick={applyTemplate}>
              Wstaw szablon
            </Button>
          </div>
          <div className="space-y-2">
            <Textarea
              value={statusMessage}
              onChange={(e) => setStatusMessage(e.target.value)}
              placeholder="Np. Paczka w drodze, oczekujemy na kuriera…"
              className="bg-white border-purple-200 text-slate-900 resize-none"
              rows={2}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm text-slate-500">Link śledzenia przesyłki</label>
            <Input
              value={trackingUrl}
              onChange={(e) => setTrackingUrl(e.target.value)}
              placeholder="https://..."
              className="bg-white border-purple-200 text-slate-900"
            />
            {trackingUrl?.trim() && (
              <p className="text-xs text-slate-500">
                Przewoźnik: {trackingCarrierLabel(detectTrackingCarrier(trackingUrl))}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-sm text-slate-500">Notatka wewnętrzna (tylko admin)</label>
            <Textarea
              value={adminNote}
              onChange={e => setAdminNote(e.target.value)}
              placeholder="Np. kod u dostawcy, kontakt do kuriera…"
              className="bg-white border-purple-200 text-slate-900 resize-none"
              rows={2}
            />
          </div>

          <div className="flex gap-2 pt-2">
            <Button onClick={handleSave} disabled={saving} className="flex-1 bg-emerald-600 hover:bg-emerald-700">
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle className="w-4 h-4 mr-2" />}
              Zapisz
            </Button>
            <Button variant="outline" onClick={onClose} className="border-slate-300 text-slate-600 hover:bg-slate-200">
              Anuluj
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminOrdersManager() {
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const queryClient = useQueryClient();

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['shopOrders'],
    queryFn: () => base44.entities.ShopOrder.list('-created_date'),
    refetchInterval: 30000,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status, admin_note, status_message, tracking_url, tracking_carrier }) =>
      base44.entities.ShopOrder.update(id, {
        status,
        admin_note,
        status_message: status_message?.trim() || null,
        tracking_url: tracking_url?.trim() || null,
        tracking_carrier: tracking_carrier || null,
        updated_date: new Date().toISOString(),
        ...(status === 'completed' || status === 'cancelled' ? { completed_date: new Date().toISOString() } : {}),
      }),
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['shopOrders'] });
      toast.success('Zamówienie zaktualizowane!');
      if (data?.user_id) {
        const label = SHOP_ORDER_STATUSES[data.status]?.label || data.status;
        const parts = [`Zamówienie „${data.product_name}” — ${label}.`];
        if (data.status_message) parts.push(data.status_message);
        await sendNotification({
          userId: data.user_id,
          userEmail: data.user_email,
          type: 'order_update',
          title: 'Aktualizacja zamówienia',
          message: parts.join(' '),
          referenceId: data.id,
          referenceType: 'shop_order',
          link: '/Profile#shop-orders',
          sendEmail: true,
          shopOrderEmail: {
            productName: data.product_name,
            status: data.status,
            statusMessage: data.status_message,
            trackingUrl: data.tracking_url,
            trackingCarrier: data.tracking_carrier,
            orderId: data.id,
          },
        });
      }
    },
  });

  const filtered = orders.filter(o => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        o.product_name?.toLowerCase().includes(q) ||
        o.user_email?.toLowerCase().includes(q) ||
        o.user_name?.toLowerCase().includes(q) ||
        o.id?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const counts = orders.reduce((acc, o) => {
    acc[o.status] = (acc[o.status] || 0) + 1;
    return acc;
  }, {});

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {Object.entries(STATUS_CONFIG).map(([key, cfg]) => {
          const Icon = cfg.icon;
          return (
            <button
              key={key}
              onClick={() => setStatusFilter(statusFilter === key ? 'all' : key)}
              className={`p-3 rounded-lg border text-left transition-all ${
                statusFilter === key ? cfg.color + ' border-current' : 'bg-white border-purple-200 text-slate-500 hover:border-purple-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className="w-4 h-4" />
                <span className="text-2xl font-bold">{counts[key] || 0}</span>
              </div>
              <p className="text-xs mt-1">{cfg.label}</p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Szukaj po produkcie, emailu, ID..."
            className="pl-9 bg-white border-purple-200 text-slate-900 placeholder:text-slate-500"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="border-purple-200 shrink-0"
          onClick={() => {
            const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
            const header = ['id', 'product_name', 'user_email', 'status', 'points', 'tracking_url', 'created_date'];
            const lines = [header.join(',')];
            for (const o of orders) {
              lines.push([
                o.id,
                o.product_name,
                o.user_email,
                o.status,
                o.points_cost ?? o.points_paid,
                o.tracking_url,
                o.created_date,
              ].map(esc).join(','));
            }
            const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `shop-orders-${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(a.href);
          }}
        >
          Eksport CSV
        </Button>
      </div>

      {/* Orders list */}
      {filtered.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <ShoppingBag className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Brak zamówień</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(order => (
            <div
              key={order.id}
              className="flex items-center justify-between p-4 bg-white rounded-lg border border-purple-200 hover:border-purple-300 transition-colors cursor-pointer"
              onClick={() => setSelectedOrder(order)}
            >
              <div className="flex items-center gap-3 min-w-0">
                {order.product_image ? (
                  <img src={order.product_image} alt="" className="w-10 h-10 object-cover rounded-lg flex-shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-emerald-100 flex items-center justify-center flex-shrink-0">
                    <Package className="w-5 h-5 text-emerald-600" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 text-sm truncate">{order.product_name}</p>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                    <span>{order.user_email || order.user_name || order.user_id?.slice(0, 8)}</span>
                    <span>•</span>
                    <span>{new Date(order.created_date).toLocaleDateString('pl-PL')}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0 ml-3">
                <div className="text-right hidden sm:block">
                  <div className="flex items-center gap-1 text-sm">
                    <Coins className="w-3.5 h-3.5 text-yellow-600" />
                    <span className="text-yellow-600 font-bold">{(order.points_cost || 0).toLocaleString()}</span>
                  </div>
                </div>
                <StatusBadge status={order.status} />
                <Eye className="w-4 h-4 text-slate-500" />
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedOrder && (
        <OrderDetailDialog
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onUpdateStatus={(id, payload) => updateMutation.mutateAsync({ id, ...payload })}
        />
      )}
    </div>
  );
}
