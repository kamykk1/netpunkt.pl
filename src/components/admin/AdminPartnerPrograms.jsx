import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AdminSwitch } from '@/components/admin/AdminToggle';
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Handshake, Settings, Loader2, Coins, Link2,
  Copy, CheckCircle2, Plus, Pencil, Trash2, Landmark, RefreshCw
} from 'lucide-react';
/** Gdzie w panelu są klucze API / oferty (nie duplikujemy ich tutaj). */
const INTEGRATION_HINTS = {
  systempartnerski: 'API i oferty: Administracja → Ustawienia → SystemPartnerski (sp_*). Tutaj: postback i punkty po konwersji.',
  comperialead: 'API i oferty: Ustawienia → ComperiaLead (cl_*). Tutaj: postback i reguły netPunktów.',
  money2money: 'API: edge proxy-money2money / klucze m2m_* (brak formularza). Program wyłączony w CF.',
  tradedoubler: 'Oferty finansów: Ustawienia → TradeDoubler (td_*). Vouchery/cashback: Cashback Engine (tradedoubler_*).',
  awin: 'Postback + reguły; ewentualne API w polu URL programu poniżej.',
  admitad: 'Sklep AliExpress/Allegro: Ustawienia → sekcja Afiliacja (admitad_*) + zakładka Afiliacja. Postback sklepu: affiliate-postback?network=admitad.',
  mylead: 'Sklep: Ustawienia → Afiliacja (mylead_*). Postback: affiliate-postback?network=mylead.',
  vivnetwork: 'Postback uniwersalny partner-postback + reguły netPunktów.',
  superpartners: 'Postback partner-postback + reguły netPunktów.',
  temu: 'Postback partner-postback + reguły netPunktów.',
  aliexpress: 'Sklep partnerski — tor afiliacyjny (Admitad/MyLead), nie osobne API tutaj.',
};

/** Sync z generycznego api_url nie działa dla programów finansowych (tokeny w site_settings). */
const SYNC_DISABLED_SLUGS = new Set(['systempartnerski', 'comperialead', 'money2money']);

const PARTNER_PROGRAMS = [
  { slug: 'systempartnerski', name: 'SystemPartnerski.pl', description: 'Finanse — kredyty, konta, ubezpieczenia' },
  { slug: 'comperialead',     name: 'ComperiaLead.pl',     description: 'Finanse — API (X-Auth-Token), kredyty, konta' },
  { slug: 'money2money',      name: 'Money2Money.com.pl',  description: 'Finanse (wyłączone w Centrum finansowym)' },
  { slug: 'tradedoubler',     name: 'TradeDoubler.com',    description: 'Sieć afiliacyjna CPA/CPL — shopping, lead, rejestracje' },
  { slug: 'awin',             name: 'AWIN',                description: 'Sieć afiliacyjna — zakupy, lead, finanse' },
  { slug: 'admitad',           name: 'Admitad',              description: 'Sieć afiliacyjna — zakupy, lead, ecommerce' },
  { slug: 'mylead',           name: 'MyLead.global',       description: 'Mobile Rewards' },
  { slug: 'vivnetwork',       name: 'VivNetwork.com.pl',   description: 'CPA/CPL Network' },
  { slug: 'superpartners',    name: 'SuperPartners.pl',    description: 'Cashback i programy lojalnościowe' },
  { slug: 'temu',             name: 'Temu',                description: 'Zakupy z cashbackiem' },
  { slug: 'aliexpress',       name: 'AliExpress',          description: 'Międzynarodowy marketplace' },
];

const ACTION_TYPES = [
  { value: 'loan',        label: 'Kredyt gotówkowy'   },
  { value: 'credit_card', label: 'Karta kredytowa'    },
  { value: 'account',     label: 'Konto bankowe'      },
  { value: 'insurance',   label: 'Ubezpieczenie'      },
  { value: 'mortgage',    label: 'Kredyt hipoteczny'  },
  { value: 'investment',  label: 'Lokata / inwestycja'},
  { value: 'sale',        label: 'Zakupy (CPA)'       },
  { value: 'lead',        label: 'Lead (CPL)'         },
  { value: 'signup',      label: 'Rejestracja'        },
  { value: 'other',       label: 'Inne'               },
];

export default function AdminPartnerPrograms() {
  const [showSettings, setShowSettings]     = useState(false);
  const [showRuleForm, setShowRuleForm]     = useState(false);
  const [editingProgram, setEditingProgram] = useState(null);
  const [editingRule, setEditingRule]       = useState(null);
  const [formData, setFormData]             = useState({});
  const [ruleForm, setRuleForm]             = useState({ partner_slug: 'systempartnerski', action_type: 'loan', action_label: '', points_awarded: 100, min_value_pln: 0, is_active: true });
  const [copied, setCopied]                 = useState(false);
  const [syncing, setSyncing]               = useState(false);
  const [syncingSlug, setSyncingSlug]       = useState(null);
  const [rulesPartner, setRulesPartner]     = useState('systempartnerski');
  const [postbackUrl, setPostbackUrl]       = useState('');
  const queryClient = useQueryClient();

  useEffect(() => {
    import('@/lib/functionsHttp')
      .then(({ getEdgeFunctionUrl }) => getEdgeFunctionUrl('/functions/v1/partner-postback'))
      .then(setPostbackUrl)
      .catch(() => setPostbackUrl(''));
  }, []);

  // ── Programs ────────────────────────────────────────────────────────────
  const { data: programs = [], isLoading } = useQuery({
    queryKey: ['partnerPrograms'],
    queryFn:  () => base44.entities.PartnerProgram.list()
  });

  // ── Product rules ────────────────────────────────────────────────────────
  const { data: rules = [], isLoading: rulesLoading } = useQuery({
    queryKey: ['partnerProductRules', rulesPartner],
    queryFn:  async () => {
      const { data } = await supabase
        .from('partner_product_rules')
        .select('*')
        .eq('partner_slug', rulesPartner)
        .order('points_awarded', { ascending: false });
      return data ?? [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const { data: programId, error } = await supabase.rpc('admin_save_partner_program', {
        p_payload: {
          slug: data.slug,
          name: data.name,
          description: data.description ?? null,
          api_url: data.api_url ?? '',
          api_key: data.api_key ?? '',
          api_secret: data.api_secret ?? '',
          points_multiplier: data.points_multiplier ?? 1,
          default_points_per_action: data.default_points_per_action ?? 100,
          admin_notes: data.admin_notes ?? '',
          is_enabled: !!data.is_enabled,
        },
      });
      if (error) throw error;
      return programId;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['partnerPrograms'] });
      setShowSettings(false);
      toast.success('Ustawienia zapisane!');
    },
    onError: (e) => {
      toast.error(e?.message || 'Nie udało się zapisać programu partnerskiego.');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ slug, enabled }) => {
      const existing = programs.find(p => p.slug === slug);
      const def = PARTNER_PROGRAMS.find(p => p.slug === slug);
      const { error } = await supabase.rpc('admin_save_partner_program', {
        p_payload: {
          slug,
          name: existing?.name || def?.name || slug,
          description: existing?.description || def?.description || null,
          is_enabled: enabled,
          api_url: existing?.api_url ?? '',
          points_multiplier: existing?.points_multiplier ?? 1,
          default_points_per_action: existing?.default_points_per_action ?? 100,
        },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['partnerPrograms'] });
      toast.success('Status zaktualizowany!');
    },
    onError: (e) => toast.error(e?.message || 'Nie udało się zmienić statusu programu.'),
  });

  const saveRuleMutation = useMutation({
    mutationFn: async (data) => {
      if (data.id) {
        const { id, created_at, ...rest } = data;
        const { error } = await supabase.from('partner_product_rules').update({ ...rest, updated_at: new Date().toISOString() }).eq('id', id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('partner_product_rules').insert(data);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['partnerProductRules'] });
      setShowRuleForm(false);
      toast.success('Reguła zapisana!');
    },
    onError: (e) => toast.error(e.message)
  });

  const deleteRuleMutation = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from('partner_product_rules').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['partnerProductRules'] });
      toast.success('Reguła usunięta!');
    }
  });

  const openSettings = async (slug) => {
    const program = programs.find(p => p.slug === slug);
    const def     = PARTNER_PROGRAMS.find(p => p.slug === slug);
    // Credentials are not part of the readable program row; they are fetched
    // through an admin-only server call.
    let creds = {};
    if (program?.id) {
      const { data, error } = await supabase.rpc('admin_get_partner_credentials', { p_program_id: program.id });
      if (error) {
        toast.error(error.message || 'Nie udało się wczytać kluczy API (wymagany moderator).');
      } else {
        creds = Array.isArray(data) ? (data[0] || {}) : (data || {});
      }
    }
    setEditingProgram(slug);
    setFormData({
      slug,
      name:                       program?.name                       || def?.name,
      api_url:                    program?.api_url                    || '',
      api_key:                    creds.api_key                       || '',
      api_secret:                 creds.api_secret                    || '',
      points_multiplier:          program?.points_multiplier          || 1,
      default_points_per_action:  program?.default_points_per_action  || 100,
      admin_notes:                program?.admin_notes                || '',
    });
    setShowSettings(true);
  };

  const openRuleForm = (rule = null) => {
    setEditingRule(rule);
    if (rule) {
      setRuleForm({ ...rule });
    } else {
      setRuleForm({ partner_slug: rulesPartner, action_type: 'loan', action_label: 'Kredyt gotówkowy', points_awarded: 100, min_value_pln: 0, is_active: true });
    }
    setShowRuleForm(true);
  };

  const handleSaveRule = (e) => {
    e.preventDefault();
    saveRuleMutation.mutate(editingRule ? { ...ruleForm, id: editingRule.id } : ruleForm);
  };

  const copyPostbackUrl = () => {
    const example = [
      `${postbackUrl}?partner=systempartnerski&subid={SUBID}&action={ACTION}&value={VALUE}&order_id={ORDER_ID}`,
      'Nagłówek: X-Postback-Secret: <api_secret programu> (zalecane przy POST)',
      'Query ?token= — tylko gdy na VPS: ALLOW_POSTBACK_SECRET_IN_QUERY=true',
    ].join('\n');
    navigator.clipboard.writeText(example);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success('Szablon postback skopiowany!');
  };

  const syncProducts = async (slug = null) => {
    if (slug && SYNC_DISABLED_SLUGS.has(slug)) {
      toast.message('Synchronizacja API dla tego programu jest w Ustawieniach (SP/CL), nie tutaj.');
      return;
    }
    setSyncing(true);
    setSyncingSlug(slug);
    try {
      const { data: session } = await supabase.auth.getSession();
      const { callEdgeFunction } = await import('@/lib/functionsHttp');
      const result = await callEdgeFunction('/functions/v1/sync-partner-products', {
        method: 'POST',
        token: session?.access_token ?? '',
        body: slug ? { slug } : {},
      });
      queryClient.invalidateQueries({ queryKey: ['partnerProductRules'] });
      const summary = (result?.partners ?? []).map(p => `${p.slug}: ${p.synced} ofert`).join(', ');
      toast.success(`Zsynchronizowano: ${summary}`);
    } catch (e) {
      toast.error(e.message || 'Błąd synchronizacji');
    } finally {
      setSyncing(false);
      setSyncingSlug(null);
    }
  };

  const allPrograms = PARTNER_PROGRAMS.map(def => {
    const db = programs.find(p => p.slug === def.slug);
    return { ...def, ...db, is_enabled: db?.is_enabled || false };
  });

  return (
    <div className="space-y-6">

      <Card className="bg-gradient-to-br from-purple-50 to-cyan-50 border-purple-200">
        <CardContent className="pt-6 space-y-3 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">Do czego służy ta sekcja?</p>
          <p>
            <strong>Postbacki CPL/CPA</strong> (sieci wysyłają konwersję → użytkownik dostaje punkty), wspólny endpoint{' '}
            <code className="text-xs bg-white px-1 rounded">partner-postback</code>, sekret w polu <strong>API Secret</strong> każdego programu,
            reguły punktów per typ akcji oraz historia w <code className="text-xs">partner_transactions</code>.
          </p>
          <p className="text-slate-600">
            <strong>Nie zastępuje</strong> konfiguracji API ofert: SystemPartnerski, ComperiaLead i sklep AliExpress/Allegro nadal konfigurujesz w{' '}
            <strong>Ustawienia</strong> i <strong>Afiliacja</strong> — poniżej przy każdym programie jest wskazówka, gdzie szukać kluczy.
            Sekcja jest potrzebna, dopóki korzystasz z postbacków i naliczania punktów za leady finansowe lub sieci CPA.
          </p>
        </CardContent>
      </Card>

      {/* ── Webhook URL panel ─────────────────────────────────────── */}
      <Card className="bg-slate-200/500 border-cyan-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
            <Link2 className="w-5 h-5 text-cyan-600" />
            URL Postback (Webhook)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-slate-500 text-sm">
            Dla każdej sieci ustaw URL w jej panelu. Parametr <code className="bg-slate-200 px-1 rounded text-xs">partner</code> (slug) identyfikuje program.
            Autoryzacja: nagłówek <strong>X-Postback-Secret</strong> = wartość z <strong>API Secret</strong> programu (min. 16 znaków).
          </p>
          <div className="flex items-center gap-2 p-3 bg-white rounded-xl border border-cyan-200 font-mono text-xs text-cyan-600 break-all">
            <span className="flex-1">
              {postbackUrl || '…'}?partner=<span className="text-orange-600">systempartnerski</span>
              &amp;subid=<span className="text-emerald-600">{'{SUBID}'}</span>&amp;action=<span className="text-purple-600">{'{ACTION}'}</span>
              &amp;status=<span className="text-amber-600">confirmed</span>&amp;order_id=<span className="text-slate-500">{'{ORDER_ID}'}</span>
            </span>
            <Button size="sm" variant="ghost" onClick={copyPostbackUrl} className="text-cyan-600 hover:text-slate-900 flex-shrink-0">
              {copied ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
            <div><code className="text-emerald-600">subid</code> — referral_code lub UUID użytkownika</div>
            <div><code className="text-purple-600">action</code> — loan, account, sale…</div>
            <div><code className="text-amber-600">status</code> — confirmed dopiero nalicza punkty</div>
            <div>Sklep Admitad/MyLead → osobny URL <code className="text-cyan-600">affiliate-postback</code></div>
          </div>
        </CardContent>
      </Card>

      {/* ── Partner programs list ─────────────────────────────────── */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Handshake className="w-5 h-5 text-cyan-600" />
            Programy partnerskie
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-8 h-8 animate-spin text-purple-500" /></div>
          ) : (
            <div className="space-y-3">
              {allPrograms.map((program) => (
                <div key={program.slug} className="flex items-center justify-between p-4 rounded-xl bg-slate-100/80 border border-purple-200">
                  <div className="flex items-center gap-4">
                    <div className={`p-2.5 rounded-xl ${program.is_enabled ? 'bg-emerald-100' : 'bg-slate-200'}`}>
                      <Handshake className={`w-5 h-5 ${program.is_enabled ? 'text-emerald-600' : 'text-slate-500'}`} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-slate-900 font-semibold text-sm">{program.name}</h3>
                        {program.is_enabled && <Badge className="bg-emerald-100 text-emerald-600 text-xs">Aktywny</Badge>}
                      </div>
                      <p className="text-slate-500 text-xs">{program.description}</p>
                      {INTEGRATION_HINTS[program.slug] && (
                        <p className="text-slate-500 text-[11px] mt-1 max-w-xl leading-snug">{INTEGRATION_HINTS[program.slug]}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <AdminSwitch
                      checked={program.is_enabled}
                      onCheckedChange={(c) => toggleMutation.mutate({ slug: program.slug, enabled: c })}
                    />
                    <Button size="sm" variant="outline" className="border-purple-200 text-purple-600 bg-transparent" onClick={() => openSettings(program.slug)}>
                      <Settings className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Product rules per partner ─────────────────────────── */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
              <Landmark className="w-5 h-5 text-cyan-600" />
              Reguły netPunktów — {PARTNER_PROGRAMS.find(p => p.slug === rulesPartner)?.name ?? rulesPartner}
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => syncProducts(rulesPartner)}
                disabled={syncing}
                className="border-cyan-500/40 text-cyan-600 hover:bg-cyan-100 bg-transparent"
              >
                {syncing && syncingSlug === rulesPartner ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-1" />}
                Aktualizuj tego partnera
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => syncProducts(null)}
                disabled={syncing}
                className="border-purple-300 text-purple-600 hover:bg-purple-100 bg-transparent"
              >
                {syncing && syncingSlug === null ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-1" />}
                Aktualizuj wszystkich
              </Button>
              <Button size="sm" onClick={() => openRuleForm()} className="bg-gradient-to-r from-purple-600 to-cyan-600 text-white">
                <Plus className="w-4 h-4 mr-1" /> Dodaj regułę
              </Button>
            </div>
          </div>
          <p className="text-slate-500 text-xs mt-1">
            „Aktualizuj” pobiera aktualne oferty z API partnera i automatycznie tworzy/aktualizuje reguły. Nieaktualne oferty są dezaktywowane.
          </p>
        </CardHeader>
        <CardContent>
          {/* Partner selector */}
          <div className="flex flex-wrap gap-2 mb-4">
            {allPrograms.filter(p => p.is_enabled).map((p) => (
              <Button
                key={p.slug}
                size="sm"
                variant={rulesPartner === p.slug ? 'default' : 'outline'}
                onClick={() => setRulesPartner(p.slug)}
                className={rulesPartner === p.slug ? 'bg-cyan-600 text-slate-900' : 'border-purple-200 text-slate-600'}
              >
                {p.name}
              </Button>
            ))}
          </div>
          {rulesLoading ? (
            <div className="flex justify-center py-6"><Loader2 className="w-6 h-6 animate-spin text-purple-500" /></div>
          ) : (
            <div className="space-y-2">
              {rules.map((rule) => (
                <div key={rule.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-100/60 border border-purple-500/10">
                  <div className="flex items-center gap-3">
                    <AdminSwitch
                      checked={rule.is_active}
                      onCheckedChange={async (c) => {
                        await supabase.from('partner_product_rules').update({ is_active: c }).eq('id', rule.id);
                        queryClient.invalidateQueries({ queryKey: ['partnerProductRules'] });
                      }}
                    />
                    <div>
                      <p className="text-slate-900 text-sm font-medium">{rule.action_label}</p>
                      <p className="text-slate-500 text-xs">
                        <code className="text-purple-600">{rule.action_type}</code>
                        {rule.min_value_pln > 0 && ` • min. ${rule.min_value_pln.toLocaleString()} PLN`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1">
                      <Coins className="w-4 h-4 text-yellow-600" />
                      <span className="text-yellow-600 font-bold text-sm">{rule.points_awarded}</span>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => openRuleForm(rule)} className="text-slate-500 hover:text-slate-900 h-7 w-7 p-0">
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => deleteRuleMutation.mutate(rule.id)} className="text-red-500 hover:text-red-300 h-7 w-7 p-0">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              {rules.length === 0 && <p className="text-slate-500 text-sm text-center py-4">Brak reguł. Dodaj pierwszą.</p>}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Program settings dialog ──────────────────────────────── */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="sm:max-w-lg bg-white border-purple-200 text-slate-900">
          <DialogHeader>
            <DialogTitle>Ustawienia: {PARTNER_PROGRAMS.find(p => p.slug === editingProgram)?.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => {
            e.preventDefault();
            const def = PARTNER_PROGRAMS.find((p) => p.slug === formData.slug);
            const enabled = allPrograms.find((p) => p.slug === formData.slug)?.is_enabled ?? false;
            saveMutation.mutate({ ...formData, description: def?.description, is_enabled: enabled });
          }} className="space-y-4 py-2">
            {formData.slug && INTEGRATION_HINTS[formData.slug] && (
              <p className="text-xs text-cyan-800 bg-cyan-50 border border-cyan-200 rounded-lg p-3">
                {INTEGRATION_HINTS[formData.slug]}
              </p>
            )}
            <div className="space-y-2">
              <Label className="text-slate-600">URL API / strona partnera</Label>
              <Input value={formData.api_url || ''} onChange={(e) => setFormData(p => ({ ...p, api_url: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" placeholder="https://systempartnerski.pl/affiliate/..." />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-600">API Key</Label>
                <Input value={formData.api_key || ''} onChange={(e) => setFormData(p => ({ ...p, api_key: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" type="password" />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">API Secret (postback)</Label>
                <Input value={formData.api_secret || ''} onChange={(e) => setFormData(p => ({ ...p, api_secret: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" type="password" placeholder="min. 16 znaków — X-Postback-Secret" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-600">Mnożnik netPunktów</Label>
                <Input type="number" step="0.1" min="0.1" value={formData.points_multiplier || 1} onChange={(e) => setFormData(p => ({ ...p, points_multiplier: parseFloat(e.target.value) }))} className="bg-slate-100 border-purple-200 text-slate-900" />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Domyślne netPunktów/akcję</Label>
                <Input type="number" min="1" value={formData.default_points_per_action || 100} onChange={(e) => setFormData(p => ({ ...p, default_points_per_action: parseInt(e.target.value) }))} className="bg-slate-100 border-purple-200 text-slate-900" />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Notatki</Label>
              <Input value={formData.admin_notes || ''} onChange={(e) => setFormData(p => ({ ...p, admin_notes: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" />
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowSettings(false)} className="flex-1 border-purple-200 text-slate-900 bg-transparent">Anuluj</Button>
              <Button type="submit" disabled={saveMutation.isPending} className="flex-1 bg-gradient-to-r from-purple-600 to-cyan-600">
                {saveMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}Zapisz
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Rule form dialog ─────────────────────────────────────── */}
      <Dialog open={showRuleForm} onOpenChange={setShowRuleForm}>
        <DialogContent className="sm:max-w-md bg-white border-purple-200 text-slate-900">
          <DialogHeader>
            <DialogTitle>{editingRule ? 'Edytuj regułę' : 'Nowa reguła netPunktów'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveRule} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label className="text-slate-600">Typ akcji</Label>
              <select
                value={ruleForm.action_type}
                onChange={(e) => {
                  const at = e.target.value;
                  const found = ACTION_TYPES.find(a => a.value === at);
                  setRuleForm(p => ({ ...p, action_type: at, action_label: found?.label || p.action_label }));
                }}
                className="w-full bg-slate-100 border border-purple-200 text-slate-900 rounded-md px-3 py-2 text-sm"
              >
                {ACTION_TYPES.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Link śledzący sklepu</Label>
              <Input value={ruleForm.offer_url || ''} onChange={(e) => setRuleForm(p => ({ ...p, offer_url: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" placeholder="https://.../{SUBID}" />
              <p className="text-xs text-slate-500">Wstaw {`{SUBID}`} w miejscu identyfikatora użytkownika.</p>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Etykieta (wyświetlana użytkownikowi)</Label>
              <Input value={ruleForm.action_label} onChange={(e) => setRuleForm(p => ({ ...p, action_label: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-600">netPunktów za akcję</Label>
                <Input type="number" min="1" value={ruleForm.points_awarded} onChange={(e) => setRuleForm(p => ({ ...p, points_awarded: parseInt(e.target.value) }))} className="bg-slate-100 border-purple-200 text-slate-900" required />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Min. kwota PLN</Label>
                <Input type="number" min="0" value={ruleForm.min_value_pln} onChange={(e) => setRuleForm(p => ({ ...p, min_value_pln: parseInt(e.target.value) }))} className="bg-slate-100 border-purple-200 text-slate-900" />
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowRuleForm(false)} className="flex-1 border-purple-200 text-slate-900 bg-transparent">Anuluj</Button>
              <Button type="submit" disabled={saveRuleMutation.isPending} className="flex-1 bg-gradient-to-r from-purple-600 to-cyan-600">
                {saveRuleMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}Zapisz
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
