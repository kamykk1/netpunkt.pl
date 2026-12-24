import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AdminSwitch } from '@/components/admin/AdminToggle';
import { fetchAdminUserProfiles } from '@/lib/adminUsersClient';
import { adminSetAdvertiserSubscription } from '@/lib/adminSubscriptionsClient';
import {
  Crown, Users, Search, Pencil, Loader2, Calendar,
} from 'lucide-react';

/** Zgodne z `_normalize_advertiser_plan` w bazie. */
const ADVERTISER_PLANS = [
  { id: 'starter', name: 'Starter', price: 49 },
  { id: 'pro', name: 'Pro', price: 149 },
  { id: 'business', name: 'Business', price: 299 },
  { id: 'enterprise', name: 'Enterprise', price: 499 },
];

export default function AdminSubscriptions() {
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [newPlan, setNewPlan] = useState('starter');
  const [expiryDate, setExpiryDate] = useState('');
  const [isAdvertiser, setIsAdvertiser] = useState(true);
  const queryClient = useQueryClient();

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['allUsers'],
    queryFn: () => fetchAdminUserProfiles(500),
  });

  const updateSubscriptionMutation = useMutation({
    mutationFn: (payload) => adminSetAdvertiserSubscription(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allUsers'] });
      toast.success('Subskrypcja reklamodawcy zaktualizowana');
      setShowModal(false);
      setEditingUser(null);
    },
    onError: (err) => {
      toast.error(err?.message || 'Nie udało się zapisać subskrypcji');
    },
  });

  const advertisers = users.filter((u) => u.is_advertiser || u.advertiser_plan);

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !searchQuery ||
      u.email?.toLowerCase().includes(q) ||
      u.login?.toLowerCase().includes(q) ||
      u.full_name?.toLowerCase().includes(q);
    const isAdv = u.is_advertiser || u.advertiser_plan;
    return matchesSearch && (searchQuery ? true : isAdv);
  });

  const stats = {
    advertisers: advertisers.length,
    starter: advertisers.filter((u) => u.advertiser_plan === 'starter').length,
    pro: advertisers.filter((u) => u.advertiser_plan === 'pro').length,
    enterprise: advertisers.filter(
      (u) => u.advertiser_plan === 'enterprise' || u.advertiser_plan === 'business',
    ).length,
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    setNewPlan(user.advertiser_plan || 'starter');
    setIsAdvertiser(user.is_advertiser !== false && !!user.advertiser_plan);
    const exp = user.advertiser_plan_expires;
    setExpiryDate(exp ? String(exp).slice(0, 10) : '');
    setShowModal(true);
  };

  const handleSave = () => {
    if (!editingUser) return;
    updateSubscriptionMutation.mutate({
      userId: editingUser.id,
      plan: newPlan,
      expiresAt: expiryDate ? new Date(`${expiryDate}T23:59:59`).toISOString() : null,
      isAdvertiser,
    });
  };

  const getPlanBadge = (planId) => {
    const plan = ADVERTISER_PLANS.find((p) => p.id === planId);
    const colors = {
      starter: 'bg-slate-500',
      pro: 'bg-purple-500',
      business: 'bg-blue-500',
      enterprise: 'bg-yellow-500',
    };
    return (
      <Badge className={colors[planId] || 'bg-slate-500'}>
        <Crown className="w-3 h-3 mr-1" />
        {plan?.name || planId || 'Brak planu'}
      </Badge>
    );
  };

  const isExpired = (date) => {
    if (!date) return false;
    return new Date(date) < new Date();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Reklamodawcy', value: stats.advertisers, icon: Users, color: 'text-cyan-600' },
          { label: 'Starter', value: stats.starter, icon: Crown, color: 'text-slate-500' },
          { label: 'Pro', value: stats.pro, icon: Crown, color: 'text-purple-600' },
          { label: 'Enterprise+', value: stats.enterprise, icon: Crown, color: 'text-yellow-600' },
        ].map((stat, i) => (
          <Card key={i} className="bg-slate-200/500 border-purple-200">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-xs">{stat.label}</p>
                  <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                </div>
                <stat.icon className={`w-8 h-8 ${stat.color} opacity-50`} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader className="pb-3">
          <CardTitle className="text-slate-900">Plany reklamodawcy</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {ADVERTISER_PLANS.map((plan) => {
              const count = advertisers.filter((u) => u.advertiser_plan === plan.id).length;
              return (
                <div key={plan.id} className="p-4 rounded-xl bg-slate-100/80 border border-purple-200">
                  <motionTitle plan={plan} count={count} />
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row justify-between gap-4">
            <CardTitle className="text-slate-900">Zarządzanie subskrypcjami reklamodawców</CardTitle>
            <motionSearch searchQuery={searchQuery} setSearchQuery={setSearchQuery} />
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
            </div>
          ) : filteredUsers.length === 0 ? (
            <p className="text-slate-500 text-sm py-6 text-center">
              Brak reklamodawców. Wpisz login lub e-mail w wyszukiwarkę, aby przypisać plan dowolnemu użytkownikowi.
            </p>
          ) : (
            <motionUserList
              filteredUsers={filteredUsers}
              getPlanBadge={getPlanBadge}
              isExpired={isExpired}
              openEditModal={openEditModal}
            />
          )}
        </CardContent>
      </Card>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="bg-white border-purple-200 text-slate-900">
          <DialogHeader>
            <DialogTitle>Subskrypcja reklamodawcy</DialogTitle>
          </DialogHeader>
          {editingUser && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-100/80 rounded-lg">
                <p className="text-slate-900 font-medium">{editingUser.full_name || editingUser.login || '—'}</p>
                <p className="text-slate-500 text-sm">{editingUser.email}</p>
              </div>

              <div className="flex items-center justify-between gap-4">
                <Label className="text-slate-600">Konto reklamodawcy aktywne</Label>
                <AdminSwitch checked={isAdvertiser} onCheckedChange={setIsAdvertiser} />
              </div>

              {isAdvertiser && (
                <>
                  <div className="space-y-2">
                    <Label className="text-slate-600">Plan</Label>
                    <Select value={newPlan} onValueChange={setNewPlan}>
                      <SelectTrigger className="bg-slate-100 border-purple-200 text-slate-900">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-purple-200">
                        {ADVERTISER_PLANS.map((plan) => (
                          <SelectItem key={plan.id} value={plan.id}>
                            {plan.name} — {plan.price} zł/mies.
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-600">Data wygaśnięcia (opcjonalnie)</Label>
                    <Input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="bg-slate-100 border-purple-200 text-slate-900"
                    />
                  </div>
                </>
              )}

              <div className="flex gap-3 pt-4">
                <Button variant="outline" onClick={() => setShowModal(false)} className="flex-1 border-slate-300">
                  Anuluj
                </Button>
                <Button
                  onClick={handleSave}
                  disabled={updateSubscriptionMutation.isPending}
                  className="flex-1 bg-purple-600"
                >
                  {updateSubscriptionMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                  Zapisz
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function motionTitle({ plan, count }) {
  return (
    <>
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-slate-900 font-semibold">{plan.name}</h4>
        <span className="text-purple-600 font-bold">{plan.price} zł</span>
      </div>
      <p className="text-3xl font-bold text-slate-900 mb-2">{count}</p>
      <p className="text-slate-500 text-sm">aktywnych</p>
    </>
  );
}

function motionSearch({ searchQuery, setSearchQuery }) {
  return (
    <div className="relative w-64">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
      <Input
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Szukaj reklamodawcy..."
        className="pl-10 bg-slate-100 border-purple-200 text-slate-900"
      />
    </div>
  );
}

function motionUserList({ filteredUsers, getPlanBadge, isExpired, openEditModal }) {
  return (
    <div className="space-y-2">
      {filteredUsers.slice(0, 50).map((user) => (
        <div
          key={user.id}
          className="flex items-center justify-between p-3 rounded-lg bg-slate-100/80 hover:bg-slate-100 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-600 to-cyan-500 flex items-center justify-center text-white font-bold shrink-0">
              {user.full_name?.[0] || user.email?.[0] || '?'}
            </div>
            <div className="min-w-0">
              <p className="text-slate-900 font-medium truncate">{user.full_name || user.login || '—'}</p>
              <p className="text-slate-500 text-sm truncate">{user.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {getPlanBadge(user.advertiser_plan)}
            {user.advertiser_plan_expires && (
              <Badge
                className={
                  isExpired(user.advertiser_plan_expires)
                    ? 'bg-red-100 text-red-500'
                    : 'bg-slate-500/20 text-slate-500'
                }
              >
                <Calendar className="w-3 h-3 mr-1" />
                {isExpired(user.advertiser_plan_expires)
                  ? 'Wygasła'
                  : new Date(user.advertiser_plan_expires).toLocaleDateString('pl-PL')}
              </Badge>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => openEditModal(user)}
              className="border-purple-200 text-purple-600"
            >
              <Pencil className="w-4 h-4" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}