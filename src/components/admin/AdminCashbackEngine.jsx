import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  loadAdminSiteSettings,
  shouldSkipEmptySecretSave,
  categoryForAffiliateHubSetting,
  patchSiteSettingsQueryRow,
} from '@/lib/siteSettingsSave';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Plus, Pencil, Trash2, Check, X, Eye, EyeOff, ShieldCheck, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AdminSwitch } from '@/components/admin/AdminToggle';
import AdminCashbackPageEditor from '@/components/admin/AdminCashbackPageEditor.jsx';
import AdminCashbackCategories from '@/components/admin/AdminCashbackCategories.jsx';
import { FALLBACK_CASHBACK_CATEGORIES } from '@/lib/cashbackCategories';
import { navigateAdminTab } from '@/lib/adminPanelNav';
import { runCashbackNetworkSync } from '@/lib/affiliateSyncClient';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';

const emptyStore = {
  name: '', slug: '', logo_url: '', description: '', category: 'inne', category_locked: false,
  network: 'direct', rate_type: 'percent', rate_value: '1', max_rate: '',
  affiliate_url: '', subid_param: 'subid', subid_position: 'query',
  subid_template: '{CLICK_ID}', is_active: true, sort_order: '0',
};

function StoreForm({ open, onClose, editing }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(editing ?? emptyStore);

  const { data: categoryOptions = FALLBACK_CASHBACK_CATEGORIES } = useQuery({
    queryKey: ['adminCashbackCategories'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_categories')
        .select('slug, name, sort_order')
        .order('sort_order');
      if (error) throw error;
      return data?.length ? data : FALLBACK_CASHBACK_CATEGORIES;
    },
    enabled: open,
  });

  React.useEffect(() => {
    setForm(editing ?? emptyStore);
  }, [editing, open]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name,
        slug: form.slug,
        logo_url: form.logo_url || null,
        description: form.description || null,
        category: form.category || 'inne',
        category_locked: !!form.category_locked,
        network: form.network,
        rate_type: form.rate_type,
        rate_value: Number(form.rate_value) || 0,
        max_rate: form.max_rate ? Number(form.max_rate) : null,
        affiliate_url: form.affiliate_url,
        subid_param: form.subid_param || 'subid',
        subid_position: form.subid_position,
        subid_template: form.subid_template || '{CLICK_ID}',
        is_active: !!form.is_active,
        is_approved: true,
        sort_order: Number(form.sort_order) || 0,
      };
      if (editing) {
        const { error } = await supabase.from('cashback_stores').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('cashback_stores').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminCashbackStores'] });
      toast.success(editing ? 'Sklep zaktualizowany.' : 'Sklep dodany.');
      onClose();
    },
    onError: (err) => toast.error(err?.message || 'Błąd zapisu.'),
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-white border-slate-200 sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="text-slate-900">{editing ? 'Edytuj sklep' : 'Nowy sklep'}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Label className="text-slate-700">Nazwa *</Label><Input value={form.name} onChange={set('name')} className="mt-1 border-slate-300" /></div>
          <div><Label className="text-slate-700">Slug (URL) *</Label><Input value={form.slug} onChange={set('slug')} placeholder="np. allegro" className="mt-1 border-slate-300" /></div>
          <div>
            <Label className="text-slate-700">Kategoria</Label>
            <select
              value={form.category || 'inne'}
              onChange={(e) => setForm((f) => ({
                ...f,
                category: e.target.value,
                category_locked: true,
              }))}
              className="mt-1 w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              {categoryOptions.map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-slate-600 mt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!!form.category_locked}
                onChange={(e) => setForm((f) => ({ ...f, category_locked: e.target.checked }))}
                className="w-3.5 h-3.5"
              />
              Zablokuj kategorię (sync nie nadpisze)
            </label>
          </div>
          <div className="col-span-2"><Label className="text-slate-700">Logo (URL)</Label><Input value={form.logo_url || ''} onChange={set('logo_url')} className="mt-1 border-slate-300" /></div>
          <div className="col-span-2"><Label className="text-slate-700">Opis</Label><Textarea value={form.description || ''} onChange={set('description')} rows={2} className="mt-1 border-slate-300" /></div>
          <div>
            <Label className="text-slate-700">Sieć afiliacyjna</Label>
            <select value={form.network} onChange={set('network')} className="mt-1 w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900">
              <option value="direct">Bezpośrednio</option>
              <option value="awin">Awin</option>
              <option value="admitad">Admitad</option>
              <option value="tradedoubler">TradeDoubler</option>
            </select>
          </div>
          <div>
            <Label className="text-slate-700">Typ stawki</Label>
            <select value={form.rate_type} onChange={set('rate_type')} className="mt-1 w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900">
              <option value="percent">Procentowa (%)</option>
              <option value="fixed">Kwotowa (zł)</option>
            </select>
          </div>
          <div><Label className="text-slate-700">Stawka *</Label><Input type="number" step="0.01" value={form.rate_value} onChange={set('rate_value')} className="mt-1 border-slate-300" /></div>
          <div><Label className="text-slate-700">Maks. stawka (opcj.)</Label><Input type="number" step="0.01" value={form.max_rate || ''} onChange={set('max_rate')} className="mt-1 border-slate-300" /></div>
          <div className="col-span-2"><Label className="text-slate-700">Bazowy link afiliacyjny *</Label><Input value={form.affiliate_url} onChange={set('affiliate_url')} placeholder="https://..." className="mt-1 border-slate-300" /></div>
          <div><Label className="text-slate-700">Parametr SubID</Label><Input value={form.subid_param} onChange={set('subid_param')} placeholder="subid / clickref / eprt" className="mt-1 border-slate-300" /></div>
          <div>
            <Label className="text-slate-700">Pozycja SubID</Label>
            <select value={form.subid_position} onChange={set('subid_position')} className="mt-1 w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900">
              <option value="query">W parametrze (query)</option>
              <option value="path">W ścieżce (path)</option>
            </select>
          </div>
          <div className="col-span-2"><Label className="text-slate-700">Szablon placeholdera</Label><Input value={form.subid_template} onChange={set('subid_template')} placeholder="{CLICK_ID}" className="mt-1 border-slate-300" /></div>
          <div><Label className="text-slate-700">Kolejność</Label><Input type="number" value={form.sort_order} onChange={set('sort_order')} className="mt-1 border-slate-300" /></div>
          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={!!form.is_active} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} className="w-4 h-4" />
              Aktywny
            </label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="border-slate-300 text-slate-700">Anuluj</Button>
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || !form.name || !form.slug || !form.affiliate_url} className="bg-cyan-600 hover:bg-cyan-500 text-white">
            {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Zapisz'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TxStatusControls({ tx }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (status) => {
      const { error } = await supabase.rpc('cashback_set_tx_status', { p_tx_id: tx.id, p_status: status });
      if (error) throw error;
    },
    onSuccess: (_, status) => {
      queryClient.invalidateQueries({ queryKey: ['adminCashbackTx'] });
      toast.success(status === 'approved' ? 'Zatwierdzono — netPunkt przyznane.' : 'Odrzucono transakcję.');
    },
    onError: (err) => toast.error(err?.message || 'Błąd zmiany statusu.'),
  });

  if (tx.status !== 'pending') return <span className="text-slate-400 text-xs">—</span>;
  return (
    <div className="flex gap-1.5">
      <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white h-8" onClick={() => mutation.mutate('approved')} disabled={mutation.isPending}>
        <Check className="w-3.5 h-3.5" />
      </Button>
      <Button size="sm" variant="outline" className="border-red-300 text-red-600 h-8" onClick={() => mutation.mutate('declined')} disabled={mutation.isPending}>
        <X className="w-3.5 h-3.5" />
      </Button>
    </div>
  );
}

const SYNC_KEYS = [
  'cashback_sync_enabled', 'cashback_last_sync_at', 'cashback_auto_import_stores',
  'cashback_sync_admitad', 'cashback_sync_awin', 'cashback_sync_tradedoubler', 'cashback_sync_mylead',
  'cashback_sync_webepartners',
  'cashback_sync_program_ids_admitad', 'cashback_sync_program_ids_awin',
  'cashback_sync_program_ids_tradedoubler', 'cashback_sync_program_ids_mylead',
  'cashback_sync_program_ids_webepartners',
  'admitad_client_id', 'admitad_client_secret', 'awin_api_token', 'tradedoubler_api_token',
  'mylead_api_key', 'mylead_campaign_id', 'awin_publisher_id', 'tradedoubler_site_id',
  'tradedoubler_vouchers_token', 'webepartners_api_email', 'webepartners_api_key',
  'cashback_point_rate', 'cashback_user_share_percent',
  'cashback_translate_to_pl',
];

const CASHBACK_SECRET_KEYS = [
  'admitad_client_id', 'admitad_client_secret', 'awin_api_token', 'tradedoubler_api_token',
  'tradedoubler_vouchers_token', 'mylead_api_key', 'mylead_campaign_id',
  'webepartners_api_email', 'webepartners_api_key',
];

function AutoSyncPanel() {
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [draft, setDraft] = useState({});

  const { data: settings = [] } = useQuery({
    queryKey: ['cashbackSyncSettings'],
    queryFn: async () => {
      const publicKeys = SYNC_KEYS.filter((k) => !CASHBACK_SECRET_KEYS.includes(k));
      const { data, error } = await supabase
        .from('site_settings')
        .select('setting_key, setting_value')
        .in('setting_key', publicKeys);
      if (error) throw error;
      const secrets = await loadAdminSiteSettings(CASHBACK_SECRET_KEYS);
      const fromSecrets = Object.entries(secrets).map(([setting_key, setting_value]) => ({
        setting_key,
        setting_value,
      }));
      return [...(data ?? []), ...fromSecrets];
    },
  });

  const get = (key, def = '') => settings.find(s => s.setting_key === key)?.setting_value ?? def;
  const isOn = (key) => (draft[key] ?? get(key, 'false')) === 'true';

  const saveSetting = useMutation({
    mutationFn: async ({ key, value }) => {
      const { error } = await supabase.rpc('admin_upsert_site_setting', {
        p_key: key,
        p_value: value ?? '',
        p_category: categoryForAffiliateHubSetting(key),
      });
      if (error) throw error;
    },
    onSuccess: (_, { key, value }) => {
      queryClient.setQueryData(['cashbackSyncSettings'], (old) => patchSiteSettingsQueryRow(old, key, value));
      queryClient.setQueryData(['affiliateSyncHubSettings'], (old) => patchSiteSettingsQueryRow(old, key, value));
      setDraft((d) => ({ ...d, [key]: value }));
      queryClient.invalidateQueries({ queryKey: ['cashbackSyncSettings'] });
      queryClient.invalidateQueries({ queryKey: ['affiliateSyncHubSettings'] });
    },
    onError: (err) => toast.error(err?.message || 'Błąd zapisu.'),
  });

  React.useEffect(() => {
    setDraft((prev) => {
      const next = {};
      for (const key of SYNC_KEYS) {
        const server = settings.find((s) => s.setting_key === key)?.setting_value ?? '';
        if (saveSetting.isPending && prev[key] !== undefined && prev[key] !== server) {
          next[key] = prev[key];
        } else {
          next[key] = server;
        }
      }
      return next;
    });
  }, [settings, saveSetting.isPending]);

  const runSync = async () => {
    setSyncing(true);
    setLastResult(null);
    try {
      const data = await runCashbackNetworkSync();
      setLastResult(data);
      queryClient.invalidateQueries({ queryKey: ['adminCashbackStores'] });
      queryClient.invalidateQueries({ queryKey: ['cashbackSyncSettings'] });
      const nets = data?.networks ?? [];
      if (data?.message && nets.length === 0) {
        toast.warning(data.message);
      } else if (nets.length > 0) {
        const okN = nets.filter((n) => n.status === 'ok' && ((n.stores ?? 0) > 0 || (n.programmes ?? 0) > 0));
        const imported = okN.reduce((s, n) => s + (n.stores ?? n.programmes ?? 0), 0);
        if (imported > 0) toast.success(`Synchronizacja: dodano/zaktualizowano ok. ${imported} pozycji.`);
        else {
          const hints = nets.map((n) => (n.hint ? `${n.network}: ${n.hint}` : `${n.network}: ${n.status}`)).join(' · ');
          toast.warning(hints || 'Sync zakończony, ale 0 programów — włącz sieć, uzupełnij klucze API i zapisz (kliknij poza pole).');
        }
      } else {
        toast.success('Synchronizacja zakończona.');
      }
    } catch (err) {
      toast.error(err?.message || 'Błąd synchronizacji.');
    } finally {
      setSyncing(false);
    }
  };

  const Toggle = ({ label, settingKey, hint }) => (
    <div className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 last:border-0">
      <div>
        <p className="text-sm text-slate-900">{label}</p>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
      <AdminSwitch
        checked={isOn(settingKey)}
        onCheckedChange={(v) => saveSetting.mutate({ key: settingKey, value: v ? 'true' : 'false' })}
      />
    </div>
  );

  const commitFieldSave = (settingKey, val) => {
    if (shouldSkipEmptySecretSave(settingKey, val)) return;
    const saved = get(settingKey, '');
    if (val !== saved) {
      saveSetting.mutate(
        { key: settingKey, value: val },
        { onSuccess: () => toast.success('Zapisano.') },
      );
    }
  };

  const TextField = ({ label, settingKey, type = 'text' }) => (
    <div className="py-1.5">
      <Label className="text-xs text-slate-500">{label}</Label>
      <Input
        type={type}
        value={draft[settingKey] ?? ''}
        onChange={(e) => setDraft((d) => ({ ...d, [settingKey]: e.target.value }))}
        onBlur={(e) => commitFieldSave(settingKey, e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        disabled={saveSetting.isPending}
        className="bg-white border-slate-300"
        autoComplete="off"
      />
    </div>
  );

  return (
    <Card className="bg-white border-slate-200">
      <CardHeader>
        <CardTitle className="text-slate-900 flex items-center gap-2">
          <RefreshCw className="w-5 h-5 text-cyan-600" /> Auto-synchronizacja sklepów i kuponów
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="pt-1 space-y-3">
          <TextField label="Kurs wartości punktów (1 zł cashbacku = X netPunktów; np. 100)" settingKey="cashback_point_rate" type="number" />
          <p className="text-xs text-slate-500 -mt-1">
            Zatwierdzone transakcje: netPunktów = udział użytkownika w prowizji (%) × kwota prowizji × ten kurs.
            Postback zapisuje już tylko ułamek prowizji (cashback_user_share_percent).
          </p>
          <TextField
            label="Udział użytkownika w prowizji sieci (%, np. 45)"
            settingKey="cashback_user_share_percent"
            type="number"
          />
          <p className="text-xs text-slate-500 -mt-1">
            Np. prowizja sieci 10% × udział {draft.cashback_user_share_percent || get('cashback_user_share_percent', '45')}% → użytkownik widzi ok.
            {((10 * Number(draft.cashback_user_share_percent || get('cashback_user_share_percent', '45'))) / 100).toFixed(2).replace('.', ',')}% zwrotu.
            Po zmianie uruchom synchronizację, aby przeliczyć stawki sklepów.
          </p>
        </div>
        <Toggle label="Auto-synchronizacja włączona" settingKey="cashback_sync_enabled" hint="Gdy włączona, przycisk poniżej pobiera kupony i programy z sieci." />
        <Toggle label="Automatycznie dodawaj nowe programy jako sklepy" settingKey="cashback_auto_import_stores" hint="Nowe programy trafiają do bazy jako nieaktywne — zatwierdź i włącz je w panelu cashback przed publikacją." />
        <Toggle label="Tłumacz opisy na polski (sync)" settingKey="cashback_translate_to_pl" hint="Nazwy sklepów, opisy i tytuły kuponów (bez zmiany kodów kuponów). Używa darmowego API tłumaczenia przy importcie." />
        <div className="pt-2 border-t border-slate-100">
          <p className="text-sm font-medium text-slate-900 mb-1">Sieci do synchronizacji</p>
          <Toggle label="Admitad" settingKey="cashback_sync_admitad" hint="Wymaga kluczy admitad_client_id / admitad_client_secret poniżej. Wspólne z afiliacją." />
          <Toggle label="MyLead (mylead.global)" settingKey="cashback_sync_mylead" hint="Wymaga klucza API MyLead poniżej. Oferty importowane jako sklepy CPA." />
          <Toggle label="Awin" settingKey="cashback_sync_awin" hint="Token + ID wydawcy poniżej. Puste lista ID = pobierz wszystkie programy z konta." />
          <Toggle label="TradeDoubler" settingKey="cashback_sync_tradedoubler" hint="Token + ID witryny poniżej. Puste lista ID = pobierz wszystkie programy z konta." />
          <Toggle label="webepartners.pl" settingKey="cashback_sync_webepartners" hint="Konto na webepartners.pl — e-mail + klucz API (api2.webepartners.pl) poniżej." />
        </div>
        <div className="pt-2 border-t border-slate-100">
          <p className="text-sm font-medium text-slate-900 mb-1">Dane API i programy</p>
          <TextField label="Admitad — Client ID (z konta Admitad: Profil → Ustawienia → API)" settingKey="admitad_client_id" />
          <TextField label="Admitad — Client Secret" settingKey="admitad_client_secret" type="password" />
          <TextField label="Admitad — identyfikatory programów (puste = wszystkie)" settingKey="cashback_sync_program_ids_admitad" />
          <TextField label="MyLead — klucz API (z konta mylead.global: Ustawienia → API)" settingKey="mylead_api_key" type="password" />
          <TextField label="MyLead — identyfikator kampanii (opcjonalnie)" settingKey="cashback_sync_program_ids_mylead" />
          <TextField label="Awin — token API" settingKey="awin_api_token" type="password" />
          <TextField label="Awin — ID wydawcy (awinaffid; opcjonalnie przy pustej liście ID programów)" settingKey="awin_publisher_id" />
          <TextField label="Awin — identyfikatory programów (puste = wszystkie z konta)" settingKey="cashback_sync_program_ids_awin" />
          <TextField label="TradeDoubler — token API (główny)" settingKey="tradedoubler_api_token" type="password" />
          <TextField label="TradeDoubler — token VOUCHERS (Account → Manage tokens → system VOUCHERS)" settingKey="tradedoubler_vouchers_token" type="password" />
          <TextField label="TradeDoubler — ID witryny (parametr a= w linkach; opcjonalnie przy pustej liście ID)" settingKey="tradedoubler_site_id" />
          <TextField label="TradeDoubler — identyfikatory feedów (puste = wszystkie z konta)" settingKey="cashback_sync_program_ids_tradedoubler" />
          <TextField label="webepartners.pl — e-mail konta" settingKey="webepartners_api_email" />
          <TextField label="webepartners.pl — klucz API" settingKey="webepartners_api_key" type="password" />
          <TextField label="webepartners.pl — identyfikatory programów (puste = wszystkie)" settingKey="cashback_sync_program_ids_webepartners" />
        </div>
        <div className="flex items-center gap-3 pt-2">
          <Button onClick={runSync} disabled={syncing || !isOn('cashback_sync_enabled')} className="bg-cyan-600 hover:bg-cyan-700 text-white">
            {syncing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
            {syncing ? 'Synchronizacja…' : 'Synchronizuj teraz'}
          </Button>
          {get('cashback_last_sync_at') && (
            <span className="text-xs text-slate-500">Ostatnia: {new Date(get('cashback_last_sync_at')).toLocaleString('pl-PL')}</span>
          )}
        </div>
        {lastResult?.message && !lastResult?.networks?.length && (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
            {lastResult.message}
          </p>
        )}
        {lastResult?.networks?.length > 0 && (
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1">
            {lastResult.networks.map((n) => (
              <p key={n.network} className="text-xs text-slate-600">
                <strong>{n.network}</strong>: {n.status}
                {n.status === 'ok' ? ` — programy: ${n.programmes ?? '?'}, sklepy: ${n.stores ?? 0}, kupony: ${n.coupons ?? 0}` : n.hint ? ` — ${n.hint}` : ''}
              </p>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminCashbackEngine() {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const { data: stores = [], isLoading: storesLoading } = useQuery({
    queryKey: ['adminCashbackStores'],
    queryFn: async () => {
      const { data, error } = await supabase.from('cashback_stores').select('*').order('sort_order');
      if (error) throw error;
      return data ?? [];
    },
  });

  // Statystyki per program: kliknięcia (z cashback_clicks) + liczba kuponów
  const { data: clickRows = [] } = useQuery({
    queryKey: ['adminCashbackClickStats'],
    queryFn: async () => {
      const { data, error } = await supabase.from('cashback_clicks').select('store_id, created_at');
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: couponRows = [] } = useQuery({
    queryKey: ['adminCashbackCouponStats'],
    queryFn: async () => {
      const { data, error } = await supabase.from('cashback_coupons').select('store_id, is_active');
      if (error) throw error;
      return data ?? [];
    },
  });

  const storeStats = React.useMemo(() => {
    const clicks = {};
    const clicks30 = {};
    const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
    for (const c of clickRows) {
      clicks[c.store_id] = (clicks[c.store_id] || 0) + 1;
      if (c.created_at && new Date(c.created_at).getTime() >= cutoff) {
        clicks30[c.store_id] = (clicks30[c.store_id] || 0) + 1;
      }
    }
    const coupons = {};
    for (const c of couponRows) coupons[c.store_id] = (coupons[c.store_id] || 0) + (c.is_active ? 1 : 0);
    return { clicks, clicks30, coupons };
  }, [clickRows, couponRows]);

  const { data: txs = [], isLoading: txsLoading } = useQuery({
    queryKey: ['adminCashbackTx'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_tx')
        .select('id, network_transaction_id, order_amount, commission_amount, cashback_amount, status, created_at, network, user_id')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: payoutReqs = [] } = useQuery({
    queryKey: ['adminCashbackPayouts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_payouts')
        .select('id, user_id, amount, payment_method, payment_details, status, created_at, admin_note')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from('cashback_stores').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['adminCashbackStores'] }); toast.success('Sklep usunięty.'); },
    onError: (err) => toast.error(err?.message || 'Błąd usuwania.'),
  });

  const payoutDecision = useMutation({
    mutationFn: async ({ id, decision }) => {
      const { error } = await supabase.rpc('cashback_decide_payout', { p_payout_id: id, p_decision: decision });
      if (error) throw error;
    },
    onSuccess: (_, { decision }) => {
      queryClient.invalidateQueries({ queryKey: ['adminCashbackPayouts'] });
      toast.success(decision === 'paid' ? 'Wypłata oznaczona jako zrealizowana.' : 'Wypłata odrzucona — netPunkt zwrócone użytkownikowi.');
    },
    onError: (err) => toast.error(err?.message || 'Błąd decyzji.'),
  });

  const pendingPayouts = payoutReqs.filter((p) => p.status === 'requested');

  const [adminTab, setAdminTab] = useState('pending');
  const NETWORK_ORDER = ['admitad', 'awin', 'tradedoubler', 'mylead', 'direct'];
  const NETWORK_LABELS = { admitad: 'Admitad', awin: 'Awin', tradedoubler: 'TradeDoubler', mylead: 'MyLead', direct: 'Bezpośrednio' };

  const fmtPctAdmin = (v) => `${String(v).replace('.', ',')}%`;

  const StoresTable = ({ list }) => (
    <Table>
      <TableHeader><TableRow className="border-slate-200"><TableHead className="text-slate-500">Sklep</TableHead><TableHead className="text-slate-500">Prowizja sieci</TableHead><TableHead className="text-slate-500">Twoja stawka</TableHead><TableHead className="text-slate-500">Statystyki</TableHead><TableHead className="text-slate-500">Status</TableHead><TableHead className="text-slate-500">Akcje</TableHead></TableRow></TableHeader>
      <TableBody>
        {list.map((s) => (
          <TableRow key={s.id} className={`border-slate-200 ${!s.is_approved ? 'bg-amber-50/50' : ''}`}>
            <TableCell className="text-slate-900 font-medium">
              <div className="flex items-center gap-2">
                {s.logo_url
                  ? <img src={s.logo_url} alt="" className="w-8 h-8 rounded object-cover border border-slate-200 shrink-0" />
                  : <div className="w-8 h-8 rounded bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold shrink-0">{s.name?.charAt(0)?.toUpperCase()}</div>}
                <div className="min-w-0">
                  <p className="truncate">{s.name}</p>
                  <p className="text-xs text-slate-400">ID: {s.network_program_id || s.external_id || '—'}</p>
                </div>
              </div>
            </TableCell>
            <TableCell className="text-cyan-700 text-xs">{s.network_commission || '—'}</TableCell>
            <TableCell>
              <ApproveRateCell store={s} />
              {s.rate_type === 'percent' && s.max_rate && (
                <p className="text-xs text-slate-400">do {fmtPctAdmin(Number(s.max_rate))}</p>
              )}
            </TableCell>
            <TableCell className="text-xs text-slate-600">
              <p>{storeStats.clicks[s.id] || 0} kliknięć</p>
              <p className="text-slate-400">{storeStats.clicks30[s.id] || 0} w 30 dni • {storeStats.coupons[s.id] || 0} kuponów</p>
            </TableCell>
            <TableCell>
              {s.is_approved ? (
                <Badge className={s.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}>{s.is_active ? 'Aktywny' : 'Wyłączony'}</Badge>
              ) : (
                <Badge className="bg-amber-100 text-amber-700">Do zatwierdzenia</Badge>
              )}
            </TableCell>
            <TableCell>
              <div className="flex gap-1.5">
                {!s.is_approved ? (
                  <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white h-8" title="Zatwierdź i pokaż na stronie" onClick={() => approveMutation.mutate({ id: s.id, approved: true })} disabled={approveMutation.isPending}>
                    <Check className="w-3.5 h-3.5" />
                  </Button>
                ) : (
                  <>
                    <Button
                      size="sm" variant="outline" className={`h-8 ${s.is_active ? 'border-emerald-300 text-emerald-700' : 'border-slate-300 text-slate-500'}`}
                      title={s.is_active ? 'Widoczny na stronie — kliknij, aby ukryć' : 'Ukryty — kliknij, aby pokazać na stronie'}
                      onClick={() => approveMutation.mutate({ id: s.id, approved: true, active: !s.is_active })}
                      disabled={approveMutation.isPending}
                    >
                      {s.is_active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 border-slate-300 text-slate-600" title="Cofnij zatwierdzenie" onClick={() => approveMutation.mutate({ id: s.id, approved: false })} disabled={approveMutation.isPending}>
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </>
                )}
                <Button size="sm" variant="outline" className="h-8 border-slate-300" onClick={() => { setEditing(s); setFormOpen(true); }}><Pencil className="w-3.5 h-3.5" /></Button>
                <Button size="sm" variant="outline" className="h-8 border-red-300 text-red-600" onClick={() => { if (confirm(`Usunąć sklep „${s.name}”?`)) deleteMutation.mutate(s.id); }}><Trash2 className="w-3.5 h-3.5" /></Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  const publishAllPending = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('admin_publish_pending_cashback_stores');
      if (error) throw error;
      return data;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ['adminCashbackStores'] });
      toast.success(`Opublikowano ${count ?? 0} programów cashback.`);
    },
    onError: (err) => toast.error(err?.message || 'Nie udało się opublikować programów.'),
  });

  const approveMutation = useMutation({
    mutationFn: async ({ id, approved, rate, active }) => {
      const payload = { is_approved: approved, is_active: approved ? (active ?? true) : false };
      if (rate !== undefined) payload.rate_value = rate;
      const { error } = await supabase.from('cashback_stores').update(payload).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminCashbackStores'] });
      toast.success('Zapisano.');
    },
    onError: (err) => toast.error(err?.message || 'Błąd zapisu.'),
  });

  const ApproveRateCell = ({ store }) => {
    const [rate, setRate] = useState(String(store.rate_value ?? ''));
    React.useEffect(() => { setRate(String(store.rate_value ?? '')); }, [store.rate_value]);
    return (
      <div className="flex items-center gap-1.5">
        <Input
          type="number" step="0.01"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          onBlur={() => {
            const v = Number(rate);
            if (Number.isFinite(v) && v !== Number(store.rate_value)) {
              approveMutation.mutate({ id: store.id, approved: store.is_approved, rate: v });
            }
          }}
          className="w-20 h-8 text-sm bg-white border-slate-300"
        />
        <span className="text-xs text-slate-500">{store.rate_type === 'percent' ? '%' : 'zł'}</span>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <AdminCashbackCategories />
      <AdminCashbackPageEditor />
      <Card className="bg-emerald-50/80 border-emerald-200">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Import z Admitad, MyLead, TradeDoubler, Awin…</p>
            <p className="text-xs text-slate-600 mt-1">
              Synchronizacja sklepów, kuponów i ofert partnerskich jest w jednej zakładce panelu — wraz z kluczami API.
            </p>
          </div>
          <Button
            type="button"
            className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
            onClick={() => navigateAdminTab('affiliate-sync-hub')}
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Otwórz synchronizację sieci
          </Button>
        </CardContent>
      </Card>

      {/* Payout approvals */}
      <Card className="bg-slate-100/60 border-slate-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-emerald-600" />Wnioski o wypłatę cashback ({pendingPayouts.length} oczekujących)</CardTitle>
        </CardHeader>
        <CardContent>
          {payoutReqs.length === 0 ? (
            <p className="text-slate-500 text-sm py-4 text-center">Brak wniosków.</p>
          ) : (
            <Table>
              <TableHeader><TableRow className="border-slate-200"><TableHead className="text-slate-500">Użytkownik</TableHead><TableHead className="text-slate-500">Kwota</TableHead><TableHead className="text-slate-500">Metoda</TableHead><TableHead className="text-slate-500">Dane</TableHead><TableHead className="text-slate-500">Status</TableHead><TableHead className="text-slate-500">Akcje</TableHead></TableRow></TableHeader>
              <TableBody>
                {payoutReqs.map((p) => (
                  <TableRow key={p.id} className="border-slate-200">
                    <TableCell className="text-slate-900 text-xs">{p.user_id?.slice(0, 8)}…</TableCell>
                    <TableCell className="text-slate-900 font-bold"><NetPunktAmount value={p.amount} /></TableCell>
                    <TableCell className="text-slate-600 text-xs">{p.payment_method}</TableCell>
                    <TableCell className="text-slate-500 text-xs max-w-[160px] truncate">{p.payment_details || '—'}</TableCell>
                    <TableCell><Badge className={p.status === 'requested' ? 'bg-amber-100 text-amber-700' : p.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}>{p.status}</Badge></TableCell>
                    <TableCell>
                      {p.status === 'requested' && (
                        <div className="flex gap-1.5">
                          <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white h-8" onClick={() => payoutDecision.mutate({ id: p.id, decision: 'paid' })}>Wypłacono</Button>
                          <Button size="sm" variant="outline" className="border-red-300 text-red-600 h-8" onClick={() => payoutDecision.mutate({ id: p.id, decision: 'rejected' })}>Odrzuć</Button>
                        </div>
                      )}
                      {p.status !== 'requested' && <span className="text-slate-400 text-xs">—</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Stores management — karty: do zatwierdzenia (wg sieci) / aktywne */}
      <Card className="bg-slate-100/60 border-slate-200">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-slate-900">
            {adminTab === 'pending' ? `Programy do zatwierdzenia (${stores.filter((s) => !s.is_approved).length})` : `Aktywne programy (${stores.filter((s) => s.is_approved && s.is_active).length})`}
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className="flex gap-1 bg-slate-200/70 rounded-lg p-1">
              <button
                onClick={() => setAdminTab('pending')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${adminTab === 'pending' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Do zatwierdzenia
              </button>
              <button
                onClick={() => setAdminTab('active')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${adminTab === 'active' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Aktywne
              </button>
            </div>
            {stores.filter((s) => !s.is_approved).length > 0 && (
              <Button
                variant="outline"
                className="border-emerald-400 text-emerald-700"
                disabled={publishAllPending.isPending}
                onClick={() => publishAllPending.mutate()}
              >
                {publishAllPending.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Opublikuj wszystkie oczekujące'}
              </Button>
            )}
            <Button onClick={() => { setEditing(null); setFormOpen(true); }} className="bg-cyan-600 hover:bg-cyan-500 text-white">
              <Plus className="w-4 h-4 mr-2" />Dodaj sklep
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {storesLoading ? (
            <div className="flex justify-center py-6"><Loader2 className="w-6 h-6 animate-spin text-cyan-600" /></div>
          ) : stores.length === 0 ? (
            <p className="text-slate-500 text-sm py-4 text-center">Brak sklepów. Uruchom synchronizację lub dodaj sklep ręcznie.</p>
          ) : adminTab === 'pending' ? (
            NETWORK_ORDER
              .map((net) => ({ net, list: stores.filter((s) => !s.is_approved && s.network === net) }))
              .filter(({ list }) => list.length > 0)
              .map(({ net, list }) => (
                <div key={net} className="mb-6 last:mb-0">
                  <p className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
                    {NETWORK_LABELS[net] || net}
                    <Badge className="bg-slate-200 text-slate-600 text-[10px]">{list.length}</Badge>
                  </p>
                  <StoresTable list={list} />
                </div>
              ))
          ) : (
            <StoresTable list={stores.filter((s) => s.is_approved && s.is_active)} />
          )}
          {adminTab === 'pending' && !storesLoading && stores.filter((s) => !s.is_approved).length === 0 && (
            <p className="text-slate-500 text-sm py-4 text-center">Brak programów oczekujących na zatwierdzenie.</p>
          )}
        </CardContent>
      </Card>

      {/* Transactions + manual status */}
      <Card className="bg-slate-100/60 border-slate-200">
        <CardHeader><CardTitle className="text-slate-900">Transakcje cashback — ręczna zmiana statusów</CardTitle></CardHeader>
        <CardContent>
          {txsLoading ? (
            <div className="flex justify-center py-6"><Loader2 className="w-6 h-6 animate-spin text-cyan-600" /></div>
          ) : txs.length === 0 ? (
            <p className="text-slate-500 text-sm py-4 text-center">Brak transakcji. Pojawią się po pierwszych postbackach z sieci.</p>
          ) : (
            <Table>
              <TableHeader><TableRow className="border-slate-200"><TableHead className="text-slate-500">ID sieci</TableHead><TableHead className="text-slate-500">Sieć</TableHead><TableHead className="text-slate-500">Zamówienie</TableHead><TableHead className="text-slate-500">Cashback</TableHead><TableHead className="text-slate-500">Status</TableHead><TableHead className="text-slate-500">Data</TableHead><TableHead className="text-slate-500">Akcje</TableHead></TableRow></TableHeader>
              <TableBody>
                {txs.map((tx) => (
                  <TableRow key={tx.id} className="border-slate-200">
                    <TableCell className="text-slate-900 text-xs font-mono max-w-[140px] truncate">{tx.network_transaction_id}</TableCell>
                    <TableCell className="text-slate-600 text-xs">{tx.network}</TableCell>
                    <TableCell className="text-slate-600">{Number(tx.order_amount).toFixed(2)} zł</TableCell>
                    <TableCell className="text-emerald-700 font-medium">{Number(tx.cashback_amount).toFixed(2)} zł</TableCell>
                    <TableCell>
                      <Badge className={tx.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : tx.status === 'declined' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700'}>
                        {tx.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-slate-500 text-xs">{tx.created_at ? new Date(tx.created_at).toLocaleDateString('pl-PL') : ''}</TableCell>
                    <TableCell><TxStatusControls tx={tx} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <StoreForm open={formOpen} onClose={() => setFormOpen(false)} editing={editing} />
    </div>
  );
}
