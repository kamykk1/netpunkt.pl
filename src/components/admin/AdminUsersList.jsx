import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Users, Pencil, Search, Gift, TrendingUp, TrendingDown } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { pickPersonalData, PHONE_HINT } from '@/lib/personal-data';

const getDisplayName = (u) =>
  [u.first_name, u.last_name].filter(Boolean).join(' ') || u.display_name || u.full_name || '';

export default function AdminUsersList({ users, updateUserMutation, title, showAdvertiserBadge }) {
  const [search, setSearch] = useState('');
  const [editingUser, setEditingUser] = useState(null);
  const [editData, setEditData] = useState({});
  const [awardUser, setAwardUser] = useState(null);
  const [awardAmount, setAwardAmount] = useState('');
  const [awardReason, setAwardReason] = useState('');
  const [awarding, setAwarding] = useState(false);

  const [saving, setSaving] = useState(false);

  const filtered = users.filter(u =>
    getDisplayName(u).toLowerCase().includes(search.toLowerCase()) ||
    (u.login || '').toLowerCase().includes(search.toLowerCase()) ||
    (u.email || '').toLowerCase().includes(search.toLowerCase())
  );

  const openEdit = (u) => {
    setEditingUser(u);
    setEditData({
      login: u.login || '',
      first_name: u.first_name || '',
      last_name: u.last_name || '',
      phone_number: u.phone_number || '',
      date_of_birth: u.date_of_birth || '',
      street_address: u.street_address || '',
      postal_code: u.postal_code || '',
      city: u.city || '',
      country: u.country || '',
      points_balance: u.points_balance || 0,
      membership_level: u.membership_level || 1,
      is_moderator: u.is_moderator || false,
      is_blocked: u.is_blocked || false,
    });
  };

  const saveEdit = async () => {
    const data = {
      ...pickPersonalData(editData),
      login: (editData.login || '').trim(),
      points_balance: editData.points_balance,
      membership_level: editData.membership_level,
      is_moderator: editData.is_moderator,
    };
    setSaving(true);
    try {
      const { error } = await supabase.rpc('admin_update_user', {
        p_user_id: editingUser.id,
        p_data: data,
      });
      if (error) throw error;
      setEditingUser(null);
      toast.success('Dane użytkownika zapisane.');
      window.dispatchEvent(new Event('admin-points-updated'));
    } catch (e) {
      const msg = e?.code === '23505' || /user_profiles_login/i.test(e?.message || '')
        ? 'Ten login jest już zajęty.'
        : (e.message || 'Nie udało się zapisać danych użytkownika.');
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const toggleBlock = async (u) => {
    try {
      const { error } = await supabase.rpc('admin_update_user', {
        p_user_id: u.id,
        p_data: { is_blocked: !u.is_blocked },
      });
      if (error) throw error;
      toast.success(u.is_blocked ? 'Konto odblokowane.' : 'Konto zablokowane.');
      window.dispatchEvent(new Event('admin-points-updated'));
    } catch (e) {
      toast.error(e.message || 'Nie udało się zmienić blokady konta.');
    }
  };

  const submitAward = async () => {
    const amt = parseInt(awardAmount);
    if (!amt || amt === 0) {
      toast.error('Wpisz niezerową liczbę punktów.');
      return;
    }
    setAwarding(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/proxy-admin-award-points`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.session?.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ user_id: awardUser.id, amount: amt, reason: awardReason || null }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `Błąd ${res.status}`);
      toast.success(`${amt > 0 ? 'Dodano' : 'Odjęto'} ${Math.abs(amt)} pkt użytkownikowi ${awardUser.email || awardUser.display_name}`);
      setAwardUser(null);
      setAwardAmount('');
      setAwardReason('');
      // Refresh the users list in the parent
      window.dispatchEvent(new Event('admin-points-updated'));
    } catch (e) {
      toast.error(e.message || 'Błąd przyznawania punktów');
    } finally {
      setAwarding(false);
    }
  };

  return (
    <>
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-purple-600" />
            {title} ({filtered.length})
          </CardTitle>
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Szukaj..."
              className="pl-9 bg-slate-100 border-purple-200 text-slate-900"
            />
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-purple-200">
                  <TableHead className="text-slate-500">Login</TableHead>
                  <TableHead className="text-slate-500">Imię</TableHead>
                  <TableHead className="text-slate-500">Email</TableHead>
                  <TableHead className="text-slate-500">Punkty</TableHead>
                  <TableHead className="text-slate-500">Poziom</TableHead>
                  {showAdvertiserBadge && <TableHead className="text-slate-500">Reklamy</TableHead>}
                  <TableHead className="text-slate-500">Fraud</TableHead>
                  <TableHead className="text-slate-500">Status</TableHead>
                  <TableHead className="text-slate-500">Akcje</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((u) => (
                  <TableRow key={u.id} className="border-purple-200">
                    <TableCell className="text-slate-600 font-medium">{u.login || '-'}</TableCell>
                    <TableCell className="text-slate-900 font-medium">{getDisplayName(u) || '-'}</TableCell>
                    <TableCell className="text-slate-600">{u.email}</TableCell>
                    <TableCell className="text-yellow-600">{(u.points_balance || 0).toLocaleString()}</TableCell>
                    <TableCell className="text-purple-600">Lv.{u.membership_level || 1}</TableCell>
                    {showAdvertiserBadge && <TableCell className="text-slate-600">{u.ads_viewed || 0}</TableCell>}
                    <TableCell>
                      <Badge className={
                        (u.fraud_score || 0) > 70 ? 'bg-red-100 text-red-500' :
                        (u.fraud_score || 0) > 40 ? 'bg-amber-100 text-amber-600' :
                        'bg-emerald-100 text-emerald-600'
                      }>
                        {u.fraud_score || 0}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1 flex-wrap">
                        {u.role === 'admin' && <Badge className="bg-purple-100 text-purple-600">Admin</Badge>}
                        {u.is_moderator && <Badge className="bg-cyan-100 text-cyan-600">Mod</Badge>}
                        {!u.role && !u.is_moderator && <Badge className="bg-slate-500/20 text-slate-500">Free</Badge>}
                        {u.is_blocked && <Badge className="bg-red-100 text-red-500">Zablok.</Badge>}
                        {showAdvertiserBadge && <Badge className="bg-orange-100 text-orange-600">Reklamodawca</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-yellow-500/40 text-yellow-600 bg-transparent hover:bg-yellow-100"
                          onClick={() => { setAwardUser(u); setAwardAmount(''); setAwardReason(''); }}
                          title="Przyznaj punkty"
                        >
                          <Gift className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-purple-200 text-purple-600 bg-transparent"
                          onClick={() => openEdit(u)}
                        >
                          <Pencil className="w-3 h-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className={u.is_blocked ? 'border-emerald-500/30 text-emerald-600 bg-transparent' : 'border-red-500/30 text-red-500 bg-transparent'}
                          onClick={() => toggleBlock(u)}
                          title={u.is_blocked ? 'Odblokuj konto' : 'Zablokuj konto'}
                        >
                          {u.is_blocked ? 'Odblokuj' : 'Zablokuj'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!editingUser} onOpenChange={() => setEditingUser(null)}>
        <DialogContent className="bg-white border-purple-200 text-slate-900 max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edytuj użytkownika</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2 sm:col-span-2">
                <Label className="text-slate-600">Login (unikalny, widoczny w lobby gier)</Label>
                <Input
                  value={editData.login || ''}
                  onChange={e => setEditData(p => ({ ...p, login: e.target.value.replace(/[^A-Za-z0-9_]/g, '') }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
                <p className="text-xs text-slate-500">Login może edytować tylko administrator. Dozwolone znaki: litery, cyfry, _ (min. 3).</p>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Imię</Label>
                <Input
                  value={editData.first_name || ''}
                  onChange={e => setEditData(p => ({ ...p, first_name: e.target.value }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Nazwisko</Label>
                <Input
                  value={editData.last_name || ''}
                  onChange={e => setEditData(p => ({ ...p, last_name: e.target.value }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label className="text-slate-600">Numer telefonu</Label>
                <Input
                  value={editData.phone_number || ''}
                  onChange={e => setEditData(p => ({ ...p, phone_number: e.target.value }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
                <p className="text-xs text-slate-500">{PHONE_HINT}</p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label className="text-slate-600">Ulica i numer</Label>
                <Input
                  value={editData.street_address || ''}
                  onChange={e => setEditData(p => ({ ...p, street_address: e.target.value }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Kod pocztowy</Label>
                <Input
                  value={editData.postal_code || ''}
                  onChange={e => setEditData(p => ({ ...p, postal_code: e.target.value }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Miasto</Label>
                <Input
                  value={editData.city || ''}
                  onChange={e => setEditData(p => ({ ...p, city: e.target.value }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Data urodzenia</Label>
                <Input
                  type="date"
                  value={editData.date_of_birth || ''}
                  onChange={e => setEditData(p => ({ ...p, date_of_birth: e.target.value }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Kraj</Label>
                <Input
                  value={editData.country || ''}
                  onChange={e => setEditData(p => ({ ...p, country: e.target.value }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Saldo punktów</Label>
              <Input
                type="number"
                value={editData.points_balance || 0}
                onChange={e => setEditData(p => ({ ...p, points_balance: parseInt(e.target.value) || 0 }))}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Poziom członkostwa (1-5)</Label>
              <Input
                type="number"
                min="1" max="5"
                value={editData.membership_level || 1}
                onChange={e => setEditData(p => ({ ...p, membership_level: parseInt(e.target.value) || 1 }))}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-100/80 border border-purple-200">
              <span className="text-slate-600">Moderator</span>
              <button
                onClick={() => setEditData(p => ({ ...p, is_moderator: !p.is_moderator }))}
                className={`w-11 h-6 rounded-full transition-colors relative ${editData.is_moderator ? 'bg-cyan-600' : 'bg-slate-400'}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${editData.is_moderator ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </div>
            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => setEditingUser(null)} className="flex-1 border-slate-300 text-slate-900 bg-transparent">Anuluj</Button>
              <Button onClick={saveEdit} disabled={saving} className="flex-1 bg-gradient-to-r from-purple-600 to-cyan-600">Zapisz</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Award Points Dialog */}
      <Dialog open={!!awardUser} onOpenChange={() => setAwardUser(null)}>
        <DialogContent className="bg-white border-purple-200">
          <DialogHeader>
            <DialogTitle className="text-slate-900 flex items-center gap-2">
              <Gift className="w-5 h-5 text-yellow-600" />
              Przyznaj punkty
            </DialogTitle>
            <DialogDescription className="text-slate-500">
              {awardUser?.email || awardUser?.display_name} — saldo: <span className="text-yellow-600 font-bold">{(awardUser?.points_balance || 0).toLocaleString()} pkt</span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAwardAmount(a => (a ? String(Math.abs(parseInt(a))) : '100'))}
                className="border-emerald-500/40 text-emerald-600 hover:bg-emerald-100 bg-transparent"
              >
                <TrendingUp className="w-4 h-4 mr-1" /> Dodaj
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAwardAmount(a => (a ? '-' + String(Math.abs(parseInt(a))) : '-100'))}
                className="border-red-500/40 text-red-500 hover:bg-red-100 bg-transparent"
              >
                <TrendingDown className="w-4 h-4 mr-1" /> Odejmij
              </Button>
            </div>
            <div className="space-y-2">
              <label className="text-slate-600 text-sm">Liczba punktów (dodatnia lub ujemna)</label>
              <input
                type="number"
                value={awardAmount}
                onChange={e => setAwardAmount(e.target.value)}
                placeholder="np. 500 lub -200"
                className="w-full bg-slate-100 border border-purple-200 text-slate-900 rounded-md px-3 py-2"
              />
            </div>
            <div className="space-y-2">
              <label className="text-slate-600 text-sm">Powód (opcjonalnie)</label>
              <input
                type="text"
                value={awardReason}
                onChange={e => setAwardReason(e.target.value)}
                placeholder="np. Rekompensata za błąd, bonus promocyjny"
                className="w-full bg-slate-100 border border-purple-200 text-slate-900 rounded-md px-3 py-2"
              />
            </div>
            <p className="text-xs text-slate-500">Operacja zostanie zapisana w historii punktów użytkownika.</p>
            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => setAwardUser(null)} className="flex-1 border-slate-300 text-slate-900 bg-transparent">Anuluj</Button>
              <Button onClick={submitAward} disabled={awarding} className="flex-1 bg-gradient-to-r from-yellow-500 to-amber-600 text-black font-semibold">
                {awarding ? 'Przyznawanie...' : 'Przyznaj punkty'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}