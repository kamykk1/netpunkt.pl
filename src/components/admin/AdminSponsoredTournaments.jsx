import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Building2, Save, Loader2, Trophy, Sparkles, X, Link2, Coins, Plus, Pencil, Trash2,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';

const EMPTY_SPONSOR = {
  name: '',
  logo_url: '',
  website_url: '',
  default_prize_pool_pln: '0',
  notes: '',
  is_active: true,
  sort_order: '0',
};

export default function AdminSponsoredTournaments() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    sponsor_name: '', sponsor_logo_url: '', sponsor_url: '', sponsor_prize_pool_pln: '0', is_sponsored: true,
  });
  const [pickedSponsorId, setPickedSponsorId] = useState('');

  const [sponsorDialogOpen, setSponsorDialogOpen] = useState(false);
  const [editingSponsor, setEditingSponsor] = useState(null);
  const [sponsorForm, setSponsorForm] = useState(EMPTY_SPONSOR);

  const { data: sponsors = [], isLoading: sponsorsLoading, error: sponsorsError } = useQuery({
    queryKey: ['tournamentSponsors'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tournament_sponsors')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    retry: false,
  });

  const { data: tournaments = [], isLoading } = useQuery({
    queryKey: ['adminTournamentsSponsor'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tournaments')
        .select('id, name, status, sponsor_name, sponsor_logo_url, sponsor_url, sponsor_prize_pool_pln, is_sponsored, game_type, prize_pool, current_participants, max_participants')
        .order('created_date', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        sponsor_name: form.sponsor_name || null,
        sponsor_logo_url: form.sponsor_logo_url || null,
        sponsor_url: form.sponsor_url || null,
        sponsor_prize_pool_pln: Number(form.sponsor_prize_pool_pln) || 0,
        is_sponsored: form.is_sponsored,
      };
      const { error } = await supabase.from('tournaments').update(payload).eq('id', editing.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminTournamentsSponsor'] });
      queryClient.invalidateQueries({ queryKey: ['tournaments'] });
      toast.success('Sponsoring turnieju zapisany');
      setShowForm(false);
      setEditing(null);
      setPickedSponsorId('');
    },
    onError: (e) => toast.error(e.message),
  });

  const saveSponsorMutation = useMutation({
    mutationFn: async () => {
      const name = sponsorForm.name.trim();
      if (!name) throw new Error('Podaj nazwę sponsora.');
      const payload = {
        name,
        logo_url: sponsorForm.logo_url.trim() || null,
        website_url: sponsorForm.website_url.trim() || null,
        default_prize_pool_pln: Number(sponsorForm.default_prize_pool_pln) || 0,
        notes: sponsorForm.notes.trim() || null,
        is_active: sponsorForm.is_active,
        sort_order: Number(sponsorForm.sort_order) || 0,
        updated_at: new Date().toISOString(),
      };
      if (editingSponsor?.id) {
        const { error } = await supabase.from('tournament_sponsors').update(payload).eq('id', editingSponsor.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('tournament_sponsors').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tournamentSponsors'] });
      toast.success(editingSponsor ? 'Sponsor zaktualizowany' : 'Sponsor dodany');
      setSponsorDialogOpen(false);
      setEditingSponsor(null);
      setSponsorForm(EMPTY_SPONSOR);
    },
    onError: (e) => toast.error(e.message),
  });

  const openSponsor = (t) => {
    setEditing(t);
    setPickedSponsorId('');
    setForm({
      sponsor_name: t.sponsor_name || '',
      sponsor_logo_url: t.sponsor_logo_url || '',
      sponsor_url: t.sponsor_url || '',
      sponsor_prize_pool_pln: t.sponsor_prize_pool_pln ? String(t.sponsor_prize_pool_pln) : '0',
      is_sponsored: t.is_sponsored ?? false,
    });
    setShowForm(true);
  };

  const applyCatalogSponsor = (sponsorId) => {
    setPickedSponsorId(sponsorId);
    if (!sponsorId || sponsorId === '__none__') return;
    const s = sponsors.find((x) => x.id === sponsorId);
    if (!s) return;
    setForm((p) => ({
      ...p,
      sponsor_name: s.name || '',
      sponsor_logo_url: s.logo_url || '',
      sponsor_url: s.website_url || '',
      sponsor_prize_pool_pln: s.default_prize_pool_pln != null ? String(s.default_prize_pool_pln) : p.sponsor_prize_pool_pln,
      is_sponsored: true,
    }));
  };

  const openSponsorEditor = (s = null) => {
    setEditingSponsor(s);
    setSponsorForm(s ? {
      name: s.name || '',
      logo_url: s.logo_url || '',
      website_url: s.website_url || '',
      default_prize_pool_pln: s.default_prize_pool_pln != null ? String(s.default_prize_pool_pln) : '0',
      notes: s.notes || '',
      is_active: s.is_active ?? true,
      sort_order: s.sort_order != null ? String(s.sort_order) : '0',
    } : EMPTY_SPONSOR);
    setSponsorDialogOpen(true);
  };

  const deleteSponsor = async (s) => {
    if (!window.confirm(`Usunąć sponsora „${s.name}”?`)) return;
    const { error } = await supabase.from('tournament_sponsors').delete().eq('id', s.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    queryClient.invalidateQueries({ queryKey: ['tournamentSponsors'] });
    toast.success('Sponsor usunięty');
  };

  const removeSponsor = async (t) => {
    const { error } = await supabase.from('tournaments').update({
      sponsor_name: null, sponsor_logo_url: null, sponsor_url: null,
      sponsor_prize_pool_pln: 0, is_sponsored: false,
    }).eq('id', t.id);
    if (error) { toast.error(error.message); return; }
    queryClient.invalidateQueries({ queryKey: ['adminTournamentsSponsor'] });
    queryClient.invalidateQueries({ queryKey: ['tournaments'] });
    toast.success('Sponsoring usunięty');
  };

  const sponsoredCount = tournaments.filter(t => t.is_sponsored).length;
  const totalSponsorPrize = tournaments.reduce((s, t) => s + Number(t.sponsor_prize_pool_pln || 0), 0);
  const activeSponsors = sponsors.filter((s) => s.is_active);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="bg-slate-200/500 border-amber-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><Building2 className="w-4 h-4 text-amber-600" /><span className="text-slate-500 text-xs">Sponsorowane</span></div>
            <p className="text-amber-600 font-bold text-xl">{sponsoredCount}</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-200/500 border-cyan-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><Building2 className="w-4 h-4 text-cyan-600" /><span className="text-slate-500 text-xs">Sponsorzy w bazie</span></div>
            <p className="text-cyan-700 font-bold text-xl">{activeSponsors.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-200/500 border-yellow-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><Coins className="w-4 h-4 text-yellow-600" /><span className="text-slate-500 text-xs">Pula sponsorska</span></div>
            <p className="text-yellow-600 font-bold text-xl">{totalSponsorPrize.toLocaleString('pl-PL')} zł</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-200/500 border-purple-200">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><Trophy className="w-4 h-4 text-purple-600" /><span className="text-slate-500 text-xs">Turnieje</span></div>
            <p className="text-purple-600 font-bold text-xl">{tournaments.length}</p>
          </CardContent>
        </Card>
      </div>

      {sponsorsError && (
        <Card className="border-amber-300 bg-amber-50">
          <CardContent className="p-4 text-sm text-amber-950">
            <p className="font-medium">Baza sponsorów niedostępna w bazie danych.</p>
            <p className="mt-1 text-xs">
              Po wdrożeniu PR #25 uruchom na VPS:{' '}
              <code className="bg-white/80 px-1 rounded">sudo bash /opt/netpunkt-src/deploy/update-vps.sh</code>
              {' '}(migracja <code>tournament_sponsors</code>). Odśwież panel (Ctrl+F5).
            </p>
            <p className="mt-1 text-xs opacity-80">{sponsorsError.message}</p>
          </CardContent>
        </Card>
      )}

      <Card className="bg-slate-200/500 border-cyan-500/25">
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
              <Building2 className="w-5 h-5 text-cyan-600" /> Baza sponsorów
            </CardTitle>
            <CardDescription className="text-slate-500 text-sm mt-1">
              Dodaj sponsorów raz — potem przypisuj ich do turniejów z listy. Dane możesz też nadpisać przy konkretnym turnieju.
            </CardDescription>
          </div>
          <Button onClick={() => openSponsorEditor(null)} className="bg-cyan-600 hover:bg-cyan-700 text-white shrink-0">
            <Plus className="w-4 h-4 mr-2" /> Dodaj sponsora
          </Button>
        </CardHeader>
        <CardContent>
          {sponsorsLoading ? (
            <div className="flex justify-center py-6"><Loader2 className="w-6 h-6 animate-spin text-cyan-600" /></div>
          ) : sponsors.length === 0 ? (
            <p className="text-slate-500 text-center py-6 text-sm">Brak sponsorów — kliknij „Dodaj sponsora”, aby utworzyć pierwszego.</p>
          ) : (
            <div className="space-y-2">
              {sponsors.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center gap-3 p-3 rounded-lg border bg-white/80 border-slate-200">
                  {s.logo_url ? (
                    <img src={s.logo_url} alt="" className="w-10 h-10 rounded object-contain border border-slate-100 bg-white" />
                  ) : (
                    <div className="w-10 h-10 rounded bg-amber-100 flex items-center justify-center text-amber-700 font-bold">{s.name?.charAt(0) || '?'}</div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-slate-900 text-sm">{s.name}</p>
                      {!s.is_active && <Badge variant="outline" className="text-xs">Wyłączony</Badge>}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {s.website_url || '—'}
                      {Number(s.default_prize_pool_pln) > 0 && ` · domyślnie ${Number(s.default_prize_pool_pln).toLocaleString('pl-PL')} zł`}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openSponsorEditor(s)} className="border-slate-300">
                    <Pencil className="w-3.5 h-3.5 mr-1" /> Edytuj
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => deleteSponsor(s)} className="border-red-300 text-red-600 h-8 w-8 p-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-slate-200/500 border-amber-500/20">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
            <Sparkles className="w-5 h-5 text-amber-600" /> Przypisanie do turniejów
          </CardTitle>
          <CardDescription className="text-slate-500 text-sm mt-1">
            Wybierz turniej i przypisz sponsora z bazy lub wpisz dane ręcznie.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-amber-600" /></div>
          ) : tournaments.length === 0 ? (
            <p className="text-slate-500 text-center py-8">Brak turniejów.</p>
          ) : (
            <div className="space-y-2">
              {tournaments.map(t => (
                <div key={t.id} className={`flex items-center gap-3 p-3 rounded-lg border ${t.is_sponsored ? 'bg-amber-500/5 border-amber-500/30' : 'bg-slate-100/60 border-slate-200'}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-slate-900 font-medium text-sm truncate">{t.name}</p>
                      {t.is_sponsored && <Badge className="bg-amber-100 text-amber-600 text-xs"><Sparkles className="w-2.5 h-2.5 mr-0.5" /> Sponsorowany</Badge>}
                    </div>
                    <p className="text-slate-500 text-xs mt-0.5">
                      {t.game_type || 'gra'} · {t.current_participants}/{t.max_participants} graczy
                      {t.sponsor_name && ` · Sponsor: ${t.sponsor_name}`}
                      {Number(t.sponsor_prize_pool_pln) > 0 && ` · ${Number(t.sponsor_prize_pool_pln).toLocaleString('pl-PL')} zł`}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openSponsor(t)} className="border-amber-500/30 text-amber-600 bg-transparent">
                    <Building2 className="w-3.5 h-3.5 mr-1" /> {t.is_sponsored ? 'Edytuj' : 'Sponsoruj'}
                  </Button>
                  {t.is_sponsored && (
                    <Button size="sm" variant="outline" onClick={() => removeSponsor(t)} className="border-red-500/30 text-red-500 bg-transparent h-8 w-8 p-0">
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={showForm} onOpenChange={() => setShowForm(false)}>
        <DialogContent className="bg-white border-amber-500/30 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-amber-600" /> Sponsoring turnieju
            </DialogTitle>
            <DialogDescription className="text-slate-500">
              {editing?.name}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-slate-600">Sponsor z bazy</Label>
              <Select value={pickedSponsorId || '__none__'} onValueChange={applyCatalogSponsor}>
                <SelectTrigger className="bg-slate-100 border-amber-500/30">
                  <SelectValue placeholder="Wybierz sponsora…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Wpisz ręcznie —</SelectItem>
                  {activeSponsors.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-slate-600">Nazwa sponsora</Label>
              <Input value={form.sponsor_name} onChange={e => setForm(p => ({ ...p, sponsor_name: e.target.value }))} className="bg-slate-100 border-amber-500/30 text-slate-900" placeholder="np. Bank XYZ" />
            </div>
            <div>
              <Label className="text-slate-600">URL logo sponsora</Label>
              <Input value={form.sponsor_logo_url} onChange={e => setForm(p => ({ ...p, sponsor_logo_url: e.target.value }))} className="bg-slate-100 border-amber-500/30 text-slate-900 text-xs" placeholder="https://..." />
            </div>
            <div>
              <Label className="text-slate-600"><Link2 className="w-3 h-3 inline mr-1" />URL strony sponsora</Label>
              <Input value={form.sponsor_url} onChange={e => setForm(p => ({ ...p, sponsor_url: e.target.value }))} className="bg-slate-100 border-amber-500/30 text-slate-900 text-xs" placeholder="https://..." />
            </div>
            <div>
              <Label className="text-slate-600">Pula nagród sponsora (zł)</Label>
              <Input type="number" value={form.sponsor_prize_pool_pln} onChange={e => setForm(p => ({ ...p, sponsor_prize_pool_pln: e.target.value }))} className="bg-slate-100 border-amber-500/30 text-slate-900" />
              <p className="text-slate-500 text-xs mt-1">Sponsoruje nagrody rzeczowe lub pieniężne dla zwycięzców.</p>
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowForm(false)} className="flex-1 border-slate-300 text-slate-900 bg-transparent"><X className="w-4 h-4 mr-1" /> Anuluj</Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="flex-1 bg-gradient-to-r from-amber-500 to-yellow-600 text-black font-semibold">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />} Zapisz
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={sponsorDialogOpen} onOpenChange={setSponsorDialogOpen}>
        <DialogContent className="bg-white border-cyan-500/30 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-cyan-600" />
              {editingSponsor ? 'Edytuj sponsora' : 'Nowy sponsor'}
            </DialogTitle>
            <DialogDescription className="text-slate-500">
              Dane będą dostępne przy przypisywaniu do turniejów.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-slate-600">Nazwa *</Label>
              <Input value={sponsorForm.name} onChange={(e) => setSponsorForm((p) => ({ ...p, name: e.target.value }))} className="bg-slate-100 border-cyan-500/30" />
            </div>
            <div>
              <Label className="text-slate-600">Logo (URL)</Label>
              <Input value={sponsorForm.logo_url} onChange={(e) => setSponsorForm((p) => ({ ...p, logo_url: e.target.value }))} className="bg-slate-100 border-cyan-500/30 text-xs" placeholder="https://..." />
            </div>
            <div>
              <Label className="text-slate-600">Strona www</Label>
              <Input value={sponsorForm.website_url} onChange={(e) => setSponsorForm((p) => ({ ...p, website_url: e.target.value }))} className="bg-slate-100 border-cyan-500/30 text-xs" />
            </div>
            <div>
              <Label className="text-slate-600">Domyślna pula nagród (zł)</Label>
              <Input type="number" value={sponsorForm.default_prize_pool_pln} onChange={(e) => setSponsorForm((p) => ({ ...p, default_prize_pool_pln: e.target.value }))} className="bg-slate-100 border-cyan-500/30" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-600">Kolejność</Label>
                <Input type="number" value={sponsorForm.sort_order} onChange={(e) => setSponsorForm((p) => ({ ...p, sort_order: e.target.value }))} className="bg-slate-100 border-cyan-500/30" />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={sponsorForm.is_active} onChange={(e) => setSponsorForm((p) => ({ ...p, is_active: e.target.checked }))} />
                  Aktywny w bazie
                </label>
              </div>
            </div>
            <div>
              <Label className="text-slate-600">Notatki (wewnętrzne)</Label>
              <Textarea value={sponsorForm.notes} onChange={(e) => setSponsorForm((p) => ({ ...p, notes: e.target.value }))} className="bg-slate-100 border-cyan-500/30 min-h-[72px]" />
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={() => setSponsorDialogOpen(false)} className="flex-1">Anuluj</Button>
            <Button onClick={() => saveSponsorMutation.mutate()} disabled={saveSponsorMutation.isPending} className="flex-1 bg-cyan-600 hover:bg-cyan-700 text-white">
              {saveSponsorMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Zapisz sponsora
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}