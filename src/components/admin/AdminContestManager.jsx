import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Ticket, Plus, Pencil, Trash2, Crown, Loader2, Users, Dices, Sparkles, Wand2, Copy, Gift, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? '';
const DRAW_URL = `${SUPABASE_URL}/functions/v1/draw-contest-winner`;

export default function AdminContestManager() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [drawing, setDrawing] = useState(null);
  const [determining, setDetermining] = useState(null);
  const [logins, setLogins] = useState([]);
  const [genLoading, setGenLoading] = useState(false);

  const [formData, setFormData] = useState({
    name: '', description: '', prize_text: '', prize_value_pln: 0,
    start_date: '', end_date: '', max_winners: 1, status: 'draft', contest_type: 'lottery',
  });

  const { data: contests = [], isLoading } = useQuery({
    queryKey: ['adminContests'],
    queryFn: async () => {
      const { data } = await supabase.from('contests').select('*').order('created_date', { ascending: false });
      return data ?? [];
    },
  });

  const { data: participants = [] } = useQuery({
    queryKey: ['adminContestParticipants'],
    queryFn: async () => {
      const { data } = await supabase
        .from('contest_participants')
        .select('*, user_profiles!inner(display_name), contests!inner(name)');
      return data ?? [];
    },
  });

  const { data: winners = [] } = useQuery({
    queryKey: ['adminContestWinners'],
    queryFn: async () => {
      const { data } = await supabase
        .from('contest_winners')
        .select('*, user_profiles!inner(display_name), contests!inner(name)');
      return data ?? [];
    },
  });

  const { data: leaderboard = [] } = useQuery({
    queryKey: ['loanLeaderboard'],
    queryFn: async () => {
      const { data, error } = await supabase.from('loan_leaderboard').select('*').limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const resetForm = () => {
    setFormData({ name: '', description: '', prize_text: '', prize_value_pln: 0, start_date: '', end_date: '', max_winners: 1, status: 'draft', contest_type: 'lottery' });
    setEditing(null);
  };

  const openCreate = () => { resetForm(); setShowForm(true); };

  const openEdit = (c) => {
    setEditing(c);
    setFormData({
      name: c.name || '', description: c.description || '',
      prize_text: c.prize_text || '', prize_value_pln: c.prize_value_pln || 0,
      start_date: c.start_date ? c.start_date.slice(0, 10) : '',
      end_date: c.end_date ? c.end_date.slice(0, 10) : '',
      max_winners: c.max_winners || 1, status: c.status || 'draft',
      contest_type: c.contest_type || 'lottery',
    });
    setShowForm(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...formData,
        prize_value_pln: Number(formData.prize_value_pln) || 0,
        max_winners: Number(formData.max_winners) || 1,
        start_date: formData.start_date ? new Date(formData.start_date).toISOString() : null,
        end_date: formData.end_date ? new Date(formData.end_date).toISOString() : null,
      };
      if (editing) {
        const { error } = await supabase.from('contests').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('contests').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminContests'] });
      toast.success(editing ? 'Konkurs zaktualizowany' : 'Konkurs utworzony');
      setShowForm(false); resetForm();
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from('contests').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminContests'] });
      toast.success('Konkurs usunięty');
    },
    onError: (e) => toast.error(e.message),
  });

  const drawWinner = async (contest) => {
    setDrawing(contest.id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { toast.error('Sesja wygasła. Zaloguj się ponownie.'); return; }
      const res = await fetch(DRAW_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ contest_id: contest.id }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result?.error || 'Losowanie nie powiodło się');
      toast.success(`Wylosowano zwycięzcę: ${result.winner?.display_name || 'Użytkownik'}`);
      queryClient.invalidateQueries({ queryKey: ['adminContestWinners'] });
      queryClient.invalidateQueries({ queryKey: ['adminContestParticipants'] });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setDrawing(null);
    }
  };

  const determineHighestLoanWinner = async (contest) => {
    setDetermining(contest.id);
    try {
      const { data, error } = await supabase.rpc('determine_highest_loan_winner', { p_contest_id: contest.id });
      if (error) throw error;
      if (!data || data.length === 0) {
        toast.error('Brak potwierdzonych pożyczek w okresie trwania konkursu.');
        return;
      }
      const winner = data[0];
      const { error: insertError } = await supabase.from('contest_winners').insert({
        contest_id: contest.id,
        user_id: winner.user_id,
        prize_text: contest.prize_text,
        drawn_at: new Date().toISOString(),
      });
      if (insertError) throw insertError;
      toast.success(`Zwycięzca: ${winner.display_name || winner.email} — ${new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' }).format(winner.highest_loan)}`);
      queryClient.invalidateQueries({ queryKey: ['adminContestWinners'] });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setDetermining(null);
    }
  };

  const generateLogins = async () => {
    setGenLoading(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/proxy-generate-random-login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.session?.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ count: 10 }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `Błąd ${res.status}`);
      setLogins(json.data ?? []);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setGenLoading(false);
    }
  };

  const statusColors = { draft: 'bg-slate-500/20 text-slate-600', active: 'bg-emerald-100 text-emerald-600', finished: 'bg-purple-100 text-purple-600' };
  const statusLabels = { draft: 'Szkic', active: 'Aktywny', finished: 'Zakończony' };
  const typeLabels = { lottery: 'Losowanie', highest_loan: 'Najwyższa pożyczka' };
  const typeIcons = { lottery: Dices, highest_loan: TrendingUp };

  return (
    <div className="space-y-6">
      {/* Username lottery tool */}
      <Card className="bg-slate-200/500 border-cyan-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
            <Wand2 className="w-5 h-5 text-cyan-600" /> Automat losujący login użytkownika
          </CardTitle>
          <CardDescription className="text-slate-500">
            Generuje losowe, wolne loginy (przydatne do tworzenia kont demo lub konkursów z nagrodami za nazwę).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={generateLogins} disabled={genLoading} className="bg-gradient-to-r from-cyan-600 to-blue-600 text-white mb-4">
            {genLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Dices className="w-4 h-4 mr-2" />}
            Wygeneruj 10 losowych loginów
          </Button>
          {logins.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {logins.map((l, i) => (
                <div key={i} className="flex items-center justify-between bg-slate-100/80 border border-cyan-200 rounded-lg px-3 py-2">
                  <span className="text-cyan-600 font-mono text-sm">{l.login ?? l}</span>
                  <button
                    onClick={() => { navigator.clipboard.writeText(l.login ?? l); toast.success('Skopiowano'); }}
                    className="text-slate-500 hover:text-slate-900"
                  ><Copy className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Contests management */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
                <Ticket className="w-5 h-5 text-amber-600" /> Konkursy z nagrodami
              </CardTitle>
              <CardDescription className="text-slate-500 text-sm mt-1">
                Użytkownicy ze statusem „zaakceptowano" od partnera są automatycznie dopisywani do aktywnego konkursu.
                Typ „Najwyższa pożyczka" wyłania zwycięzcę na podstawie najwyższej kwoty potwierdzonej pożyczki.
              </CardDescription>
            </div>
            <Button onClick={openCreate} className="bg-gradient-to-r from-purple-600 to-cyan-600 text-white">
              <Plus className="w-4 h-4 mr-1" /> Nowy konkurs
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-purple-600" /></div>
          ) : contests.length === 0 ? (
            <p className="text-slate-500 text-center py-8">Brak konkursów. Utwórz pierwszy konkurs!</p>
          ) : (
            <div className="space-y-3">
              {contests.map(c => {
                const cp = participants.filter(p => p.contest_id === c.id);
                const cw = winners.filter(w => w.contest_id === c.id);
                const TypeIcon = typeIcons[c.contest_type || 'lottery'] || Dices;
                const isHighestLoan = (c.contest_type || 'lottery') === 'highest_loan';
                return (
                  <div key={c.id} className="bg-slate-100/60 border border-slate-200 rounded-lg p-4">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-slate-900 font-bold">{c.name}</h3>
                          <Badge className={statusColors[c.status]}>{statusLabels[c.status]}</Badge>
                          <Badge className="bg-cyan-100 text-cyan-600">
                            <TypeIcon className="w-3 h-3 mr-1" />{typeLabels[c.contest_type || 'lottery']}
                          </Badge>
                        </div>
                        <p className="text-slate-500 text-sm mt-1">{c.description}</p>
                        <div className="flex items-center gap-4 mt-2 text-xs text-slate-500 flex-wrap">
                          <span className="flex items-center gap-1"><Crown className="w-3.5 h-3.5 text-amber-600" /> {c.prize_text}</span>
                          <span className="flex items-center gap-1"><Gift className="w-3.5 h-3.5 text-emerald-600" /> {Number(c.prize_value_pln || 0).toLocaleString()} zł</span>
                          {!isHighestLoan && <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5 text-cyan-600" /> {cp.length} uczestników</span>}
                          <span className="flex items-center gap-1"><Crown className="w-3.5 h-3.5 text-yellow-600" /> {cw.length}/{c.max_winners} losowań</span>
                        </div>
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        {c.status === 'active' && cw.length < c.max_winners && (
                          isHighestLoan ? (
                            <Button
                              size="sm"
                              onClick={() => determineHighestLoanWinner(c)}
                              disabled={determining === c.id || leaderboard.length === 0}
                              className="bg-gradient-to-r from-amber-500 to-yellow-600 text-black font-semibold"
                            >
                              {determining === c.id ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <TrendingUp className="w-3.5 h-3.5 mr-1" />}
              Wyłóż zwycięzcę
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              onClick={() => drawWinner(c)}
                              disabled={drawing === c.id || cp.length === 0}
                              className="bg-gradient-to-r from-amber-500 to-yellow-600 text-black font-semibold"
                            >
                              {drawing === c.id ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Dices className="w-3.5 h-3.5 mr-1" />}
                              Losuj zwycięzcę
                            </Button>
                          )
                        )}
                        <Button size="sm" variant="outline" onClick={() => openEdit(c)} className="border-purple-200 text-purple-600 bg-transparent">
                          <Pencil className="w-3 h-3" />
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => deleteMutation.mutate(c.id)} className="border-red-500/30 text-red-500 bg-transparent">
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>

                    {cw.length > 0 && (
                      <div className="mt-3 bg-yellow-500/5 border border-yellow-500/20 rounded-lg p-2">
                        <p className="text-yellow-300 text-xs font-semibold mb-1">Wylosowani zwycięzcy:</p>
                        {cw.map(w => (
                          <p key={w.id} className="text-slate-900 text-xs">
                            👑 {w.user_profiles?.display_name || 'Użytkownik'} — {w.prize_text} ({new Date(w.drawn_at).toLocaleDateString('pl-PL')})
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create/Edit dialog */}
      <Dialog open={showForm} onOpenChange={() => setShowForm(false)}>
        <DialogContent className="bg-white border-purple-200 max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-slate-900">{editing ? 'Edytuj konkurs' : 'Nowy konkurs'}</DialogTitle>
            <DialogDescription className="text-slate-500">
              Nagrody ustalasz tutaj. Uczestnicy dołączają automatycznie po potwierdzeniu wniosku partnerskiego.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 max-h-[60vh] overflow-y-auto">
            <div>
              <Label className="text-slate-600">Nazwa konkursu</Label>
              <Input value={formData.name} onChange={e => setFormData(p => ({ ...p, name: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" placeholder="np. Wielki Konkurs Kredytowy" />
            </div>
            <div>
              <Label className="text-slate-600">Opis</Label>
              <Textarea value={formData.description} onChange={e => setFormData(p => ({ ...p, description: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" placeholder="Krótki opis konkursu..." />
            </div>
            <div>
              <Label className="text-slate-600">Typ konkursu</Label>
              <select
                value={formData.contest_type}
                onChange={e => setFormData(p => ({ ...p, contest_type: e.target.value }))}
                className="w-full bg-slate-100 border border-purple-200 text-slate-900 rounded-md px-3 py-2 mt-1"
              >
                <option value="lottery">Losowanie (losowy zwycięzca z uczestników)</option>
                <option value="highest_loan">Najwyższa pożyczka (zwycięzca z najwyższą kwotą pożyczki)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-600">Nagroda (tekst)</Label>
                <Input value={formData.prize_text} onChange={e => setFormData(p => ({ ...p, prize_text: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" placeholder="np. iPhone 15 Pro" />
              </div>
              <div>
                <Label className="text-slate-600">Wartość (zł)</Label>
                <Input type="number" value={formData.prize_value_pln} onChange={e => setFormData(p => ({ ...p, prize_value_pln: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-600">Data rozpoczęcia</Label>
                <Input type="date" value={formData.start_date} onChange={e => setFormData(p => ({ ...p, start_date: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" />
              </div>
              <div>
                <Label className="text-slate-600">Data zakończenia</Label>
                <Input type="date" value={formData.end_date} onChange={e => setFormData(p => ({ ...p, end_date: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-600">Liczba zwycięzców</Label>
                <Input type="number" min="1" value={formData.max_winners} onChange={e => setFormData(p => ({ ...p, max_winners: e.target.value }))} className="bg-slate-100 border-purple-200 text-slate-900" />
              </div>
              <div>
                <Label className="text-slate-600">Status</Label>
                <select
                  value={formData.status}
                  onChange={e => setFormData(p => ({ ...p, status: e.target.value }))}
                  className="w-full bg-slate-100 border border-purple-200 text-slate-900 rounded-md px-3 py-2"
                >
                  <option value="draft">Szkic (niewidoczny)</option>
                  <option value="active">Aktywny (widoczny, auto-zapis)</option>
                  <option value="finished">Zakończony</option>
                </select>
              </div>
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowForm(false)} className="flex-1 border-slate-300 text-slate-900 bg-transparent">Anuluj</Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="flex-1 bg-gradient-to-r from-purple-600 to-cyan-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {editing ? 'Zapisz zmiany' : 'Utwórz konkurs'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
