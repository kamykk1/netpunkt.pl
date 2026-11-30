import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Building2, Save, Loader2, Trophy, Sparkles, X, Link2, Coins } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';

export default function AdminSponsoredTournaments() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    sponsor_name: '', sponsor_logo_url: '', sponsor_url: '', sponsor_prize_pool_pln: '0', is_sponsored: true,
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
    },
    onError: (e) => toast.error(e.message),
  });

  const openSponsor = (t) => {
    setEditing(t);
    setForm({
      sponsor_name: t.sponsor_name || '',
      sponsor_logo_url: t.sponsor_logo_url || '',
      sponsor_url: t.sponsor_url || '',
      sponsor_prize_pool_pln: t.sponsor_prize_pool_pln ? String(t.sponsor_prize_pool_pln) : '0',
      is_sponsored: t.is_sponsored ?? false,
    });
    setShowForm(true);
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

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="bg-slate-200/500 border-amber-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><Building2 className="w-4 h-4 text-amber-600" /><span className="text-slate-500 text-xs">Sponsorowane</span></div>
            <p className="text-amber-600 font-bold text-xl">{sponsoredCount}</p>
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
            <div className="flex items-center gap-2 mb-1"><Trophy className="w-4 h-4 text-purple-600" /><span className="text-slate-500 text-xs">Wszystkich turniejów</span></div>
            <p className="text-purple-600 font-bold text-xl">{tournaments.length}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-slate-200/500 border-amber-500/20">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
            <Sparkles className="w-5 h-5 text-amber-600" /> Sponsorowane turnieje
          </CardTitle>
          <CardDescription className="text-slate-500 text-sm mt-1">
            Przypisz sponsora do turnieju. Nazwa i logo sponsora wyświetlają się na karcie turnieju oraz stronie turniejów.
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

      {/* Sponsor dialog */}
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
    </div>
  );
}
