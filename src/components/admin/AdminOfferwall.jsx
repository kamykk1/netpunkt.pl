import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ClipboardList, Plus, Pencil, Trash2, Loader2, Save, X,
  Network, Link2, Key, TrendingUp, BarChart3,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { AdminSwitch } from '@/components/admin/AdminToggle';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { OFFERWALL_PROVIDERS, DISPLAY_MODES, getProviderMeta } from '@/lib/offerwall/providers';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

const emptyNetwork = {
  name: '',
  slug: '',
  provider: 'custom',
  display_mode: 'new_tab',
  integration_config: {},
  api_key: '',
  api_secret: '',
  publisher_id: '',
  postback_secret: '',
  points_multiplier: '1.0',
  is_active: true,
  widget_url: '',
  description: '',
};

const emptyOffer = {
  network_id: '', external_offer_id: '', title: '', description: '',
  category: 'survey', payout_usd: '', points_reward: 0,
  countries: '', device_type: 'all', icon_url: '', offer_url: '',
  estimated_minutes: '', difficulty: 'easy', is_active: true,
};

export default function AdminOfferwall() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('networks');
  const [showNetworkForm, setShowNetworkForm] = useState(false);
  const [showOfferForm, setShowOfferForm] = useState(false);
  const [editingNet, setEditingNet] = useState(null);
  const [editingOffer, setEditingOffer] = useState(null);
  const [netForm, setNetForm] = useState(emptyNetwork);
  const [offerForm, setOfferForm] = useState(emptyOffer);

  const { data: networks = [], isLoading: netLoading } = useQuery({
    queryKey: ['offerwallNetworksAdmin'],
    queryFn: async () => {
      const { data, error } = await supabase.from('offerwall_networks').select('*').order('name');
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: offers = [], isLoading: offerLoading } = useQuery({
    queryKey: ['offerwallOffersAdmin'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('offerwall_offers')
        .select('*, offerwall_networks!inner(name)')
        .order('points_reward', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: completions = [] } = useQuery({
    queryKey: ['offerwallCompletionsAdmin'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('offerwall_completions')
        .select('*, user_profiles!inner(display_name)')
        .order('completed_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const saveNetMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...netForm,
        points_multiplier: Number(netForm.points_multiplier) || 1.0,
      };
      if (editingNet) {
        const { error } = await supabase.from('offerwall_networks').update(payload).eq('id', editingNet.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('offerwall_networks').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offerwallNetworksAdmin'] });
      queryClient.invalidateQueries({ queryKey: ['offerwallNetworks'] });
      toast.success(editingNet ? 'Sieć zaktualizowana' : 'Sieć dodana');
      setShowNetworkForm(false);
      setEditingNet(null);
      setNetForm(emptyNetwork);
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteNetMutation = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from('offerwall_networks').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offerwallNetworksAdmin'] });
      toast.success('Sieć usunięta');
    },
    onError: (e) => toast.error(e.message),
  });

  const saveOfferMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...offerForm,
        payout_usd: offerForm.payout_usd !== '' ? Number(offerForm.payout_usd) : null,
        points_reward: Number(offerForm.points_reward) || 0,
        estimated_minutes: offerForm.estimated_minutes !== '' ? Number(offerForm.estimated_minutes) : null,
        network_slug: networks.find(n => n.id === offerForm.network_id)?.slug || null,
      };
      if (editingOffer) {
        const { error } = await supabase.from('offerwall_offers').update(payload).eq('id', editingOffer.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('offerwall_offers').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offerwallOffersAdmin'] });
      queryClient.invalidateQueries({ queryKey: ['offerwallOffers'] });
      toast.success(editingOffer ? 'Oferta zaktualizowana' : 'Oferta dodana');
      setShowOfferForm(false);
      setEditingOffer(null);
      setOfferForm(emptyOffer);
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteOfferMutation = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from('offerwall_offers').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offerwallOffersAdmin'] });
      toast.success('Oferta usunięta');
    },
    onError: (e) => toast.error(e.message),
  });

  const openCreateNet = () => { setEditingNet(null); setNetForm(emptyNetwork); setShowNetworkForm(true); };
  const onProviderChange = (providerId) => {
    const meta = getProviderMeta(providerId);
    setNetForm((p) => ({
      ...p,
      provider: providerId,
      display_mode: meta?.defaultDisplayMode || p.display_mode,
      widget_url: p.widget_url || meta?.defaultWidgetUrl || '',
    }));
  };

  const openEditNet = (n) => {
    setEditingNet(n);
    setNetForm({
      name: n.name || '',
      slug: n.slug || '',
      provider: n.provider || 'custom',
      display_mode: n.display_mode || 'new_tab',
      integration_config: n.integration_config || {},
      api_key: n.api_key || '',
      api_secret: n.api_secret || '',
      publisher_id: n.publisher_id || '',
      postback_secret: n.postback_secret || '',
      points_multiplier: String(n.points_multiplier || '1.0'),
      is_active: n.is_active,
      widget_url: n.widget_url || '',
      description: n.description || '',
    });
    setShowNetworkForm(true);
  };

  const openCreateOffer = () => {
    setEditingOffer(null);
    setOfferForm({ ...emptyOffer, network_id: networks[0]?.id || '' });
    setShowOfferForm(true);
  };
  const openEditOffer = (o) => {
    setEditingOffer(o);
    setOfferForm({
      network_id: o.network_id || '', external_offer_id: o.external_offer_id || '',
      title: o.title || '', description: o.description || '', category: o.category || 'survey',
      payout_usd: o.payout_usd != null ? String(o.payout_usd) : '', points_reward: o.points_reward || 0,
      countries: o.countries || '', device_type: o.device_type || 'all', icon_url: o.icon_url || '',
      offer_url: o.offer_url || '', estimated_minutes: o.estimated_minutes != null ? String(o.estimated_minutes) : '',
      difficulty: o.difficulty || 'easy', is_active: o.is_active,
    });
    setShowOfferForm(true);
  };

  const totalPoints = completions.reduce((s, c) => s + Number(c.points_reward || 0), 0);
  const [postbackUrl, setPostbackUrl] = React.useState('');
  React.useEffect(() => {
    import('@/lib/functionsHttp')
      .then(({ getEdgeFunctionUrl }) => getEdgeFunctionUrl('/functions/v1/offerwall-postback'))
      .then(setPostbackUrl)
      .catch(() => setPostbackUrl(''));
  }, []);

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="bg-slate-200/500 border-emerald-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><Network className="w-4 h-4 text-emerald-600" /><span className="text-slate-500 text-xs">Sieci CPA</span></div>
            <p className="text-emerald-600 font-bold text-xl">{networks.filter(n => n.is_active).length}</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-200/500 border-cyan-200">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><ClipboardList className="w-4 h-4 text-cyan-600" /><span className="text-slate-500 text-xs">Oferty</span></div>
            <p className="text-cyan-600 font-bold text-xl">{offers.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-200/500 border-yellow-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><TrendingUp className="w-4 h-4 text-yellow-600" /><span className="text-slate-500 text-xs">netPunktów wypłacone</span></div>
            <p className="text-yellow-600 font-bold text-xl">{totalPoints.toLocaleString()}</p>
          </CardContent>
        </Card>
      </div>

      {/* Tab selector */}
      <div className="flex gap-2">
        <Button variant={tab === 'networks' ? 'default' : 'outline'} onClick={() => setTab('networks')}
          className={tab === 'networks' ? 'bg-emerald-600 text-slate-900' : 'border-slate-300 text-slate-500 bg-transparent'}>
          <Network className="w-4 h-4 mr-1" /> Sieci CPA
        </Button>
        <Button variant={tab === 'offers' ? 'default' : 'outline'} onClick={() => setTab('offers')}
          className={tab === 'offers' ? 'bg-emerald-600 text-slate-900' : 'border-slate-300 text-slate-500 bg-transparent'}>
          <ClipboardList className="w-4 h-4 mr-1" /> Oferty
        </Button>
        <Button variant={tab === 'completions' ? 'default' : 'outline'} onClick={() => setTab('completions')}
          className={tab === 'completions' ? 'bg-emerald-600 text-slate-900' : 'border-slate-300 text-slate-500 bg-transparent'}>
          <BarChart3 className="w-4 h-4 mr-1" /> Ukończenia
        </Button>
      </div>

      {/* Networks tab */}
      {tab === 'networks' && (
        <Card className="bg-slate-200/500 border-emerald-500/20">
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
                  <Network className="w-5 h-5 text-emerald-600" /> Sieci CPA
                </CardTitle>
                <CardDescription className="text-slate-500 text-sm mt-1">
                  Wybierz typ programu (provider), Publisher ID i postback. URL wejścia może używać {'{user_id}'}, {'{publisher_id}'}, {'{referral_code}'}.
                  Postback URL:
                </CardDescription>
                <code className="text-emerald-600 text-xs mt-1 block break-all bg-white/80 p-2 rounded">
                  {postbackUrl}?network=SLUG&secret=POSTBACK_SECRET&user_id=USER_ID&transaction_id=TXN&points=123
                </code>
              </div>
              <Button onClick={openCreateNet} className="bg-gradient-to-r from-emerald-600 to-cyan-600 text-white">
                <Plus className="w-4 h-4 mr-1" /> Nowa sieć
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {netLoading ? (
              <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
            ) : networks.length === 0 ? (
              <p className="text-slate-500 text-center py-8">Brak sieci. Dodaj pierwszą sieć CPA!</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-emerald-500/20">
                      <TableHead className="text-slate-500">Nazwa</TableHead>
                      <TableHead className="text-slate-500">Program</TableHead>
                      <TableHead className="text-slate-500">Slug</TableHead>
                      <TableHead className="text-slate-500">Mnożnik</TableHead>
                      <TableHead className="text-slate-500">Widget</TableHead>
                      <TableHead className="text-slate-500">Status</TableHead>
                      <TableHead className="text-slate-500">Akcje</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {networks.map(n => (
                      <TableRow key={n.id} className="border-emerald-500/10">
                        <TableCell className="text-slate-900 font-medium">{n.name}</TableCell>
                        <TableCell className="text-slate-600 text-xs">{getProviderMeta(n.provider)?.label || n.provider}</TableCell>
                        <TableCell className="text-slate-600 font-mono text-xs">{n.slug}</TableCell>
                        <TableCell className="text-emerald-600">{n.points_multiplier}x</TableCell>
                        <TableCell className="text-slate-600">{n.widget_url ? <Link2 className="w-4 h-4 text-cyan-600" /> : '—'}</TableCell>
                        <TableCell><Badge className={n.is_active ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-500/20 text-slate-500'}>{n.is_active ? 'Aktywna' : 'Wyłączona'}</Badge></TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button size="sm" variant="outline" onClick={() => openEditNet(n)} className="border-emerald-500/30 text-emerald-600 bg-transparent h-8 w-8 p-0"><Pencil className="w-3.5 h-3.5" /></Button>
                            <Button size="sm" variant="outline" onClick={() => deleteNetMutation.mutate(n.id)} className="border-red-500/30 text-red-500 bg-transparent h-8 w-8 p-0"><Trash2 className="w-3.5 h-3.5" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Offers tab */}
      {tab === 'offers' && (
        <Card className="bg-slate-200/500 border-cyan-200">
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
                  <ClipboardList className="w-5 h-5 text-cyan-600" /> Oferty offerwall
                </CardTitle>
                <CardDescription className="text-slate-500 text-sm mt-1">
                  Dodaj oferty ręcznie lub zsynchronizuj z sieci CPA.
                </CardDescription>
              </div>
              <Button onClick={openCreateOffer} className="bg-gradient-to-r from-cyan-600 to-emerald-600 text-white">
                <Plus className="w-4 h-4 mr-1" /> Nowa oferta
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {offerLoading ? (
              <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-cyan-600" /></div>
            ) : offers.length === 0 ? (
              <p className="text-slate-500 text-center py-8">Brak ofert. Dodaj pierwszą ofertę!</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-cyan-200">
                      <TableHead className="text-slate-500">Tytuł</TableHead>
                      <TableHead className="text-slate-500">Sieć</TableHead>
                      <TableHead className="text-slate-500">Kategoria</TableHead>
                      <TableHead className="text-slate-500">netPunktów</TableHead>
                      <TableHead className="text-slate-500">Status</TableHead>
                      <TableHead className="text-slate-500">Akcje</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {offers.map(o => (
                      <TableRow key={o.id} className="border-cyan-500/10">
                        <TableCell className="text-slate-900 font-medium text-sm max-w-xs truncate">{o.title}</TableCell>
                        <TableCell className="text-slate-600 text-xs">{o.offerwall_networks?.name || '—'}</TableCell>
                        <TableCell className="text-slate-600 text-xs">{o.category || '—'}</TableCell>
                        <TableCell className="text-yellow-600 font-bold">{o.points_reward}</TableCell>
                        <TableCell><Badge className={o.is_active ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-500/20 text-slate-500'}>{o.is_active ? 'Aktywna' : 'Wyłączona'}</Badge></TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button size="sm" variant="outline" onClick={() => openEditOffer(o)} className="border-cyan-200 text-cyan-600 bg-transparent h-8 w-8 p-0"><Pencil className="w-3.5 h-3.5" /></Button>
                            <Button size="sm" variant="outline" onClick={() => deleteOfferMutation.mutate(o.id)} className="border-red-500/30 text-red-500 bg-transparent h-8 w-8 p-0"><Trash2 className="w-3.5 h-3.5" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Completions tab */}
      {tab === 'completions' && (
        <Card className="bg-slate-200/500 border-yellow-500/20">
          <CardHeader>
            <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
              <BarChart3 className="w-5 h-5 text-yellow-600" /> Ostatnie ukończenia
            </CardTitle>
          </CardHeader>
          <CardContent>
            {completions.length === 0 ? (
              <p className="text-slate-500 text-center py-8">Brak ukończeń ofert.</p>
            ) : (
              <div className="space-y-2">
                {completions.map(c => (
                  <div key={c.id} className="flex items-center gap-3 p-3 bg-slate-100/60 border border-slate-200 rounded-lg">
                    <div className="flex-1 min-w-0">
                      <p className="text-slate-900 text-sm font-medium truncate">{c.title || c.network_slug || 'Oferta'}</p>
                      <p className="text-slate-500 text-xs">
                        {c.user_profiles?.display_name || 'Użytkownik'} · {new Date(c.completed_at).toLocaleDateString('pl-PL')}
                      </p>
                    </div>
                    <Badge className={c.status === 'awarded' ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}>
                      {c.status === 'awarded' ? 'Naliczone' : 'Oczekuje'}
                    </Badge>
                    <span className="text-yellow-600 font-bold text-sm">+{c.points_reward}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Network dialog */}
      <Dialog open={showNetworkForm} onOpenChange={() => setShowNetworkForm(false)}>
        <DialogContent className="bg-white border-emerald-500/30 max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-slate-900">{editingNet ? 'Edytuj sieć CPA' : 'Nowa sieć CPA'}</DialogTitle>
            <DialogDescription className="text-slate-500">Skonfiguruj integrację z siecią CPA.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-slate-600">Nazwa</Label><Input value={netForm.name} onChange={e => setNetForm(p => ({ ...p, name: e.target.value }))} className="bg-slate-100 border-emerald-500/30 text-slate-900" placeholder="CPX Research" /></div>
              <div><Label className="text-slate-600">Slug (unikalny)</Label><Input value={netForm.slug} onChange={e => setNetForm(p => ({ ...p, slug: e.target.value.toLowerCase() }))} className="bg-slate-100 border-emerald-500/30 text-slate-900 font-mono" placeholder="cpx_research" disabled={!!editingNet} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-600">Typ programu</Label>
                <select
                  value={netForm.provider}
                  onChange={(e) => onProviderChange(e.target.value)}
                  className="w-full mt-1 bg-slate-100 border border-emerald-500/30 text-slate-900 rounded-md px-3 py-2 text-sm"
                >
                  {OFFERWALL_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">{getProviderMeta(netForm.provider)?.description}</p>
              </div>
              <div>
                <Label className="text-slate-600">Tryb wyświetlania</Label>
                <select
                  value={netForm.display_mode}
                  onChange={(e) => setNetForm((p) => ({ ...p, display_mode: e.target.value }))}
                  className="w-full mt-1 bg-slate-100 border border-emerald-500/30 text-slate-900 rounded-md px-3 py-2 text-sm"
                >
                  {DISPLAY_MODES.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
              Postback: {getProviderMeta(netForm.provider)?.postbackHint}. Sekret min. 16 znaków w polu poniżej.
            </p>
            <div><Label className="text-slate-600">Opis</Label><Input value={netForm.description} onChange={e => setNetForm(p => ({ ...p, description: e.target.value }))} className="bg-slate-100 border-emerald-500/30 text-slate-900" placeholder="Ankiety i oferty CPA" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-slate-600">Publisher ID</Label><Input value={netForm.publisher_id} onChange={e => setNetForm(p => ({ ...p, publisher_id: e.target.value }))} className="bg-slate-100 border-emerald-500/30 text-slate-900" /></div>
              <div><Label className="text-slate-600">Mnożnik netPunktów</Label><Input type="number" step="0.1" value={netForm.points_multiplier} onChange={e => setNetForm(p => ({ ...p, points_multiplier: e.target.value }))} className="bg-slate-100 border-emerald-500/30 text-slate-900" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-slate-600"><Key className="w-3 h-3 inline mr-1" />API Key</Label><Input value={netForm.api_key} onChange={e => setNetForm(p => ({ ...p, api_key: e.target.value }))} className="bg-slate-100 border-emerald-500/30 text-slate-900 font-mono text-xs" /></div>
              <div><Label className="text-slate-600"><Key className="w-3 h-3 inline mr-1" />API Secret</Label><Input value={netForm.api_secret} onChange={e => setNetForm(p => ({ ...p, api_secret: e.target.value }))} className="bg-slate-100 border-emerald-500/30 text-slate-900 font-mono text-xs" /></div>
            </div>
            <div><Label className="text-slate-600"><Key className="w-3 h-3 inline mr-1" />Postback Secret (współdzielony)</Label><Input value={netForm.postback_secret} onChange={e => setNetForm(p => ({ ...p, postback_secret: e.target.value }))} className="bg-slate-100 border-emerald-500/30 text-slate-900 font-mono text-xs" placeholder="losowy ciąg znaków" /></div>
            <div>
              <Label className="text-slate-600"><Link2 className="w-3 h-3 inline mr-1" />URL wejścia (opcjonalnie nadpisuje szablon)</Label>
              <Input value={netForm.widget_url} onChange={e => setNetForm(p => ({ ...p, widget_url: e.target.value }))} className="bg-slate-100 border-emerald-500/30 text-slate-900 text-xs font-mono" placeholder="{publisher_id} {user_id} …" />
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-100/80">
              <Label className="text-slate-600">Aktywna</Label>
              <AdminSwitch checked={netForm.is_active} onCheckedChange={v => setNetForm(p => ({ ...p, is_active: v }))} />
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowNetworkForm(false)} className="flex-1 border-slate-300 text-slate-900 bg-transparent"><X className="w-4 h-4 mr-1" /> Anuluj</Button>
            <Button onClick={() => saveNetMutation.mutate()} disabled={saveNetMutation.isPending} className="flex-1 bg-gradient-to-r from-emerald-600 to-cyan-600">
              {saveNetMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}{editingNet ? 'Zapisz' : 'Utwórz'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Offer dialog */}
      <Dialog open={showOfferForm} onOpenChange={() => setShowOfferForm(false)}>
        <DialogContent className="bg-white border-cyan-200 max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-slate-900">{editingOffer ? 'Edytuj ofertę' : 'Nowa oferta'}</DialogTitle>
            <DialogDescription className="text-slate-500">Dodaj ofertę do offerwall.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div><Label className="text-slate-600">Sieć CPA</Label>
              <select value={offerForm.network_id} onChange={e => setOfferForm(p => ({ ...p, network_id: e.target.value }))} className="w-full bg-slate-100 border border-cyan-200 text-slate-900 rounded-md px-3 py-2 mt-1">
                <option value="">— wybierz —</option>
                {networks.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
              </select>
            </div>
            <div><Label className="text-slate-600">Tytuł</Label><Input value={offerForm.title} onChange={e => setOfferForm(p => ({ ...p, title: e.target.value }))} className="bg-slate-100 border-cyan-200 text-slate-900" placeholder="Ankieta o konsumpcji" /></div>
            <div><Label className="text-slate-600">Opis</Label><Textarea value={offerForm.description} onChange={e => setOfferForm(p => ({ ...p, description: e.target.value }))} className="bg-slate-100 border-cyan-200 text-slate-900" rows={2} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-slate-600">Kategoria</Label>
                <select value={offerForm.category} onChange={e => setOfferForm(p => ({ ...p, category: e.target.value }))} className="w-full bg-slate-100 border border-cyan-200 text-slate-900 rounded-md px-3 py-2">
                  {['survey','app','game','signup','purchase','video','other'].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div><Label className="text-slate-600">Trudność</Label>
                <select value={offerForm.difficulty} onChange={e => setOfferForm(p => ({ ...p, difficulty: e.target.value }))} className="w-full bg-slate-100 border border-cyan-200 text-slate-900 rounded-md px-3 py-2">
                  <option value="easy">Łatwe</option><option value="medium">Średnie</option><option value="hard">Trudne</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><Label className="text-slate-600">netPunktów</Label><Input type="number" value={offerForm.points_reward} onChange={e => setOfferForm(p => ({ ...p, points_reward: e.target.value }))} className="bg-slate-100 border-cyan-200 text-slate-900" /></div>
              <div><Label className="text-slate-600">Payout (USD)</Label><Input type="number" step="0.01" value={offerForm.payout_usd} onChange={e => setOfferForm(p => ({ ...p, payout_usd: e.target.value }))} className="bg-slate-100 border-cyan-200 text-slate-900" /></div>
              <div><Label className="text-slate-600">Minuty</Label><Input type="number" value={offerForm.estimated_minutes} onChange={e => setOfferForm(p => ({ ...p, estimated_minutes: e.target.value }))} className="bg-slate-100 border-cyan-200 text-slate-900" /></div>
            </div>
            <div><Label className="text-slate-600">URL oferty</Label><Input value={offerForm.offer_url} onChange={e => setOfferForm(p => ({ ...p, offer_url: e.target.value }))} className="bg-slate-100 border-cyan-200 text-slate-900 text-xs" placeholder="https://..." /></div>
            <div><Label className="text-slate-600">URL ikony</Label><Input value={offerForm.icon_url} onChange={e => setOfferForm(p => ({ ...p, icon_url: e.target.value }))} className="bg-slate-100 border-cyan-200 text-slate-900 text-xs" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-slate-600">External Offer ID</Label><Input value={offerForm.external_offer_id} onChange={e => setOfferForm(p => ({ ...p, external_offer_id: e.target.value }))} className="bg-slate-100 border-cyan-200 text-slate-900 font-mono text-xs" /></div>
              <div><Label className="text-slate-600">Kraje</Label><Input value={offerForm.countries} onChange={e => setOfferForm(p => ({ ...p, countries: e.target.value }))} className="bg-slate-100 border-cyan-200 text-slate-900" placeholder="PL,DE,UK" /></div>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-100/80">
              <Label className="text-slate-600">Aktywna</Label>
              <AdminSwitch checked={offerForm.is_active} onCheckedChange={v => setOfferForm(p => ({ ...p, is_active: v }))} />
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowOfferForm(false)} className="flex-1 border-slate-300 text-slate-900 bg-transparent"><X className="w-4 h-4 mr-1" /> Anuluj</Button>
            <Button onClick={() => saveOfferMutation.mutate()} disabled={saveOfferMutation.isPending} className="flex-1 bg-gradient-to-r from-cyan-600 to-emerald-600">
              {saveOfferMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}{editingOffer ? 'Zapisz' : 'Utwórz'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
