import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { 
  User, Mail, Phone, MapPin, Building2, Globe, CreditCard, 
  Users, LogOut, Camera, Smile, Save, Crown, Coins, Trophy, 
  Gamepad2, Hash, FileText, Bell, History, Image, TrendingUp
} from 'lucide-react';
import { toast } from 'sonner';
import AvatarPicker from '@/components/profile/AvatarPicker.jsx';
import InventoryPanel from '@/components/profile/InventoryPanel.jsx';
import AchievementsPanel from '@/components/achievements/AchievementsPanel.jsx';
import GameStatsSection from '@/components/games/GameStatsSection.jsx';
import EloHistoryChart from '@/components/games/EloHistoryChart.jsx';
import FriendsPanel from '@/components/games/FriendsPanel.jsx';
import MultiplayerLeaderboard from '@/components/games/MultiplayerLeaderboard.jsx';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { format } from 'date-fns';
import { validatePersonalData, pickPersonalData, PHONE_HINT } from '@/lib/personal-data';

const PROFILE_TAB_IDS = new Set([
  'data', 'avatar', 'inventory', 'company', 'history', 'stats', 'elo', 'friends', 'notif', 'achievements', 'quick',
]);

function profileTabFromHash() {
  const id = window.location.hash.replace(/^#/, '');
  return PROFILE_TAB_IDS.has(id) ? id : 'data';
}

export default function Profile() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [notifForm, setNotifForm] = useState({});
  const [activeTab, setActiveTab] = useState(profileTabFromHash);

  const { data: user, isLoading } = useQuery({ queryKey: ['currentUser'], queryFn: () => base44.auth.me() });

  const { data: pointsHistory = [] } = useQuery({
    queryKey: ['profilePointsHistory', user?.id],
    queryFn: () => base44.entities.PointsHistory.filter({ user_id: user?.id }, '-created_date', 30),
    enabled: !!user?.id
  });

  const { data: gameRooms = [] } = useQuery({
    queryKey: ['profileGameRooms', user?.id],
    queryFn: async () => {
      const uid = user.id;
      const [asP1, asP2] = await Promise.all([
        base44.entities.GameRoom.filter({ status: 'finished', player1_id: uid }, '-created_date', 30),
        base44.entities.GameRoom.filter({ status: 'finished', player2_id: uid }, '-created_date', 30),
      ]);
      const seen = new Set();
      return [...asP1, ...asP2].filter((r) => !seen.has(r.id) && seen.add(r.id));
    },
    enabled: !!user?.id,
  });

  useEffect(() => {
    if (user && !editing) {
      setForm({
        first_name: user.first_name || '',
        last_name: user.last_name || '',
        phone_number: user.phone_number || '',
        street_address: user.street_address || '',
        postal_code: user.postal_code || '',
        city: user.city || '',
        country: user.country || '',
        date_of_birth: user.date_of_birth || '',
        company_name: user.company_name || '',
        company_nip: user.company_nip || '',
        company_address: user.company_address || '',
        company_logo_url: user.company_logo_url || '',
        company_description: user.company_description || '',
      });
      setNotifForm({
        email_notifications: user.email_notifications !== false,
        push_notifications: user.push_notifications !== false,
      });
    }
  }, [user]);

  useEffect(() => {
    const syncHash = () => setActiveTab(profileTabFromHash());
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const onProfileTabChange = (value) => {
    setActiveTab(value);
    const base = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, '', value === 'data' ? base : `${base}#${value}`);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const validationError = validatePersonalData(form);
      if (validationError) throw new Error(validationError);
      return base44.auth.updateMe(pickPersonalData(form));
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['currentUser'] }); setEditing(false); toast.success('Dane zapisane!'); },
    onError: (err) => toast.error(err.message || 'Nie udało się zapisać danych.'),
  });

  const saveCompanyMutation = useMutation({
    mutationFn: () => base44.auth.updateMe({
      company_name: form.company_name,
      company_nip: form.company_nip,
      company_address: form.company_address,
      company_logo_url: form.company_logo_url,
      company_description: form.company_description,
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['currentUser'] }); setEditing(false); toast.success('Dane firmy zapisane!'); },
    onError: (err) => toast.error(err.message || 'Nie udało się zapisać danych firmy.'),
  });

  const saveNotifMutation = useMutation({
    mutationFn: () => base44.auth.updateMe(notifForm),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['currentUser'] }); toast.success('Preferencje powiadomień zapisane!'); }
  });

  const field = (key, label, icon, placeholder, opts = {}) => (
    <div className="space-y-1.5">
      <Label className="text-slate-600 flex items-center gap-1.5">
        {icon && React.createElement(icon, { className: 'w-3.5 h-3.5' })} {label}
      </Label>
      <Input value={form[key] || ''} onChange={e => { setEditing(true); setForm(f => ({ ...f, [key]: e.target.value })); }}
        className="bg-slate-100 border-purple-200 text-slate-900" placeholder={placeholder} {...opts} />
    </div>
  );

  const getMembershipBadge = (level) => {
    const badges = { 1: { name: 'Bronze', color: 'bg-amber-600' }, 2: { name: 'Silver', color: 'bg-slate-400' }, 3: { name: 'Gold', color: 'bg-yellow-500' }, 4: { name: 'Platinum', color: 'bg-cyan-400' }, 5: { name: 'Diamond', color: 'bg-purple-500' } };
    return badges[level] || badges[1];
  };
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.display_name || user?.full_name;
  const badge = getMembershipBadge(user?.membership_level || 1);

  const myGameRooms = gameRooms.filter(r => r.player1_id === user?.id || r.player2_id === user?.id);

  if (isLoading) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <h1 className="text-3xl font-bold text-slate-900 mb-6">Moje dane</h1>

        {/* Header card */}
        <Card className="bg-slate-200/500 border-purple-200 mb-6">
          <CardContent className="p-6">
            <div className="flex items-center gap-5 flex-wrap">
              <AvatarPicker user={user} onUpdated={() => queryClient.invalidateQueries({ queryKey: ['currentUser'] })} size="lg" />
              <div className="flex-1">
                <h2 className="text-2xl font-bold text-slate-900">{fullName}</h2>
                <p className="text-slate-500 text-sm">{user?.email}</p>
                {user?.login && <p className="text-slate-500 text-xs">Login: {user.login}</p>}
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  <Badge className={`${badge.color} text-slate-900`}><Crown className="w-3 h-3 mr-1" />{badge.name}</Badge>
                  {user?.is_advertiser && <Badge className="bg-cyan-100 text-cyan-600 border-cyan-200">Reklamodawca</Badge>}
                  {user?.role === 'admin' && <Badge className="bg-red-100 text-red-500 border-red-500/30">Admin</Badge>}
                </div>
              </div>
              <div className="flex flex-col gap-2 text-right text-sm">
                <div className="flex items-center gap-2 text-yellow-600"><Coins className="w-4 h-4" /><span className="font-bold text-slate-900">{(user?.points_balance || 0).toLocaleString()} netPunktów</span></div>
                <div className="flex items-center gap-2 text-emerald-600"><Trophy className="w-4 h-4" /><span className="text-slate-900">{user?.games_won || 0} wygranych</span></div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Tabs value={activeTab} onValueChange={onProfileTabChange}>
          <TabsList className="bg-slate-100/80 border border-purple-200 mb-6 flex flex-wrap h-auto gap-1 p-1">
            <TabsTrigger value="data" className="data-[state=active]:bg-purple-600 data-[state=active]:text-white text-xs px-3"><User className="w-3.5 h-3.5 mr-1" /> Dane</TabsTrigger>
            <TabsTrigger value="avatar" className="data-[state=active]:bg-purple-600 data-[state=active]:text-white text-xs px-3"><Camera className="w-3.5 h-3.5 mr-1" /> Zdjęcie</TabsTrigger>
            <TabsTrigger value="inventory" className="data-[state=active]:bg-cyan-600 data-[state=active]:text-white text-xs px-3"><Crown className="w-3.5 h-3.5 mr-1" /> Ekwipunek</TabsTrigger>
            <TabsTrigger value="company" className="data-[state=active]:bg-cyan-600 data-[state=active]:text-white text-xs px-3"><Building2 className="w-3.5 h-3.5 mr-1" /> Firma</TabsTrigger>
            <TabsTrigger value="history" className="data-[state=active]:bg-amber-600 data-[state=active]:text-white text-xs px-3"><History className="w-3.5 h-3.5 mr-1" /> Historia</TabsTrigger>
            <TabsTrigger value="stats" className="data-[state=active]:bg-purple-600 data-[state=active]:text-white text-xs px-3"><Gamepad2 className="w-3.5 h-3.5 mr-1" /> Statystyki</TabsTrigger>
            <TabsTrigger value="elo" className="data-[state=active]:bg-cyan-600 data-[state=active]:text-white text-xs px-3"><TrendingUp className="w-3.5 h-3.5 mr-1" /> ELO</TabsTrigger>
            <TabsTrigger value="friends" className="data-[state=active]:bg-indigo-600 data-[state=active]:text-slate-900 text-xs px-3"><Users className="w-3.5 h-3.5 mr-1" /> Znajomi</TabsTrigger>
            <TabsTrigger value="notif" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-xs px-3"><Bell className="w-3.5 h-3.5 mr-1" /> Powiadomienia</TabsTrigger>
            <TabsTrigger value="achievements" className="data-[state=active]:bg-yellow-600 data-[state=active]:text-slate-900 text-xs px-3"><Trophy className="w-3.5 h-3.5 mr-1" /> Osiągnięcia</TabsTrigger>
            <TabsTrigger value="quick" className="data-[state=active]:bg-slate-600 data-[state=active]:text-slate-900 text-xs px-3"><CreditCard className="w-3.5 h-3.5 mr-1" /> Linki</TabsTrigger>
          </TabsList>

          {/* --- DANE OSOBOWE --- */}
          <TabsContent value="data">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader><CardTitle className="text-slate-900 text-lg flex items-center gap-2"><User className="w-5 h-5 text-purple-600" /> Dane konta</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-slate-500 text-xs">Imię i nazwisko</Label>
                    <div className="mt-1 px-3 py-2 bg-slate-100/80 rounded-md text-slate-900 text-sm border border-slate-300">{fullName || '—'}</div>
                  </div>
                  <div>
                    <Label className="text-slate-500 text-xs">Login</Label>
                    <div className="mt-1 px-3 py-2 bg-slate-100/80 rounded-md text-slate-900 text-sm border border-slate-300">{user?.login || '—'}</div>
                  </div>
                  <div>
                    <Label className="text-slate-500 text-xs">Adres email</Label>
                    <div className="mt-1 px-3 py-2 bg-slate-100/80 rounded-md text-slate-900 text-sm border border-slate-300 flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-slate-500" />{user?.email}</div>
                  </div>
                </div>
                <hr className="border-purple-200" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {field('first_name', 'Imię', User, 'Jan')}
                  {field('last_name', 'Nazwisko', User, 'Kowalski')}
                  {field('phone_number', 'Numer telefonu', Phone, '+48 123 456 789')}
                  {field('date_of_birth', 'Data urodzenia', null, '', { type: 'date', max: new Date().toISOString().slice(0, 10) })}
                  <div className="sm:col-span-2 -mt-2"><p className="text-xs text-slate-500">{PHONE_HINT}</p></div>
                  <div className="sm:col-span-2">{field('street_address', 'Ulica i numer domu / mieszkania', MapPin, 'ul. Przykładowa 1/2')}</div>
                  {field('postal_code', 'Kod pocztowy', MapPin, '00-000')}
                  {field('city', 'Miasto', MapPin, 'Warszawa')}
                  {field('country', 'Kraj', Globe, 'PL')}
                </div>
                <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || !editing} className="w-full bg-gradient-to-r from-purple-600 to-cyan-600">
                  <Save className="w-4 h-4 mr-2" />{saveMutation.isPending ? 'Zapisywanie...' : 'Zapisz dane'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* --- ZDJĘCIE / EMOJI --- */}
          <TabsContent value="avatar">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900 text-lg flex items-center gap-2"><Smile className="w-5 h-5 text-purple-600" /> Zdjęcie profilowe / Emoji</CardTitle>
                <p className="text-slate-500 text-sm">Kliknij w awatar aby zmienić emoji lub wgrać zdjęcie.</p>
              </CardHeader>
              <CardContent className="flex flex-col items-center gap-6 py-8">
                <AvatarPicker user={user} onUpdated={() => queryClient.invalidateQueries({ queryKey: ['currentUser'] })} size="xl" />
                <p className="text-slate-500 text-sm text-center">Widoczne w górnym pasku i w grach multiplayer.</p>
              </CardContent>
            </Card>
          </TabsContent>

          {/* --- EKWIPUNEK --- */}
          <TabsContent value="inventory">
            <InventoryPanel user={user} />
          </TabsContent>

          {/* --- FIRMA / REKLAMODAWCA --- */}
          <TabsContent value="company">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900 text-lg flex items-center gap-2"><Building2 className="w-5 h-5 text-cyan-600" /> Profil firmowy</CardTitle>
                {!user?.is_advertiser && <p className="text-slate-500 text-sm">Dane reklamodawcy (dostępne po rejestracji jako reklamodawca).</p>}
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {field('company_name', 'Nazwa firmy', Building2, 'Firma Sp. z o.o.')}
                  {field('company_nip', 'NIP', Hash, '000-000-00-00')}
                  <div className="sm:col-span-2">{field('company_address', 'Adres firmy', MapPin, 'ul. Przykładowa 1, 00-000 Warszawa')}</div>
                  <div className="sm:col-span-2">{field('company_logo_url', 'URL logo firmy', Image, 'https://...')}</div>
                </div>
                {form.company_logo_url && (
                  <div className="flex items-center gap-3">
                    <img src={form.company_logo_url} alt="logo" className="h-14 w-14 rounded-lg object-contain bg-slate-100 p-1 border border-slate-300" onError={e => e.target.style.display='none'} />
                    <span className="text-slate-500 text-sm">Podgląd logo</span>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label className="text-slate-600 flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Krótki opis działalności</Label>
                  <Textarea value={form.company_description || ''} onChange={e => { setEditing(true); setForm(f => ({ ...f, company_description: e.target.value })); }}
                    className="bg-slate-100 border-purple-200 text-slate-900" placeholder="Opis firmy, czym się zajmujecie..." rows={3} />
                </div>
                <Button onClick={() => saveCompanyMutation.mutate()} disabled={saveCompanyMutation.isPending || !editing} className="w-full bg-gradient-to-r from-cyan-600 to-purple-600">
                  <Save className="w-4 h-4 mr-2" />{saveCompanyMutation.isPending ? 'Zapisywanie...' : 'Zapisz dane firmy'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* --- STATYSTYKI GER --- */}
          <TabsContent value="stats">
            <div className="space-y-4">
              <Card className="bg-slate-200/500 border-purple-200">
                <CardHeader><CardTitle className="text-slate-900 text-lg flex items-center gap-2"><Gamepad2 className="w-5 h-5 text-purple-600" /> Statystyki gier</CardTitle></CardHeader>
                <CardContent>
                  <GameStatsSection userId={user?.id} />
                </CardContent>
              </Card>
              <MultiplayerLeaderboard currentUserId={user?.id} />
            </div>
          </TabsContent>

          {/* --- ELO HISTORY --- */}
          <TabsContent value="elo">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader><CardTitle className="text-slate-900 text-lg flex items-center gap-2"><TrendingUp className="w-5 h-5 text-cyan-600" /> Historia rankingu ELO</CardTitle></CardHeader>
              <CardContent>
                <EloHistoryChart userId={user?.id} />
              </CardContent>
            </Card>
          </TabsContent>

          {/* --- ZNAJOMI --- */}
          <TabsContent value="friends">
            <FriendsPanel user={user} />
          </TabsContent>

          {/* --- HISTORIA TRANSAKCJI --- */}
          <TabsContent value="history">
            <div className="space-y-4">
              <Card className="bg-slate-200/500 border-purple-200">
                <CardHeader><CardTitle className="text-slate-900 text-lg flex items-center gap-2"><Gamepad2 className="w-5 h-5 text-purple-600" /> Historia gier multiplayer</CardTitle></CardHeader>
                <CardContent>
                  {myGameRooms.length === 0 ? (
                    <div className="text-center py-8 text-slate-500"><Gamepad2 className="w-10 h-10 mx-auto mb-2 opacity-30" /><p>Brak zakończonych gier</p></div>
                  ) : (
                    <div className="space-y-2">
                      {myGameRooms.slice(0, 20).map(room => {
                        const won = room.winner_id === user?.id;
                        const isP1 = room.player1_id === user?.id;
                        return (
                          <div key={room.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-100/80 border border-slate-300">
                            <div className="flex items-center gap-3">
                              <span className="text-xl">{room.game_type === 'battleship' ? '⚓' : room.game_type === 'tictactoe' ? '⭕' : '🔴'}</span>
                              <div>
                                <p className="text-slate-900 text-sm font-medium capitalize">{room.game_type === 'battleship' ? 'Okręty' : room.game_type === 'tictactoe' ? 'Kółko i Krzyżyk' : 'Cztery w rzędzie'}</p>
                                <p className="text-slate-500 text-xs">vs {isP1 ? (room.player2_login || room.player2_name || 'Rywal') : (room.player1_login || room.player1_name || 'Rywal')}</p>
                              </div>
                            </div>
                            <div className="text-right">
                              <Badge className={won ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-500'}>{won ? '🏆 Wygrana' : '❌ Przegrana'}</Badge>
                              {room.bet_points > 0 && <p className={`text-xs mt-1 ${won ? 'text-emerald-600' : 'text-red-500'}`}>{won ? '+' : '-'}{room.bet_points} netPunktów</p>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="bg-slate-200/500 border-purple-200">
                <CardHeader><CardTitle className="text-slate-900 text-lg flex items-center gap-2"><Coins className="w-5 h-5 text-yellow-600" /> Historia netPunktów</CardTitle></CardHeader>
                <CardContent>
                  {pointsHistory.length === 0 ? (
                    <div className="text-center py-8 text-slate-500"><Coins className="w-10 h-10 mx-auto mb-2 opacity-30" /><p>Brak historii</p></div>
                  ) : (
                    <div className="space-y-2">
                      {pointsHistory.map(item => (
                        <div key={item.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-100/80 border border-slate-300">
                          <div>
                            <p className="text-slate-900 text-sm">{item.description || item.transaction_type}</p>
                            <p className="text-slate-500 text-xs">{item.created_date ? format(new Date(item.created_date), 'dd.MM.yyyy HH:mm') : ''}</p>
                          </div>
                          <span className={`font-bold ${(item.amount || 0) >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                            {(item.amount || 0) >= 0 ? '+' : ''}{item.amount} netPunktów
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* --- POWIADOMIENIA --- */}
          <TabsContent value="notif">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader><CardTitle className="text-slate-900 text-lg flex items-center gap-2"><Bell className="w-5 h-5 text-emerald-600" /> Preferencje powiadomień</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-3 rounded-lg bg-slate-100/80 border border-purple-200">
                  <div>
                    <p className="text-slate-900 text-sm">Powiadomienia email</p>
                    <p className="text-slate-500 text-xs">Wyniki gier, polecenia, transakcje punktowe</p>
                  </div>
                  <Switch checked={!!notifForm.email_notifications} onCheckedChange={v => setNotifForm(f => ({ ...f, email_notifications: v }))} />
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg bg-slate-100/80 border border-purple-200">
                  <div>
                    <p className="text-slate-900 text-sm">Powiadomienia push (w aplikacji)</p>
                    <p className="text-slate-500 text-xs">Dołączenie gracza, koniec gry, wiadomości</p>
                  </div>
                  <Switch checked={!!notifForm.push_notifications} onCheckedChange={v => setNotifForm(f => ({ ...f, push_notifications: v }))} />
                </div>
                <Button onClick={() => saveNotifMutation.mutate()} disabled={saveNotifMutation.isPending} className="w-full bg-gradient-to-r from-emerald-600 to-cyan-600">
                  <Save className="w-4 h-4 mr-2" />{saveNotifMutation.isPending ? 'Zapisywanie...' : 'Zapisz preferencje'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* --- OSIĄGNIĘCIA --- */}
          <TabsContent value="achievements">
            <AchievementsPanel user={user} />
          </TabsContent>

          {/* --- SZYBKIE LINKI --- */}
          <TabsContent value="quick">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader><CardTitle className="text-slate-900 text-lg">Szybkie akcje</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {[
                  { label: 'Wypłaty i płatności', icon: CreditCard, page: 'Payments', color: 'text-emerald-600' },
                  { label: 'Program poleceń', icon: Users, page: 'Referrals', color: 'text-cyan-600' },
                  { label: 'Historia netPunktów', icon: Coins, page: 'PointsHistory', color: 'text-yellow-600' },
                  { label: 'Gry', icon: Gamepad2, page: 'Games', color: 'text-purple-600' },
                ].map(item => (
                  <Link key={item.page} to={createPageUrl(item.page)}>
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-100/80 border border-purple-500/10 hover:border-purple-300 transition-colors cursor-pointer">
                      <item.icon className={`w-5 h-5 ${item.color}`} />
                      <span className="text-slate-900">{item.label}</span>
                    </div>
                  </Link>
                ))}
                <hr className="border-purple-200" />
                <button onClick={() => base44.auth.logout()} className="w-full flex items-center gap-3 p-3 rounded-xl bg-red-100 border border-red-500/20 hover:border-red-500/40 transition-colors text-red-500">
                  <LogOut className="w-5 h-5" /> Wyloguj się
                </button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}