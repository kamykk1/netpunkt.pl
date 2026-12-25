import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Loader2, Calculator,
  TrendingUp, Save, X, Coins, Info,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { AdminSwitch } from '@/components/admin/AdminToggle';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { netpunktyToPln } from '@/lib/netpunktEconomy';

const PRODUCT_TYPES = [
  { value: 'loan', label: 'Pożyczka' },
  { value: 'mortgage', label: 'Kredyt hipoteczny' },
  { value: 'lokata', label: 'Lokata' },
  { value: 'credit_card', label: 'Karta kredytowa' },
  { value: 'account', label: 'Konto bankowe' },
  { value: 'insurance', label: 'Ubezpieczenie' },
  { value: 'investment', label: 'Inwestycja' },
  { value: 'signup', label: 'Rejestracja' },
  { value: 'sale', label: 'Zakup (cashback)' },
  { value: 'lead', label: 'Lead' },
  { value: 'other', label: 'Inne' },
];

const emptyForm = {
  product_type: 'loan',
  label: '',
  base_points: 0,
  amount_threshold_pln: 0,
  points_per_threshold: 0,
  threshold_step_pln: 500,
  max_bonus_points: '',
  min_amount_pln: '',
  is_active: true,
};

function formatPLN(val) {
  if (val == null || val === '') return '—';
  return new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', maximumFractionDigits: 0 }).format(Number(val));
}

function previewPoints(rule, amount) {
  const amt = Number(amount) || 0;
  const minCheck = rule.min_amount_pln != null && amt < Number(rule.min_amount_pln);
  if (minCheck) return 0;
  let total = Number(rule.base_points) || 0;
  const threshold = Number(rule.amount_threshold_pln) || 0;
  const perThresh = Number(rule.points_per_threshold) || 0;
  const step = Number(rule.threshold_step_pln) || 500;
  if (perThresh > 0 && step > 0 && amt > threshold) {
    let bonus = Math.floor((amt - threshold) / step) * perThresh;
    const maxBonus = rule.max_bonus_points != null && rule.max_bonus !== '' ? Number(rule.max_bonus_points) : null;
    if (maxBonus != null && bonus > maxBonus) bonus = maxBonus;
    total += bonus;
  }
  return total;
}

export default function AdminFinancialPointRules() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [previewAmount, setPreviewAmount] = useState('5000');

  const { data: rules = [], isLoading } = useQuery({
    queryKey: ['financialPointRules'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('financial_point_rules')
        .select('*')
        .order('product_type', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: leaderboard = [] } = useQuery({
    queryKey: ['loanLeaderboard'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_loan_leaderboard', { p_limit: 20 });
      if (error) throw error;
      return data ?? [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        product_type: formData.product_type,
        label: formData.label || PRODUCT_TYPES.find(t => t.value === formData.product_type)?.label || formData.product_type,
        base_points: Number(formData.base_points) || 0,
        amount_threshold_pln: Number(formData.amount_threshold_pln) || 0,
        points_per_threshold: Number(formData.points_per_threshold) || 0,
        threshold_step_pln: Number(formData.threshold_step_pln) || 500,
        max_bonus_points: formData.max_bonus_points !== '' ? Number(formData.max_bonus_points) : null,
        min_amount_pln: formData.min_amount_pln !== '' ? Number(formData.min_amount_pln) : null,
        is_active: formData.is_active,
      };
      if (editing) {
        const { error } = await supabase.from('financial_point_rules').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('financial_point_rules').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['financialPointRules'] });
      toast.success(editing ? 'Reguła zaktualizowana' : 'Reguła utworzona');
      setShowForm(false);
      setEditing(null);
      setFormData(emptyForm);
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from('financial_point_rules').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['financialPointRules'] });
      toast.success('Reguła usunięta');
    },
    onError: (e) => toast.error(e.message),
  });

  const openCreate = () => {
    setEditing(null);
    setFormData(emptyForm);
    setShowForm(true);
  };

  const openEdit = (rule) => {
    setEditing(rule);
    setFormData({
      product_type: rule.product_type,
      label: rule.label || '',
      base_points: rule.base_points,
      amount_threshold_pln: rule.amount_threshold_pln,
      points_per_threshold: rule.points_per_threshold,
      threshold_step_pln: rule.threshold_step_pln,
      max_bonus_points: rule.max_bonus_points != null ? String(rule.max_bonus_points) : '',
      min_amount_pln: rule.min_amount_pln != null ? String(rule.min_amount_pln) : '',
      is_active: rule.is_active,
    });
    setShowForm(true);
  };

  const numField = (key) => (e) => setFormData(p => ({ ...p, [key]: e.target.value }));

  return (
    <div className="space-y-6">
      {/* Rules management */}
      <Card className="bg-slate-200/500 border-cyan-200">
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
                <Calculator className="w-5 h-5 text-cyan-600" /> Reguły netPunktów za produkty finansowe
              </CardTitle>
              <CardDescription className="text-slate-500 text-sm mt-1">
                netPunktów naliczane automatycznie po potwierdzeniu umowy (status „confirmed"). Bazowe + bonus za kwotę.
              </CardDescription>
            </div>
            <Button onClick={openCreate} className="bg-gradient-to-r from-cyan-600 to-blue-600 text-white">
              <Plus className="w-4 h-4 mr-1" /> Nowa reguła
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-cyan-600" /></div>
          ) : rules.length === 0 ? (
            <p className="text-slate-500 text-center py-8">Brak reguł. Utwórz pierwszą regułę netPunktów!</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-cyan-200">
                    <TableHead className="text-slate-500">Typ produktu</TableHead>
                    <TableHead className="text-slate-500">Bazowe</TableHead>
                    <TableHead className="text-slate-500">Próg (zł)</TableHead>
                    <TableHead className="text-slate-500">Pkt / próg</TableHead>
                    <TableHead className="text-slate-500">Krok (zł)</TableHead>
                    <TableHead className="text-slate-500">Max bonus</TableHead>
                    <TableHead className="text-slate-500">Min. kwota</TableHead>
                    <TableHead className="text-slate-500">Status</TableHead>
                    <TableHead className="text-slate-500">Akcje</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rules.map(r => {
                    const preview = previewPoints(r, previewAmount);
                    return (
                      <TableRow key={r.id} className="border-cyan-500/10">
                        <TableCell className="text-slate-900 font-medium">{r.label || r.product_type}</TableCell>
                        <TableCell className="text-yellow-600 font-bold">{r.base_points}</TableCell>
                        <TableCell className="text-slate-600">{formatPLN(r.amount_threshold_pln)}</TableCell>
                        <TableCell className="text-emerald-600">{r.points_per_threshold}</TableCell>
                        <TableCell className="text-slate-600">{formatPLN(r.threshold_step_pln)}</TableCell>
                        <TableCell className="text-slate-600">{r.max_bonus_points != null ? r.max_bonus_points : '∞'}</TableCell>
                        <TableCell className="text-slate-600">{r.min_amount_pln != null ? formatPLN(r.min_amount_pln) : '—'}</TableCell>
                        <TableCell>
                          <Badge className={r.is_active ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-500/20 text-slate-500'}>
                            {r.is_active ? 'Aktywna' : 'Wyłączona'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button size="sm" variant="outline" onClick={() => openEdit(r)} className="border-cyan-200 text-cyan-600 bg-transparent h-8 w-8 p-0">
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => deleteMutation.mutate(r.id)} className="border-red-500/30 text-red-500 bg-transparent h-8 w-8 p-0">
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Preview calculator */}
          <div className="mt-6 p-4 rounded-xl bg-cyan-500/5 border border-cyan-200">
            <div className="flex items-center gap-2 mb-3">
              <Calculator className="w-4 h-4 text-cyan-600" />
              <span className="text-slate-900 font-medium text-sm">Kalkulator podglądu</span>
            </div>
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-2">
                <Label className="text-slate-500 text-xs whitespace-nowrap">Kwota umowy (zł):</Label>
                <Input
                  type="number"
                  value={previewAmount}
                  onChange={e => setPreviewAmount(e.target.value)}
                  className="w-32 bg-slate-100 border-cyan-200 text-slate-900"
                />
              </div>
              <div className="flex gap-2 flex-wrap">
                {rules.filter(r => r.is_active).map(r => (
                  <Badge key={r.id} className="bg-slate-100 text-slate-600 border border-cyan-200">
                    {r.label || r.product_type}:{' '}
                    <span className="text-yellow-600 font-bold ml-1">
                      {previewPoints(r, previewAmount)} netPunktów
                      <span className="text-slate-500 font-normal">
                        {' '}(≈ {netpunktyToPln(previewPoints(r, previewAmount))} PLN przy kursie 0,01)
                      </span>
                    </span>
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Loan leaderboard */}
      <Card className="bg-slate-200/500 border-amber-500/20">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
            <TrendingUp className="w-5 h-5 text-amber-600" /> Ranking najwyższych pożyczek
          </CardTitle>
          <CardDescription className="text-slate-500 text-sm mt-1">
            Potwierdzone pożyczki i kredyty hipoteczne. Używane do konkursu „najwyższa pożyczka".
          </CardDescription>
        </CardHeader>
        <CardContent>
          {leaderboard.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <Coins className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">Brak potwierdzonych pożyczek z kwotą.</p>
              <p className="text-xs mt-1">Pojawią się tutaj gdy partnerzy potwierdzą transakcje z kwotą umowy.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {leaderboard.map((entry, idx) => (
                <motion.div
                  key={entry.user_id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className={`flex items-center gap-3 p-3 rounded-xl border ${
                    idx === 0
                      ? 'bg-amber-100 border-amber-500/30'
                      : 'bg-slate-100/60 border-slate-200'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm ${
                    idx === 0 ? 'bg-amber-100 text-amber-600' :
                    idx === 1 ? 'bg-slate-400/20 text-slate-600' :
                    idx === 2 ? 'bg-amber-700/20 text-amber-600' :
                    'bg-slate-200/50 text-slate-500'
                  }`}>
                    {idx + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-900 font-medium text-sm truncate">{entry.display_name || entry.login || 'Użytkownik'}</p>
                    <p className="text-slate-500 text-xs">{entry.loan_count} pożyczek · łącznie {formatPLN(entry.total_loans)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-amber-600 font-bold text-lg">{formatPLN(entry.highest_loan)}</p>
                    <p className="text-slate-500 text-xs">najwyższa</p>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create/Edit dialog */}
      <Dialog open={showForm} onOpenChange={() => setShowForm(false)}>
        <DialogContent className="bg-white border-cyan-200 max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-slate-900">{editing ? 'Edytuj regułę' : 'Nowa reguła netPunktów'}</DialogTitle>
            <DialogDescription className="text-slate-500">
              Skonfiguruj naliczanie netPunktów za produkt finansowy w zależności od kwoty umowy.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-slate-600">Typ produktu</Label>
              <select
                value={formData.product_type}
                onChange={e => setFormData(p => ({ ...p, product_type: e.target.value }))}
                disabled={!!editing}
                className="w-full bg-slate-100 border border-cyan-200 text-slate-900 rounded-md px-3 py-2 mt-1 disabled:opacity-50"
              >
                {PRODUCT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>

            <div>
              <Label className="text-slate-600">Nazwa wyświetlana</Label>
              <Input
                value={formData.label}
                onChange={e => setFormData(p => ({ ...p, label: e.target.value }))}
                className="bg-slate-100 border-cyan-200 text-slate-900"
                placeholder="np. Pożyczka gotówkowa"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-600">netPunktów bazowe</Label>
                <Input type="number" value={formData.base_points} onChange={numField('base_points')}
                  className="bg-slate-100 border-cyan-200 text-slate-900" />
                <p className="text-slate-500 text-xs mt-1">netPunktów za samą akcję</p>
              </div>
              <div>
                <Label className="text-slate-600">Min. kwota (zł)</Label>
                <Input type="number" value={formData.min_amount_pln} onChange={numField('min_amount_pln')}
                  className="bg-slate-100 border-cyan-200 text-slate-900" placeholder="Brak" />
                <p className="text-slate-500 text-xs mt-1">Poniżej = 0 netPunktów</p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-100/80 border border-cyan-500/10">
              <p className="text-cyan-600 text-xs font-medium mb-3 flex items-center gap-1">
                <Info className="w-3.5 h-3.5" /> Bonus za kwotę umowy
              </p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-slate-600 text-xs">Próg od (zł)</Label>
                  <Input type="number" value={formData.amount_threshold_pln} onChange={numField('amount_threshold_pln')}
                    className="bg-slate-100 border-cyan-200 text-slate-900 text-sm" />
                </div>
                <div>
                  <Label className="text-slate-600 text-xs">Pkt / krok</Label>
                  <Input type="number" value={formData.points_per_threshold} onChange={numField('points_per_threshold')}
                    className="bg-slate-100 border-cyan-200 text-slate-900 text-sm" />
                </div>
                <div>
                  <Label className="text-slate-600 text-xs">Krok (zł)</Label>
                  <Input type="number" value={formData.threshold_step_pln} onChange={numField('threshold_step_pln')}
                    className="bg-slate-100 border-cyan-200 text-slate-900 text-sm" />
                </div>
              </div>
              <div className="mt-3">
                <Label className="text-slate-600 text-xs">Max bonus (puste = bez limitu)</Label>
                <Input type="number" value={formData.max_bonus_points} onChange={numField('max_bonus_points')}
                  className="bg-slate-100 border-cyan-200 text-slate-900" placeholder="∞" />
              </div>
              <p className="text-slate-500 text-xs mt-2 leading-relaxed">
                Przykład: bazowe 200, próg 1000 zł, krok 500 zł, netPunktów/krok 350 →
                pożyczka 2000 zł = 200 + ⌊(2000−1000)/500⌋×350 = 200 + 2×350 = <span className="text-yellow-600 font-bold">900 netPunktów</span>
              </p>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-100/80">
              <Label className="text-slate-600">Reguła aktywna</Label>
              <AdminSwitch checked={formData.is_active} onCheckedChange={v => setFormData(p => ({ ...p, is_active: v }))} />
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowForm(false)} className="flex-1 border-slate-300 text-slate-900 bg-transparent">
              <X className="w-4 h-4 mr-1" /> Anuluj
            </Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}
              className="flex-1 bg-gradient-to-r from-cyan-600 to-blue-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              {editing ? 'Zapisz' : 'Utwórz'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
