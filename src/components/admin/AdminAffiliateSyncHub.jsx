import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  RefreshCw, Loader2, Network, CheckCircle2, AlertTriangle, Clock, Settings2, Store, ShoppingBag,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { AdminSwitch } from '@/components/admin/AdminToggle';
import { supabase } from '@/lib/supabase';
import {
  loadAdminSiteSettings,
  shouldSkipEmptySecretSave,
  categoryForAffiliateHubSetting,
  patchSiteSettingsQueryRow,
} from '@/lib/siteSettingsSave';
import { AFFILIATE_NETWORKS } from '@/lib/affiliateNetworks';
import { runUnifiedAffiliateSync, runCashbackNetworkSync } from '@/lib/affiliateSyncClient';
import { navigateAdminTab } from '@/lib/adminPanelNav';

const SYNC_KEYS = [
  'cashback_sync_enabled', 'cashback_last_sync_at', 'cashback_auto_import_stores',
  'affiliate_sync_enabled', 'affiliate_last_sync_at',
  ...AFFILIATE_NETWORKS.flatMap((n) => [
    n.cashbackToggleKey,
    n.shopToggleKey,
    n.programIdsKey,
  ].filter(Boolean)),
  'cashback_sync_program_ids_admitad', 'cashback_sync_program_ids_awin',
  'cashback_sync_program_ids_tradedoubler', 'cashback_sync_program_ids_mylead',
  'admitad_client_id', 'admitad_client_secret', 'awin_api_token', 'tradedoubler_api_token',
  'mylead_api_key', 'mylead_campaign_id', 'awin_publisher_id', 'tradedoubler_site_id',
  'tradedoubler_vouchers_token', 'cashback_point_rate', 'cashback_user_share_percent',
  'cashback_translate_to_pl', 'affiliate_translate_to_pl',
  'webepartners_api_email', 'webepartners_api_key',
];

const SECRET_KEYS = new Set([
  'admitad_client_id', 'admitad_client_secret', 'awin_api_token', 'tradedoubler_api_token',
  'tradedoubler_vouchers_token', 'mylead_api_key', 'webepartners_api_email', 'webepartners_api_key',
]);

function credentialsOk(network, getVal) {
  if (!network.implemented) return 'planned';
  const keys = network.credentialKeys || [];
  if (keys.length === 0) return 'ok';
  const filled = keys.filter((k) => String(getVal(k, '')).trim().length > 0);
  if (filled.length === 0) return 'missing';
  if (filled.length < keys.filter((k) => k !== 'tradedoubler_site_id' && k !== 'awin_publisher_id').length) {
    return 'partial';
  }
  return 'ok';
}

export default function AdminAffiliateSyncHub() {
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const [webepSyncing, setWebepSyncing] = useState(false);
  const [lastReport, setLastReport] = useState(null);
  const [draft, setDraft] = useState({});

  const { data: settings = [] } = useQuery({
    queryKey: ['affiliateSyncHubSettings'],
    queryFn: async () => {
      const publicKeys = SYNC_KEYS.filter((k) => !SECRET_KEYS.has(k));
      const { data, error } = await supabase
        .from('site_settings')
        .select('setting_key, setting_value')
        .in('setting_key', publicKeys);
      if (error) throw error;
      const secrets = await loadAdminSiteSettings([...SECRET_KEYS]);
      const fromSecrets = Object.entries(secrets).map(([setting_key, setting_value]) => ({
        setting_key,
        setting_value,
      }));
      return [...(data ?? []), ...fromSecrets];
    },
  });

  const get = (key, def = '') => settings.find((s) => s.setting_key === key)?.setting_value ?? def;
  const getVal = (key, def = '') => draft[key] ?? get(key, def);
  const isOn = (key) => getVal(key, 'false') === 'true';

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
      queryClient.setQueryData(['affiliateSyncHubSettings'], (old) => patchSiteSettingsQueryRow(old, key, value));
      queryClient.setQueryData(['cashbackSyncSettings'], (old) => patchSiteSettingsQueryRow(old, key, value));
      setDraft((d) => ({ ...d, [key]: value }));
      queryClient.invalidateQueries({ queryKey: ['affiliateSyncHubSettings'] });
      queryClient.invalidateQueries({ queryKey: ['cashbackSyncSettings'] });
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

  const networkRows = useMemo(
    () => AFFILIATE_NETWORKS.map((net) => {
      const cred = credentialsOk(net, getVal);
      return { ...net, cred };
    }),
    [settings, draft],
  );

  const saveWebepartnersFields = async () => {
    const keys = [
      'webepartners_api_email',
      'webepartners_api_key',
      'cashback_sync_program_ids_webepartners',
    ];
    try {
      for (const key of keys) {
        const val = draft[key] ?? get(key, '');
        if (shouldSkipEmptySecretSave(key, val)) continue;
        if (val !== get(key, '')) {
          await saveSetting.mutateAsync({ key, value: val });
        }
      }
      toast.success('Zapisano dane webepartners.pl.');
    } catch (err) {
      toast.error(err?.message || 'Błąd zapisu webepartners.');
    }
  };

  const syncWebepartnersOnly = async () => {
    if (getVal('cashback_sync_webepartners', 'false') !== 'true') {
      toast.warning('Włącz „Cashback — import programów” dla webepartners.pl w sekcji sieci.');
      return;
    }
    const webepNet = AFFILIATE_NETWORKS.find((n) => n.id === 'webepartners');
    if (!webepNet || credentialsOk(webepNet, getVal) !== 'ok') {
      toast.warning('Uzupełnij e-mail i klucz API webepartners, potem Zapisz dane API.');
      return;
    }
    setWebepSyncing(true);
    try {
      const data = await runCashbackNetworkSync({ networks: ['webepartners'] });
      const net = data.networks?.find((n) => n.network === 'webepartners');
      setLastReport({ cashback: data });
      queryClient.invalidateQueries({ queryKey: ['adminCashbackStores'] });
      if (!net) {
        toast.warning(data.message || 'Brak wyniku dla webepartners.');
        return;
      }
      if (net.status === 'auth_failed' || net.status === 'error' || net.status === 'not_configured') {
        toast.error(net.hint || net.message || `Sync webepartners: ${net.status}`);
        return;
      }
      const n = net.stores ?? net.programmes ?? 0;
      if (n > 0) toast.success(`webepartners.pl: zsynchronizowano (programy/sklepy: ${n}).`);
      else toast.warning(net.hint || 'Sync OK, ale 0 programów — sprawdź relationId=4 w panelu webepartners.');
    } catch (err) {
      toast.error(err?.message || 'Błąd synchronizacji webepartners.');
    } finally {
      setWebepSyncing(false);
    }
  };

  const runSyncAll = async () => {
    setSyncing(true);
    setLastReport(null);
    try {
      const includeCashback = isOn('cashback_sync_enabled');
      const includeShop = isOn('affiliate_sync_enabled');
      if (!includeCashback && !includeShop) {
        toast.warning('Włącz synchronizację cashback lub sklepu partnerskiego.');
        return;
      }
      const report = await runUnifiedAffiliateSync({ includeCashback, includeShop });
      setLastReport(report);
      const now = new Date().toISOString();
      if (includeCashback) {
        await saveSetting.mutateAsync({ key: 'cashback_last_sync_at', value: now });
      }
      if (includeShop) {
        await saveSetting.mutateAsync({ key: 'affiliate_last_sync_at', value: now });
      }
      queryClient.invalidateQueries({ queryKey: ['adminCashbackStores'] });
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateOffers'] });
      toast.success('Synchronizacja zakończona — sprawdź szczegóły poniżej.');
    } catch (err) {
      toast.error(err?.message || 'Błąd synchronizacji.');
    } finally {
      setSyncing(false);
    }
  };

  const Toggle = ({ label, settingKey, hint, disabled }) => (
    <div className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 last:border-0">
      <div>
        <p className="text-sm text-slate-900">{label}</p>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
      <AdminSwitch
        checked={isOn(settingKey)}
        disabled={disabled}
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

  const credBadge = (cred) => {
    if (cred === 'planned') return <Badge className="bg-slate-200 text-slate-600">Wkrótce</Badge>;
    if (cred === 'ok') return <Badge className="bg-emerald-100 text-emerald-800"><CheckCircle2 className="w-3 h-3 mr-1 inline" />Klucze OK</Badge>;
    if (cred === 'partial') return <Badge className="bg-amber-100 text-amber-800"><AlertTriangle className="w-3 h-3 mr-1 inline" />Uzupełnij API</Badge>;
    return <Badge className="bg-red-100 text-red-700">Brak kluczy</Badge>;
  };

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Network className="w-7 h-7 text-emerald-600" />
          Synchronizacja sieci afiliacyjnych
        </h2>
        <p className="text-slate-600 text-sm mt-2 max-w-3xl leading-relaxed">
          Jedno miejsce do pobierania danych z Admitad, MyLead, TradeDoubler, Awin i planowanych integracji
          (webepartners.pl, Afin). Cashback aktualizuje sklepy i kupony; sklep partnerski importuje oferty promocyjne.
          Wzorzec katalogu jak w profesjonalnych witrynach cashback — centralny import, moderacja, publikacja.
        </p>
      </motion.div>

      <Card className="bg-gradient-to-br from-emerald-50 to-white border-emerald-200">
        <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900">Synchronizuj wszystko</p>
            <p className="text-xs text-slate-600">
              Ostatnio cashback:{' '}
              {get('cashback_last_sync_at')
                ? new Date(get('cashback_last_sync_at')).toLocaleString('pl-PL')
                : '—'}
              {' · '}
              Sklep:{' '}
              {get('affiliate_last_sync_at')
                ? new Date(get('affiliate_last_sync_at')).toLocaleString('pl-PL')
                : '—'}
            </p>
          </div>
          <Button
            onClick={runSyncAll}
            disabled={syncing}
            className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
            size="lg"
          >
            {syncing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
            {syncing ? 'Synchronizacja…' : 'Synchronizuj cashback + sklep'}
          </Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border-slate-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2"><Store className="w-4 h-4 text-cyan-600" /> Cashback</CardTitle>
          </CardHeader>
          <CardContent>
            <Toggle settingKey="cashback_sync_enabled" label="Synchronizacja cashback włączona" />
            <Toggle settingKey="cashback_auto_import_stores" label="Auto-dodawanie nowych programów" hint="Nowe pozycje jako nieaktywne — zatwierdź w zakładce Cashback." />
            <Toggle settingKey="cashback_translate_to_pl" label="Tłumaczenie na polski przy imporcie" />
          </CardContent>
        </Card>
        <Card className="border-slate-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2"><ShoppingBag className="w-4 h-4 text-orange-600" /> Sklep partnerski</CardTitle>
          </CardHeader>
          <CardContent>
            <Toggle settingKey="affiliate_sync_enabled" label="Import ofert do sklepu włączony" />
            <Toggle settingKey="affiliate_translate_to_pl" label="Tłumaczenie ofert sklepu" />
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => navigateAdminTab('affiliate')}>
              Kolejka akceptacji ofert →
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card className="border-emerald-200 bg-emerald-50/40">
        <CardHeader className="pb-2">
          <CardTitle className="text-base text-slate-900">webepartners.pl (API v3)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-600">
          <p className="text-xs leading-relaxed">
            Dokumentacja:{' '}
            <a
              href="https://api2.webepartners.pl/swagger/index.html"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-800 underline"
            >
              api2.webepartners.pl/swagger
            </a>
            . Autoryzacja <strong>Basic</strong>: login = e-mail konta w panelu webepartners.pl, hasło = klucz API (menu API).
            Po wpisaniu kliknij poza pole, Tab lub Enter — pojawi się komunikat „Zapisano.”. Włącz przełącznik „Cashback — import programów” w sekcji sieci.
          </p>
          <div className="grid md:grid-cols-2 gap-x-4 bg-white rounded-lg border border-emerald-100 p-3">
            <TextField label="webepartners.pl — e-mail konta (login API)" settingKey="webepartners_api_email" />
            <TextField label="webepartners.pl — klucz API (hasło Basic)" settingKey="webepartners_api_key" type="password" />
            <div className="md:col-span-2">
              <TextField
                label="webepartners.pl — ID programów (puste = wszystkie zaakceptowane, relationId=4)"
                settingKey="cashback_sync_program_ids_webepartners"
              />
            </div>
            <div className="md:col-span-2 flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-emerald-300 text-emerald-800"
                onClick={saveWebepartnersFields}
                disabled={saveSetting.isPending}
              >
                Zapisz dane API
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={syncWebepartnersOnly}
                disabled={webepSyncing || syncing}
              >
                {webepSyncing ? (
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-1" />
                )}
                Synchronizuj webepartners.pl
              </Button>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="text-emerald-800"
                onClick={() => navigateAdminTab('cashback-engine')}
              >
                Zatwierdź sklepy w Cashback →
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="text-slate-900 text-base">Sieci partnerskie</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {networkRows.map((net) => (
            <div key={net.id} className="rounded-lg border border-slate-200 p-3 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <motion.div>
                  <p className="font-semibold text-slate-900">{net.label}</p>
                  <p className="text-xs text-slate-500">{net.description}</p>
                </motion.div>
                {credBadge(net.cred)}
              </div>
              <div className="grid sm:grid-cols-2 gap-1">
                <Toggle
                  label="Cashback — import programów"
                  settingKey={net.cashbackToggleKey}
                  disabled={!net.implemented}
                  hint={!net.implemented ? 'Integracja API w przygotowaniu' : undefined}
                />
                {net.shopToggleKey && (
                  <Toggle
                    label="Sklep — import promocji"
                    settingKey={net.shopToggleKey}
                    disabled={!net.implemented || !net.shopUses}
                    hint={!net.shopUses ? 'Nie używane w sklepie' : undefined}
                  />
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Settings2 className="w-4 h-4" /> Kurs netPunktów i klucze API
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <TextField label="1 zł cashbacku = X netPunktów" settingKey="cashback_point_rate" type="number" />
          <TextField label="Udział użytkownika w prowizji (%)" settingKey="cashback_user_share_percent" type="number" />
          <div className="pt-2 border-t border-slate-100 grid md:grid-cols-2 gap-x-4">
            <TextField label="Admitad Client ID" settingKey="admitad_client_id" />
            <TextField label="Admitad Client Secret" settingKey="admitad_client_secret" type="password" />
            <TextField label="Admitad — ID programów (puste = wszystkie)" settingKey="cashback_sync_program_ids_admitad" />
            <TextField label="MyLead API key" settingKey="mylead_api_key" type="password" />
            <TextField label="MyLead — ID kampanii" settingKey="cashback_sync_program_ids_mylead" />
            <TextField label="Awin token API" settingKey="awin_api_token" type="password" />
            <TextField label="Awin publisher ID" settingKey="awin_publisher_id" />
            <TextField label="Awin — ID programów" settingKey="cashback_sync_program_ids_awin" />
            <TextField label="TradeDoubler token" settingKey="tradedoubler_api_token" type="password" />
            <TextField label="TradeDoubler vouchers token" settingKey="tradedoubler_vouchers_token" type="password" />
            <TextField label="TradeDoubler site ID" settingKey="tradedoubler_site_id" />
            <TextField label="TradeDoubler feed IDs" settingKey="cashback_sync_program_ids_tradedoubler" />
          </div>
          <Button type="button" variant="link" className="px-0 text-emerald-700" onClick={() => navigateAdminTab('settings')}>
            Pełna lista kluczy w Ustawieniach strony →
          </Button>
        </CardContent>
      </Card>

      {lastReport && (
        <Card className="border-slate-200 bg-slate-50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2"><Clock className="w-4 h-4" /> Wynik ostatniej synchronizacji</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-700 space-y-2 font-mono">
            {lastReport.cashback?.networks?.map((n) => (
              <p key={`cb-${n.network}`}>
                [cashback] {n.network}: {n.status}
                {n.stores != null ? ` sklepy=${n.stores} kupony=${n.coupons ?? 0}` : ''}
                {n.hint ? ` — ${n.hint}` : ''}
              </p>
            ))}
            {lastReport.shop && (
              <p>
                [sklep] pobrano={lastReport.shop.total_fetched ?? 0} +{lastReport.shop.inserted ?? 0} / ~{lastReport.shop.updated ?? 0} upd
                {lastReport.shop.hint ? ` — ${lastReport.shop.hint}` : ''}
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}