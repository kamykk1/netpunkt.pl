import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Plus, Pencil, Trash2, Loader2, ShoppingBag, Crown, Zap, Gift,
  Tag, Star, X, Save, Image, Package, ToggleLeft, ToggleRight
} from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  importShopProductFromPortal,
  isMarketplaceProductType,
  MARKETPLACE_PORTAL_LABELS,
  parseGalleryImages,
  parseGalleryImageMeta,
  productTypeToPortal,
  syncShopProductMediaAdmin,
} from '@/lib/marketplaceShop';
import AdminShopAnalytics from '@/components/admin/AdminShopAnalytics.jsx';
import AdminShopPriceHistoryCard, { AdminShopPriceHistoryFeed } from '@/components/admin/AdminShopPriceHistory.jsx';
import { AdminSwitch } from '@/components/admin/AdminToggle';
import { upsertSiteSetting } from '@/lib/siteSettingsSave';

const PRODUCT_TYPES = [
  { value: 'vip',           label: 'VIP',           icon: Crown,      color: 'text-yellow-600' },
  { value: 'boost',         label: 'Boost',         icon: Zap,        color: 'text-purple-600' },
  { value: 'voucher',       label: 'Voucher',       icon: Gift,       color: 'text-emerald-600' },
  { value: 'physical',      label: 'Fizyczny',      icon: ShoppingBag, color: 'text-blue-600' },
  { value: 'aliexpress',    label: 'AliExpress',    icon: Tag,        color: 'text-orange-600' },
  { value: 'temu',          label: 'Temu',          icon: Tag,        color: 'text-red-600' },
  { value: 'allegro',       label: 'Allegro',       icon: Tag,        color: 'text-orange-500' },
  { value: 'custom',        label: 'Indywidualny',  icon: Package,    color: 'text-slate-600' },
  { value: 'avatar',        label: 'Awatar',        icon: Star,       color: 'text-pink-600' },
  { value: 'chat_emoji',    label: 'Emotki czatu',  icon: Star,       color: 'text-violet-400' },
  { value: 'profile_frame', label: 'Ramka profilu', icon: Crown,      color: 'text-cyan-600' },
];

const TYPE_COLOR = {
  vip: 'bg-yellow-100 text-yellow-600 border-yellow-500/30',
  boost: 'bg-purple-100 text-purple-600 border-purple-200',
  voucher: 'bg-emerald-100 text-emerald-600 border-emerald-500/30',
  physical: 'bg-blue-100 text-blue-600 border-blue-500/30',
  aliexpress: 'bg-orange-100 text-orange-600 border-orange-500/30',
  temu: 'bg-red-100 text-red-700 border-red-500/30',
  allegro: 'bg-orange-50 text-orange-700 border-orange-400/30',
  custom: 'bg-slate-100 text-slate-700 border-slate-400/30',
  avatar: 'bg-pink-100 text-pink-600 border-pink-500/30',
  chat_emoji: 'bg-violet-500/20 text-violet-400 border-violet-500/30',
  profile_frame: 'bg-cyan-100 text-cyan-600 border-cyan-200',
};

const EMPTY_FORM = {
  name: '',
  description: '',
  product_type: 'voucher',
  points_price: 100,
  cash_price: 0,
  stock: null,
  image_url: '',
  aliexpress_url: '',
  source_url: '',
  source_portal: '',
  external_item_id: '',
  gallery_images: '[]',
  source_price_text: '',
  vip_days: '',
  boost_multiplier: '',
  boost_hours: '',
  item_key: '',
  item_value: '',
  status: 'active',
  category: '',
  shop_promoted: false,
  shop_promoted_sort: '',
  allow_points_payment: true,
  auto_points_price: true,
  estimated_delivery_days: '',
  delivery_estimate_text: '',
};

function ProductForm({ initial, onSave, onCancel, isPending, promotedSlotsUsed }) {
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    ...(initial || {}),
    estimated_delivery_days: initial?.estimated_delivery_days != null
      ? String(initial.estimated_delivery_days)
      : '',
    gallery_images: initial?.gallery_images != null
      ? JSON.stringify(parseGalleryImages(initial.gallery_images), null, 2)
      : '[]',
  }));
  const [importInput, setImportInput] = useState('');
  const [importing, setImporting] = useState(false);
  const [mediaSyncing, setMediaSyncing] = useState(false);
  const [galleryImageMeta, setGalleryImageMeta] = useState(() =>
    parseGalleryImageMeta(initial?.gallery_image_meta),
  );
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const selectedType = PRODUCT_TYPES.find(t => t.value === form.product_type);
  const isMarketplace = isMarketplaceProductType(form.product_type);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Podaj nazwę produktu'); return; }
    if (!form.points_price || form.points_price <= 0) { toast.error('Cena w punktach musi być większa od 0'); return; }
    let galleryParsed = [];
    if (isMarketplace) {
      try {
        galleryParsed = JSON.parse(form.gallery_images || '[]');
        if (!Array.isArray(galleryParsed)) throw new Error('not array');
      } catch {
        toast.error('Galeria musi być poprawnym JSON (tablica URL)');
        return;
      }
    }
    const sourceUrl = (form.source_url || form.aliexpress_url || '').trim();
    const portal = productTypeToPortal(form.product_type);
    onSave({
      ...form,
      points_price: Number(form.points_price),
      cash_price: Number(form.cash_price) || 0,
      stock: form.stock !== '' && form.stock !== null ? Number(form.stock) : null,
      vip_days: form.vip_days ? Number(form.vip_days) : null,
      boost_multiplier: form.boost_multiplier ? Number(form.boost_multiplier) : null,
      boost_hours: form.boost_hours ? Number(form.boost_hours) : null,
      source_portal: isMarketplace ? portal : null,
      source_url: isMarketplace ? sourceUrl : form.source_url,
      aliexpress_url: form.product_type === 'aliexpress' ? sourceUrl : form.aliexpress_url,
      gallery_images: isMarketplace ? galleryParsed : [],
      gallery_image_meta: isMarketplace ? galleryImageMeta : [],
      external_item_id: form.external_item_id?.trim() || null,
      source_price_text: form.source_price_text?.trim() || null,
      shop_promoted: !!form.shop_promoted,
      shop_promoted_sort: form.shop_promoted
        ? Number(form.shop_promoted_sort) || 1
        : null,
      allow_points_payment: isMarketplace ? form.allow_points_payment !== false : true,
      auto_points_price: isMarketplace ? form.auto_points_price !== false : true,
      estimated_delivery_days: isMarketplace && form.estimated_delivery_days !== ''
        ? Number(form.estimated_delivery_days)
        : null,
      delivery_estimate_text: isMarketplace ? (form.delivery_estimate_text?.trim() || null) : null,
    });
  };

  const runImport = async () => {
    if (!importInput.trim()) {
      toast.error('Wpisz numer przedmiotu lub link');
      return;
    }
    setImporting(true);
    try {
      const portal = productTypeToPortal(form.product_type);
      const data = await importShopProductFromPortal({
        portal,
        itemIdOrUrl: importInput.trim(),
        mirrorImages: true,
      });
      set('name', data.name || form.name);
      set('description', data.description || form.description);
      set('image_url', data.image_url || form.image_url);
      set('source_url', data.source_url || '');
      set('aliexpress_url', data.aliexpress_url || (portal === 'aliexpress' ? data.source_url : ''));
      set('external_item_id', data.external_item_id || '');
      set('source_price_text', data.source_price_text || '');
      if (data.suggested_points_price) {
        set('points_price', data.suggested_points_price);
        set('auto_points_price', true);
      }
      set('source_portal', data.source_portal || portal);
      set('gallery_images', JSON.stringify(data.gallery_images || [], null, 2));
      setGalleryImageMeta(parseGalleryImageMeta(data.gallery_image_meta));
      if (data.warnings?.length) {
        toast.message(data.warnings.join(' '));
      }
      toast.success('Zaimportowano dane ze strony — sprawdź i zapisz produkt.');
    } catch (e) {
      toast.error(e?.message || 'Import nie powiódł się');
    } finally {
      setImporting(false);
    }
  };

  const runMediaSync = async () => {
    if (!initial?.id) {
      toast.error('Najpierw zapisz produkt, potem użyj synchronizacji zdjęć.');
      return;
    }
    setMediaSyncing(true);
    try {
      const result = await syncShopProductMediaAdmin(initial.id);
      const p = result.product;
      if (p) {
        set('name', p.name || form.name);
        set('description', p.description || form.description);
        set('image_url', p.image_url || form.image_url);
        set('gallery_images', JSON.stringify(parseGalleryImages(p.gallery_images), null, 2));
        setGalleryImageMeta(parseGalleryImageMeta(p.gallery_image_meta));
        set('source_price_text', p.source_price_text || form.source_price_text);
      }
      if (result.warnings?.length) toast.message(result.warnings.join(' '));
      toast.success('Zsynchronizowano zdjęcia i tłumaczenia ze strony źródłowej.');
    } catch (e) {
      toast.error(e?.message || 'Synchronizacja nie powiodła się');
    } finally {
      setMediaSyncing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Basic info */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5 sm:col-span-2">
          <Label className="text-slate-600">Nazwa produktu *</Label>
          <Input value={form.name} onChange={e => set('name', e.target.value)}
            placeholder="np. VIP 30 dni" className="bg-slate-100 border-purple-200 text-slate-900" />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label className="text-slate-600">Opis</Label>
          <Textarea value={form.description} onChange={e => set('description', e.target.value)}
            placeholder="Opis nagrody..." rows={2}
            className="bg-slate-100 border-purple-200 text-slate-900 resize-none" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-slate-600">Typ produktu *</Label>
          <Select value={form.product_type} onValueChange={v => set('product_type', v)}>
            <SelectTrigger className="bg-slate-100 border-purple-200 text-slate-900">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-white border-purple-200 text-slate-900">
              {PRODUCT_TYPES.map(t => (
                <SelectItem key={t.value} value={t.value} className="text-slate-900">
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-slate-600">Status</Label>
          <Select value={form.status} onValueChange={v => set('status', v)}>
            <SelectTrigger className="bg-slate-100 border-purple-200 text-slate-900">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-white border-purple-200 text-slate-900">
              <SelectItem value="active" className="text-slate-900">Aktywny</SelectItem>
              <SelectItem value="inactive" className="text-slate-900">Nieaktywny</SelectItem>
              <SelectItem value="out_of_stock" className="text-slate-900">Brak w magazynie</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Pricing */}
      <div className="p-3 rounded-xl bg-yellow-500/5 border border-yellow-500/20 space-y-3">
        <p className="text-yellow-300 text-xs font-semibold uppercase tracking-wide">Ceny</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label className="text-slate-500 text-xs">Cena (punkty) *</Label>
            <Input type="number" min="1" value={form.points_price} onChange={e => set('points_price', e.target.value)}
              className="bg-slate-100 border-yellow-500/30 text-slate-900" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-slate-500 text-xs">Cena gotówkowa (gr)</Label>
            <Input type="number" min="0" value={form.cash_price} onChange={e => set('cash_price', e.target.value)}
              className="bg-slate-100 border-yellow-500/30 text-slate-900" placeholder="0 = brak" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-slate-500 text-xs">Stan magazynowy</Label>
            <Input type="number" min="0" value={form.stock ?? ''} onChange={e => set('stock', e.target.value)}
              className="bg-slate-100 border-yellow-500/30 text-slate-900" placeholder="puste = nieograniczone" />
          </div>
        </div>
      </div>

      {/* Type-specific fields */}
      {form.product_type === 'vip' && (
        <div className="p-3 rounded-xl bg-yellow-500/5 border border-yellow-500/20">
          <Label className="text-yellow-300 text-xs font-semibold uppercase tracking-wide block mb-2">Opcje VIP</Label>
          <div className="space-y-1.5">
            <Label className="text-slate-500 text-xs">Liczba dni VIP</Label>
            <Input type="number" min="1" value={form.vip_days} onChange={e => set('vip_days', e.target.value)}
              className="bg-slate-100 border-yellow-500/30 text-slate-900 w-32" placeholder="np. 30" />
          </div>
        </div>
      )}

      {form.product_type === 'boost' && (
        <div className="p-3 rounded-xl bg-purple-500/5 border border-purple-200">
          <Label className="text-purple-600 text-xs font-semibold uppercase tracking-wide block mb-2">Opcje Boost</Label>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-slate-500 text-xs">Mnożnik (x)</Label>
              <Input type="number" min="1" step="0.1" value={form.boost_multiplier} onChange={e => set('boost_multiplier', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900" placeholder="np. 2" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-500 text-xs">Czas (godziny)</Label>
              <Input type="number" min="1" value={form.boost_hours} onChange={e => set('boost_hours', e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900" placeholder="np. 24" />
            </div>
          </div>
        </div>
      )}

      {isMarketplace && (
        <div className="p-4 rounded-xl bg-orange-500/5 border border-orange-500/20 space-y-3">
          <p className="text-sm font-medium text-orange-900">
            Portal: {MARKETPLACE_PORTAL_LABELS[form.product_type] || form.product_type}
          </p>
          <p className="text-xs text-slate-500">
            Wpisz numer aukcji / ID przedmiotu lub pełny link — system pobierze tytuł, opis i zdjęcia (możesz edytować przed zapisem).
          </p>
          <div className="flex flex-wrap gap-2">
            <Input
              value={importInput}
              onChange={(e) => setImportInput(e.target.value)}
              placeholder="np. 1005001234567890 lub https://…"
              className="flex-1 min-w-[200px] bg-slate-100 border-orange-500/30 text-slate-900"
            />
            <Button type="button" variant="secondary" disabled={importing} onClick={runImport}>
              {importing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Pobierz ze strony
            </Button>
            <Button type="button" variant="outline" disabled={mediaSyncing || !initial?.id} onClick={runMediaSync}>
              {mediaSyncing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Image className="w-4 h-4 mr-2" />}
              Odśwież zdjęcia (PL)
            </Button>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-slate-600 text-xs">Link docelowy (po imporcie)</Label>
              <Input
                value={form.source_url || form.aliexpress_url || ''}
                onChange={(e) => {
                  set('source_url', e.target.value);
                  if (form.product_type === 'aliexpress') set('aliexpress_url', e.target.value);
                }}
                placeholder="https://…"
                className="bg-slate-100 border-orange-500/30 text-slate-900"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-600 text-xs">ID zewnętrzne</Label>
              <Input
                value={form.external_item_id || ''}
                onChange={(e) => set('external_item_id', e.target.value)}
                className="bg-slate-100 border-orange-500/30 text-slate-900"
              />
            </div>
          </div>
          {form.source_price_text && (
            <p className="text-xs text-slate-600">
              Cena ze strony (informacyjnie): <strong>{form.source_price_text}</strong> — ustaw własną cenę w netPunktach poniżej.
            </p>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-slate-600 text-xs">Szac. dni dostawy</Label>
              <Input
                type="number"
                min="1"
                value={form.estimated_delivery_days}
                onChange={(e) => set('estimated_delivery_days', e.target.value)}
                className="bg-slate-100 border-orange-500/30"
                placeholder="np. 14"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-slate-600 text-xs">Tekst dostawy (opcjonalnie)</Label>
              <Input
                value={form.delivery_estimate_text || ''}
                onChange={(e) => set('delivery_estimate_text', e.target.value)}
                className="bg-slate-100 border-orange-500/30"
                placeholder="np. 10–21 dni z Chin"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-slate-600 text-xs">Galeria zdjęć (JSON tablica URL)</Label>
            <Textarea
              value={form.gallery_images}
              onChange={(e) => set('gallery_images', e.target.value)}
              rows={3}
              className="font-mono text-xs bg-slate-100 border-orange-500/30"
            />
          </div>
        </div>
      )}

      {['avatar', 'chat_emoji', 'profile_frame'].includes(form.product_type) && (
        <div className="p-3 rounded-xl bg-pink-500/5 border border-pink-500/20">
          <Label className="text-pink-300 text-xs font-semibold uppercase tracking-wide block mb-2">Klucz / wartość przedmiotu</Label>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-slate-500 text-xs">Klucz (item_key)</Label>
              <Input value={form.item_key} onChange={e => set('item_key', e.target.value)}
                placeholder="np. avatar_dragon" className="bg-slate-100 border-pink-500/30 text-slate-900" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-500 text-xs">Wartość (emoji/URL)</Label>
              <Input value={form.item_value} onChange={e => set('item_value', e.target.value)}
                placeholder="np. 🐉" className="bg-slate-100 border-pink-500/30 text-slate-900" />
            </div>
          </div>
        </div>
      )}

      {isMarketplace && (
        <div className="p-3 rounded-xl border border-emerald-300 bg-emerald-50/60 space-y-3">
          <AdminSwitch
            label="Automatyczna cena netPunktów (+ opłata serwisowa)"
            description="Przelicz z ceny źródłowej przy imporcie/synchronizacji; wyłącz, by ustawić stałą cenę ręcznie"
            checked={form.auto_points_price !== false}
            onCheckedChange={(v) => set('auto_points_price', v)}
          />
          <AdminSwitch
            label="Zapłata netPunktami za ten produkt"
            description="Wyłącz, jeśli produkt ma być tylko informacyjny lub obsługiwany ręcznie"
            checked={form.allow_points_payment !== false}
            onCheckedChange={(v) => set('allow_points_payment', v)}
          />
        </div>
      )}

      <div className="p-3 rounded-xl border border-purple-200 bg-purple-50/40 space-y-3">
        <label className="flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            className="mt-1"
            checked={!!form.shop_promoted}
            onChange={(e) => set('shop_promoted', e.target.checked)}
            disabled={!form.shop_promoted && promotedSlotsUsed >= 3}
          />
          <span>
            <span className="text-sm font-medium text-slate-800 block">Promowany kafelek na /Shop</span>
            <span className="text-xs text-slate-500">
              Do 3 produktów ze zdjęciem i przyciskiem „Zobacz więcej” ({promotedSlotsUsed}/3 zajęte).
            </span>
          </span>
        </label>
        {form.shop_promoted && (
          <div className="space-y-1.5 max-w-[120px]">
            <Label className="text-slate-600 text-xs">Kolejność (1–3)</Label>
            <Input
              type="number"
              min={1}
              max={3}
              value={form.shop_promoted_sort || 1}
              onChange={(e) => set('shop_promoted_sort', e.target.value)}
              className="bg-white border-purple-200"
            />
          </div>
        )}
      </div>

      {/* Image + Category */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label className="text-slate-600 text-sm flex items-center gap-1"><Image className="w-3.5 h-3.5" /> URL obrazka</Label>
          <Input value={form.image_url} onChange={e => set('image_url', e.target.value)}
            placeholder="https://..." className="bg-slate-100 border-purple-200 text-slate-900" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-slate-600 text-sm flex items-center gap-1"><Package className="w-3.5 h-3.5" /> Kategoria</Label>
          <Input value={form.category} onChange={e => set('category', e.target.value)}
            placeholder="np. nagrody, premium" className="bg-slate-100 border-purple-200 text-slate-900" />
        </div>
      </div>

      {initial?.id && isMarketplace && (
        <div className="space-y-2 pt-2">
          <Label className="text-slate-600 text-sm">Historia synchronizacji cen</Label>
          <AdminShopPriceHistoryFeed productId={initial.id} limit={15} />
        </div>
      )}

      <div className="flex gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} className="flex-1 border-slate-300 text-slate-600 bg-transparent">
          <X className="w-4 h-4 mr-2" /> Anuluj
        </Button>
        <Button type="submit" disabled={isPending} className="flex-1 bg-gradient-to-r from-purple-600 to-cyan-600">
          {isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
          {initial?.id ? 'Zapisz zmiany' : 'Dodaj produkt'}
        </Button>
      </div>
    </form>
  );
}

export default function AdminShopManager() {
  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [deleteProduct, setDeleteProduct] = useState(null);
  const [filterType, setFilterType] = useState('all');
  const queryClient = useQueryClient();

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['allShopProducts'],
    queryFn: () => base44.entities.ShopProduct.list('-created_date'),
  });

  const { data: settings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list(),
  });
  const marketplacePointsGlobal = settings.find((s) => s.setting_key === 'shop_marketplace_points_enabled')?.setting_value !== 'false';
  const digestEmailEnabled = settings.find((s) => s.setting_key === 'shop_weekly_digest_send_email')?.setting_value !== 'false';

  const marketplaceSettingMutation = useMutation({
    mutationFn: (enabled) => upsertSiteSetting('shop_marketplace_points_enabled', String(enabled), 'shop'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['siteSettings'] });
      toast.success('Zapisano ustawienie płatności punktami (portale).');
    },
    onError: (e) => toast.error(e.message),
  });

  const digestEmailMutation = useMutation({
    mutationFn: (enabled) => upsertSiteSetting('shop_weekly_digest_send_email', String(enabled), 'shop'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['siteSettings'] });
      toast.success('Zapisano ustawienie e-maili digestu sklepu.');
    },
    onError: (e) => toast.error(e.message),
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.ShopProduct.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allShopProducts'] });
      queryClient.invalidateQueries({ queryKey: ['shopProducts'] });
      setShowForm(false);
      toast.success('Produkt dodany!');
    },
    onError: (e) => toast.error(e.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.ShopProduct.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allShopProducts'] });
      queryClient.invalidateQueries({ queryKey: ['shopProducts'] });
      setShowForm(false);
      setEditingProduct(null);
      toast.success('Produkt zaktualizowany!');
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.ShopProduct.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allShopProducts'] });
      queryClient.invalidateQueries({ queryKey: ['shopProducts'] });
      setDeleteProduct(null);
      toast.success('Produkt usunięty!');
    },
    onError: (e) => toast.error(e.message),
  });

  const toggleStatus = (product) => {
    const next = product.status === 'active' ? 'inactive' : 'active';
    updateMutation.mutate({ id: product.id, data: { status: next } });
  };

  const handleSave = (data) => {
    if (data.shop_promoted) {
      const otherPromoted = products.filter(
        (p) => p.shop_promoted && p.id !== editingProduct?.id,
      );
      if (otherPromoted.length >= 3) {
        toast.error('Już są 3 promowane produkty — odznacz jeden z nich.');
        return;
      }
    }
    if (editingProduct) {
      updateMutation.mutate({ id: editingProduct.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const openEdit = (product) => {
    setEditingProduct(product);
    setShowForm(true);
  };

  const openNew = () => {
    setEditingProduct(null);
    setShowForm(true);
  };

  const filtered = filterType === 'all'
    ? products
    : filterType === 'marketplace'
      ? products.filter((p) => isMarketplaceProductType(p.product_type))
      : products.filter((p) => p.product_type === filterType);

  const stats = {
    total: products.length,
    active: products.filter(p => p.status === 'active').length,
    types: [...new Set(products.map(p => p.product_type))].length,
  };

  if (showForm) {
    return (
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-purple-600" />
            {editingProduct ? `Edytuj: ${editingProduct.name}` : 'Nowy produkt'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ProductForm
            key={editingProduct?.id ?? 'new'}
            initial={editingProduct}
            onSave={handleSave}
            onCancel={() => { setShowForm(false); setEditingProduct(null); }}
            isPending={createMutation.isPending || updateMutation.isPending}
            promotedSlotsUsed={products.filter(
              (p) => p.shop_promoted && p.id !== editingProduct?.id,
            ).length}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="border-emerald-200 bg-emerald-50/40">
        <CardContent className="p-4">
          <AdminSwitch
            label="Sklep zewnętrzny: płatność netPunktami"
            description="Gdy wyłączone, użytkownicy nie mogą opłacić produktów z portali całą kwotą punktów (globalnie)."
            checked={marketplacePointsGlobal}
            onCheckedChange={(v) => marketplaceSettingMutation.mutate(v)}
            disabled={marketplaceSettingMutation.isPending}
          />
          <AdminSwitch
            className="mt-4"
            label="Digest tygodniowy: wysyłaj e-mail"
            description="Cron poniedziałek 08:00 — oprócz powiadomienia in-app; szablon shop_weekly_digest w Szablony e-mail. Szanuje email_notifications użytkownika."
            checked={digestEmailEnabled}
            onCheckedChange={(v) => digestEmailMutation.mutate(v)}
            disabled={digestEmailMutation.isPending}
          />
        </CardContent>
      </Card>

      <AdminShopAnalytics variant="marketplace" />

      <AdminShopPriceHistoryCard />

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Wszystkie produkty', value: stats.total, color: 'text-slate-900' },
          { label: 'Aktywne', value: stats.active, color: 'text-emerald-600' },
          { label: 'Typy', value: stats.types, color: 'text-purple-600' },
        ].map((s, i) => (
          <Card key={i} className="bg-slate-100/60 border-purple-200">
            <CardContent className="p-3 text-center">
              <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
              <p className="text-slate-500 text-xs">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[{ value: 'all', label: 'Wszystkie' }, { value: 'marketplace', label: 'Portale' }, ...PRODUCT_TYPES.map(t => ({ value: t.value, label: t.label }))].map(f => (
            <button
              key={f.value}
              onClick={() => setFilterType(f.value)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                filterType === f.value
                  ? 'bg-purple-600 text-slate-900'
                  : 'bg-slate-100 text-slate-500 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <Button onClick={openNew} className="bg-gradient-to-r from-purple-600 to-cyan-600">
          <Plus className="w-4 h-4 mr-2" /> Dodaj produkt
        </Button>
      </div>

      {/* Products list */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <ShoppingBag className="w-12 h-12 mx-auto mb-3 opacity-40" />
          <p>Brak produktów{filterType !== 'all' ? ` w kategorii "${filterType}"` : ''}</p>
          <Button onClick={openNew} className="mt-4 bg-gradient-to-r from-purple-600 to-cyan-600">
            <Plus className="w-4 h-4 mr-2" /> Dodaj pierwszy produkt
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filtered.map(product => {
            const typeInfo = PRODUCT_TYPES.find(t => t.value === product.product_type);
            const TypeIcon = typeInfo?.icon || ShoppingBag;
            return (
              <div key={product.id}
                className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-4 rounded-xl bg-slate-100/60 border border-purple-500/10 hover:border-purple-500/25 transition-colors">
                {/* Image / icon */}
                <div className="w-14 h-14 rounded-xl overflow-hidden flex-shrink-0 bg-slate-200 flex items-center justify-center">
                  {product.image_url ? (
                    <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                  ) : (
                    <TypeIcon className={`w-6 h-6 ${typeInfo?.color || 'text-slate-500'}`} />
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <p className="text-slate-900 font-semibold truncate">{product.name}</p>
                    <Badge className={`text-[10px] ${TYPE_COLOR[product.product_type] || 'bg-slate-200 text-slate-500'}`}>
                      {typeInfo?.label || product.product_type}
                    </Badge>
                    <Badge className={product.status === 'active'
                      ? 'bg-emerald-100 text-emerald-600 text-[10px]'
                      : 'bg-slate-600/30 text-slate-500 text-[10px]'}>
                      {product.status === 'active' ? 'Aktywny' : product.status === 'out_of_stock' ? 'Brak' : 'Nieaktywny'}
                    </Badge>
                  </div>
                  <p className="text-slate-500 text-xs truncate">{product.description || '—'}</p>
                  <div className="flex flex-wrap gap-3 mt-1.5 text-xs">
                    <span className="text-yellow-600 font-semibold">{Number(product.points_price).toLocaleString()} netPunktów</span>
                    {product.cash_price > 0 && <span className="text-slate-500">{(product.cash_price / 100).toFixed(2)} zł</span>}
                    {product.stock !== null && <span className="text-slate-500">Magazyn: {product.stock}</span>}
                    {product.vip_days && <span className="text-yellow-300">{product.vip_days} dni VIP</span>}
                    {product.boost_multiplier && <span className="text-purple-600">x{product.boost_multiplier} / {product.boost_hours}h</span>}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => toggleStatus(product)}
                    className={`p-1.5 rounded-lg transition-colors ${
                      product.status === 'active'
                        ? 'text-emerald-600 hover:bg-emerald-100'
                        : 'text-slate-500 hover:bg-slate-200'
                    }`}
                    title={product.status === 'active' ? 'Dezaktywuj' : 'Aktywuj'}
                  >
                    {product.status === 'active'
                      ? <ToggleRight className="w-5 h-5" />
                      : <ToggleLeft className="w-5 h-5" />}
                  </button>
                  <Button size="sm" variant="outline"
                    className="border-purple-200 text-slate-900 hover:bg-purple-100 bg-transparent"
                    onClick={() => openEdit(product)}>
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="outline"
                    className="border-red-500/30 text-red-500 hover:bg-red-100 bg-transparent"
                    onClick={() => setDeleteProduct(product)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteProduct} onOpenChange={() => setDeleteProduct(null)}>
        <AlertDialogContent className="bg-white border-purple-200">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-900">Usuń produkt</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-500">
              Czy na pewno chcesz usunąć <span className="text-slate-900 font-semibold">"{deleteProduct?.name}"</span>? Tej operacji nie można cofnąć.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-slate-300 text-slate-900 bg-transparent">Anuluj</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteMutation.mutate(deleteProduct?.id)}
              className="bg-red-600 hover:bg-red-700">
              {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Trash2 className="w-4 h-4 mr-1" />}
              Usuń
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
