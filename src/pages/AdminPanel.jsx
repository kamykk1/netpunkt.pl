import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { 
  LayoutDashboard, Plus, Eye, Users, Coins, TrendingUp, Loader2, 
  Pencil, Trash2, AlertTriangle, ArrowLeft, Gift, Settings, 
  Mail, ShoppingBag, Target, Zap, Shield, CreditCard, BarChart3,
  Crown, FileText, Flag, Gamepad2, Briefcase, Ticket, Landmark, ClipboardList, Building2, CalendarCheck, Store, BookOpen
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import AdminAdForm from '@/components/admin/AdminAdForm.jsx';
import AdminSettingsForm from '@/components/admin/AdminSettingsForm.jsx';
import AdminEmailCampaigns from '@/components/admin/AdminEmailCampaigns.jsx';
import AdminEmailTemplates from '@/components/admin/AdminEmailTemplates.jsx';
import AdminPartnerPrograms from '@/components/admin/AdminPartnerPrograms.jsx';
import AdminContestManager from '@/components/admin/AdminContestManager.jsx';
import AdminFinancialPointRules from '@/components/admin/AdminFinancialPointRules.jsx';
import AdminOfferwall from '@/components/admin/AdminOfferwall.jsx';
import AdminSponsoredTournaments from '@/components/admin/AdminSponsoredTournaments.jsx';
import AdminContactMessages from '@/components/admin/AdminContactMessages.jsx';
import AdminPayoutSchedule from '@/components/admin/AdminPayoutSchedule.jsx';
import AdminSubscriptions from '@/components/admin/AdminSubscriptions.jsx';
import AdminInvoices from '@/components/admin/AdminInvoices.jsx';
import AdminTransactionHistory from '@/components/admin/AdminTransactionHistory.jsx';
import AdminGameReports from '@/components/admin/AdminGameReports.jsx';
import AdminRecruitment from '@/components/admin/AdminRecruitment.jsx';
import AdminUsersList from '@/components/admin/AdminUsersList.jsx';
import AdminFortuneWheel from '@/components/admin/AdminFortuneWheel.jsx';
import AdminGameAnalytics from '@/components/admin/AdminGameAnalytics.jsx';
import AdminDailyBonus from '@/components/admin/AdminDailyBonus.jsx';
import AdminShopManager from '@/components/admin/AdminShopManager.jsx';
import AdminOrdersManager from '@/components/admin/AdminOrdersManager.jsx';
import AdminAffiliatePanel from '@/components/admin/AdminAffiliatePanel.jsx';
import AdminCashbackEngine from '@/components/admin/AdminCashbackEngine.jsx';
import AdminAppUpdater from '@/components/admin/AdminAppUpdater.jsx';
import AdminGuides from '@/components/admin/AdminGuides.jsx';

export default function AdminPanel() {
  const [showAdForm, setShowAdForm] = useState(false);
  const [editingAd, setEditingAd] = useState(null);
  const [deleteAd, setDeleteAd] = useState(null);
  const [activeTab, setActiveTab] = useState(() => sessionStorage.getItem('admin-active-tab') || 'messages');
  const queryClient = useQueryClient();

  const { data: user, isLoading: userLoading } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me()
  });

  const { data: ads = [], isLoading: adsLoading } = useQuery({
    queryKey: ['allAds'],
    queryFn: () => base44.entities.Advertisement.list('-created_date')
  });

  const { data: users = [] } = useQuery({
    queryKey: ['allUsers'],
    queryFn: () => base44.entities.User.list()
  });

  useEffect(() => {
    const handler = () => queryClient.invalidateQueries({ queryKey: ['allUsers'] });
    window.addEventListener('admin-points-updated', handler);
    return () => window.removeEventListener('admin-points-updated', handler);
  }, [queryClient]);

  const { data: paymentRequests = [] } = useQuery({
    queryKey: ['allPayments'],
    queryFn: () => base44.entities.PaymentRequest.list('-created_date')
  });

  const { data: allViews = [] } = useQuery({
    queryKey: ['allViews'],
    queryFn: () => base44.entities.AdView.list('-created_date', 100)
  });

  const { data: settings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list()
  });

  const { data: fraudScores = [] } = useQuery({
    queryKey: ['fraudScores'],
    queryFn: () => base44.entities.FraudScore.filter({}, '-score', 10)
  });

  const createAdMutation = useMutation({
    mutationFn: (data) => base44.entities.Advertisement.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allAds'] });
      setShowAdForm(false);
      toast.success('Reklama została utworzona!');
    }
  });

  const updateAdMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Advertisement.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allAds'] });
      setShowAdForm(false);
      setEditingAd(null);
      toast.success('Reklama została zaktualizowana!');
    }
  });

  const deleteAdMutation = useMutation({
    mutationFn: (id) => base44.entities.Advertisement.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allAds'] });
      setDeleteAd(null);
      toast.success('Reklama została usunięta!');
    }
  });

  const updatePaymentMutation = useMutation({
    mutationFn: ({ id, status }) => base44.entities.PaymentRequest.update(id, { 
      status,
      processed_date: new Date().toISOString()
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allPayments'] });
      toast.success('Status wypłaty zaktualizowany!');
    }
  });

  const updateUserMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.User.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allUsers'] });
      toast.success('Użytkownik zaktualizowany!');
    }
  });

  const getSetting = (key, defaultValue) => {
    const setting = settings.find(s => s.setting_key === key);
    return setting ? setting.setting_value : defaultValue;
  };

  const pointRate = parseFloat(getSetting('point_rate', '0.10'));
  const totalPointsEarned = allViews.reduce((sum, v) => sum + (v.reward_earned || 0), 0);
  const pendingPayments = paymentRequests.filter(p => p.status === 'pending');
  const totalUsers = users.length;
  const activeAds = ads.filter(a => a.status === 'active').length;

  const statusColors = {
    pending: 'bg-amber-100 text-amber-600 border-amber-500/30',
    active: 'bg-emerald-100 text-emerald-600 border-emerald-500/30',
    paused: 'bg-slate-500/20 text-slate-500 border-slate-500/30',
    completed: 'bg-blue-100 text-blue-600 border-blue-500/30',
    rejected: 'bg-red-100 text-red-500 border-red-500/30'
  };

  const adTypeLabels = {
    ptc: 'PTC',
    ptr: 'PTR',
    ptv: 'PTV',
    email: 'Email'
  };

  if (userLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
      </div>
    );
  }

  if (user?.role !== 'admin' && !user?.is_moderator) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <AlertTriangle className="w-16 h-16 mx-auto text-amber-500 mb-4" />
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Brak dostępu</h1>
          <p className="text-slate-500 mb-6">Nie masz uprawnień do tej strony.</p>
          <Link to={createPageUrl('Dashboard')}>
            <Button className="bg-purple-600 hover:bg-purple-700">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Wróć do panelu
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8"
        >
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Panel Administratora</h1>
            <p className="text-slate-500 mt-1">Zarządzaj platformą <Zap className="inline-block w-3.5 h-3.5 align-text-bottom text-purple-600" aria-hidden="true" />netpunkt.pl</p>
          </div>
          <Link to={createPageUrl('Dashboard')}>
            <Button variant="outline" className="border-purple-200 text-slate-600 hover:bg-purple-100 hover:text-slate-900 bg-transparent">
              <LayoutDashboard className="w-4 h-4 mr-2" />
              Panel użytkownika
            </Button>
          </Link>
        </motion.div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <Card className="bg-slate-200/500 border-purple-200">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-sm">Użytkownicy</p>
                  <p className="text-2xl font-bold text-slate-900">{totalUsers}</p>
                </div>
                <Users className="w-8 h-8 text-purple-600" />
              </div>
            </CardContent>
          </Card>
          <Card className="bg-slate-200/500 border-purple-200">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-sm">Aktywne reklamy</p>
                  <p className="text-2xl font-bold text-slate-900">{activeAds}</p>
                </div>
                <Eye className="w-8 h-8 text-cyan-600" />
              </div>
            </CardContent>
          </Card>
          <Card className="bg-slate-200/500 border-purple-200">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-sm">Punkty wypłacone</p>
                  <p className="text-2xl font-bold text-slate-900">{totalPointsEarned.toLocaleString()}</p>
                </div>
                <Coins className="w-8 h-8 text-yellow-600" />
              </div>
            </CardContent>
          </Card>
          <Card className="bg-slate-200/500 border-purple-200">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-sm">Wartość</p>
                  <p className="text-2xl font-bold text-emerald-600">{(totalPointsEarned * pointRate).toFixed(2)} zł</p>
                </div>
                <TrendingUp className="w-8 h-8 text-emerald-600" />
              </div>
            </CardContent>
          </Card>
          <Card className="bg-slate-200/500 border-purple-200">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-sm">Oczekujące wypłaty</p>
                  <p className="text-2xl font-bold text-amber-600">{pendingPayments.length}</p>
                </div>
                <CreditCard className="w-8 h-8 text-amber-600" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); sessionStorage.setItem('admin-active-tab', v); }} className="space-y-6">
          <TabsList className="bg-white border border-purple-200 p-1 flex-wrap h-auto">
            <TabsTrigger value="messages" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <Mail className="w-4 h-4 mr-2" /> Wiadomości
            </TabsTrigger>
            <TabsTrigger value="orders" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-500">
              <ShoppingBag className="w-4 h-4 mr-2" /> Zamówienia nagród
            </TabsTrigger>
            <TabsTrigger value="ads" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <Eye className="w-4 h-4 mr-2" /> Reklamy
            </TabsTrigger>
            <TabsTrigger value="payments" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <CreditCard className="w-4 h-4 mr-2" /> Wypłaty
            </TabsTrigger>
            <TabsTrigger value="users" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <Users className="w-4 h-4 mr-2" /> Użytkownicy
            </TabsTrigger>
            <TabsTrigger value="advertisers" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <TrendingUp className="w-4 h-4 mr-2" /> Reklamodawcy
            </TabsTrigger>
            <TabsTrigger value="emails" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <Mail className="w-4 h-4 mr-2" /> Kampanie Email
            </TabsTrigger>
            <TabsTrigger value="settings" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <Settings className="w-4 h-4 mr-2" /> Ustawienia
            </TabsTrigger>
            <TabsTrigger value="fraud" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <Shield className="w-4 h-4 mr-2" /> Anti-Fraud
            </TabsTrigger>
            <TabsTrigger value="templates" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <Mail className="w-4 h-4 mr-2" /> Szablony
            </TabsTrigger>
            <TabsTrigger value="partners" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <Users className="w-4 h-4 mr-2" /> Partnerzy
            </TabsTrigger>
            <TabsTrigger value="payouts" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <CreditCard className="w-4 h-4 mr-2" /> Harmonogram
            </TabsTrigger>
            <TabsTrigger value="subscriptions" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <Crown className="w-4 h-4 mr-2" /> Subskrypcje
            </TabsTrigger>
            <TabsTrigger value="invoices" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <FileText className="w-4 h-4 mr-2" /> Faktury
            </TabsTrigger>
            <TabsTrigger value="transactions" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <TrendingUp className="w-4 h-4 mr-2" /> Transakcje
            </TabsTrigger>
            <TabsTrigger value="recruitment" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <Briefcase className="w-4 h-4 mr-2" /> Rekrutacja
            </TabsTrigger>
            <TabsTrigger value="shop" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-500">
              <ShoppingBag className="w-4 h-4 mr-2" /> Sklep
            </TabsTrigger>
            <TabsTrigger value="wheel" className="data-[state=active]:bg-amber-500 data-[state=active]:text-slate-900 text-slate-500">
              <Gift className="w-4 h-4 mr-2" /> Koło Fortuny
            </TabsTrigger>
            <TabsTrigger value="game-analytics" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900 text-slate-500">
              <BarChart3 className="w-4 h-4 mr-2" /> Analityka Gier
            </TabsTrigger>
            <TabsTrigger value="financial-rules" className="data-[state=active]:bg-cyan-600 data-[state=active]:text-white text-slate-500">
              <Landmark className="w-4 h-4 mr-2" /> Punkty finansowe
            </TabsTrigger>
            <TabsTrigger value="contests" className="data-[state=active]:bg-amber-500 data-[state=active]:text-slate-900 text-slate-500">
              <Ticket className="w-4 h-4 mr-2" /> Konkursy
            </TabsTrigger>
            <TabsTrigger value="offerwall" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-500">
              <ClipboardList className="w-4 h-4 mr-2" /> Offerwall
            </TabsTrigger>
            <TabsTrigger value="daily-bonus" className="data-[state=active]:bg-teal-600 data-[state=active]:text-white text-slate-500">
              <CalendarCheck className="w-4 h-4 mr-2" /> Codzienny bonus
            </TabsTrigger>
            <TabsTrigger value="sponsored-tournaments" className="data-[state=active]:bg-amber-600 data-[state=active]:text-white text-slate-500">
              <Building2 className="w-4 h-4 mr-2" /> Sponsoring turniejów
            </TabsTrigger>
            <TabsTrigger value="affiliate" className="data-[state=active]:bg-orange-600 data-[state=active]:text-white text-slate-500">
              <ShoppingBag className="w-4 h-4 mr-2" /> AliExpress / Afiliacja
            </TabsTrigger>
            <TabsTrigger value="cashback-engine" className="data-[state=active]:bg-cyan-600 data-[state=active]:text-white text-slate-500">
              <Store className="w-4 h-4 mr-2" /> Cashback
            </TabsTrigger>
            <TabsTrigger value="guides" className="data-[state=active]:bg-slate-800 data-[state=active]:text-white text-slate-500">
              <BookOpen className="w-4 h-4 mr-2" /> Poradniki
            </TabsTrigger>
          </TabsList>

          {/* Messages Tab (default) */}
          <TabsContent value="messages">
            <div className="space-y-6">
              <AdminContactMessages />
              <Card className="bg-slate-200/500 border-purple-200">
                <CardHeader>
                  <CardTitle className="text-slate-900 flex items-center gap-2">
                    <Flag className="w-5 h-5 text-red-500" /> Zgłoszenia z Gier
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <AdminGameReports />
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Orders Tab */}
          <TabsContent value="orders">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900 flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-emerald-600" /> Zamówienia nagród
                </CardTitle>
              </CardHeader>
              <CardContent>
                <AdminOrdersManager />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Ads Tab */}
          <TabsContent value="ads">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-slate-900">Wszystkie reklamy</CardTitle>
                <Button
                  onClick={() => { setEditingAd(null); setShowAdForm(true); }}
                  className="bg-gradient-to-r from-purple-600 to-cyan-600"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Dodaj reklamę
                </Button>
              </CardHeader>
              <CardContent>
                {adsLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-purple-200">
                          <TableHead className="text-slate-500">Tytuł</TableHead>
                          <TableHead className="text-slate-500">Typ</TableHead>
                          <TableHead className="text-slate-500">Punkty</TableHead>
                          <TableHead className="text-slate-500">Wyświetlenia</TableHead>
                          <TableHead className="text-slate-500">Czas</TableHead>
                          <TableHead className="text-slate-500">Status</TableHead>
                          <TableHead className="text-slate-500">Akcje</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {ads.map((ad) => (
                          <TableRow key={ad.id} className="border-purple-200">
                            <TableCell className="text-slate-900 font-medium">{ad.title}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className="border-purple-200 text-purple-600">
                                {adTypeLabels[ad.ad_type] || 'PTC'}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-yellow-600">{ad.points_reward} pkt</TableCell>
                            <TableCell className="text-slate-600">{ad.current_views || 0} / {ad.max_views}</TableCell>
                            <TableCell className="text-slate-600">{ad.view_duration || 30}s</TableCell>
                            <TableCell>
                              <Badge className={statusColors[ad.status]}>{ad.status}</Badge>
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-purple-200 text-slate-900 hover:bg-purple-100"
                                  onClick={() => { setEditingAd(ad); setShowAdForm(true); }}
                                >
                                  <Pencil className="w-4 h-4" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-red-500/30 text-red-500 hover:bg-red-100"
                                  onClick={() => setDeleteAd(ad)}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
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
          </TabsContent>

          {/* Payments Tab */}
          <TabsContent value="payments">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900">Wnioski o wypłatę</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-purple-200">
                        <TableHead className="text-slate-500">Użytkownik</TableHead>
                        <TableHead className="text-slate-500">Punkty</TableHead>
                        <TableHead className="text-slate-500">Wartość</TableHead>
                        <TableHead className="text-slate-500">Metoda</TableHead>
                        <TableHead className="text-slate-500">Status</TableHead>
                        <TableHead className="text-slate-500">Data</TableHead>
                        <TableHead className="text-slate-500">Akcje</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paymentRequests.map((req) => (
                        <TableRow key={req.id} className="border-purple-200">
                          <TableCell className="text-slate-900">{req.user_email}</TableCell>
                          <TableCell className="text-yellow-600">{req.amount} pkt</TableCell>
                          <TableCell className="text-emerald-600">{(req.amount * pointRate).toFixed(2)} zł</TableCell>
                          <TableCell className="text-slate-600 capitalize">{req.payment_method}</TableCell>
                          <TableCell>
                            <Badge className={statusColors[req.status]}>{req.status}</Badge>
                          </TableCell>
                          <TableCell className="text-slate-500">
                            {new Date(req.created_date).toLocaleDateString('pl-PL')}
                          </TableCell>
                          <TableCell>
                            {req.status === 'pending' && (
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  className="bg-emerald-600 hover:bg-emerald-700"
                                  onClick={() => updatePaymentMutation.mutate({ id: req.id, status: 'approved' })}
                                >
                                  Zatwierdź
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-red-500/30 text-red-500"
                                  onClick={() => updatePaymentMutation.mutate({ id: req.id, status: 'rejected' })}
                                >
                                  Odrzuć
                                </Button>
                              </div>
                            )}
                            {req.status === 'approved' && (
                              <Button
                                size="sm"
                                className="bg-purple-600 hover:bg-purple-700"
                                onClick={() => updatePaymentMutation.mutate({ id: req.id, status: 'paid' })}
                              >
                                Wypłacono
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Users Tab - Free users only */}
          <TabsContent value="users">
            <AdminUsersList users={users.filter(u => !u.is_advertiser)} updateUserMutation={updateUserMutation} title="Użytkownicy Free" />
          </TabsContent>

          {/* Advertisers Tab */}
          <TabsContent value="advertisers">
            <AdminUsersList users={users.filter(u => u.is_advertiser)} updateUserMutation={updateUserMutation} title="Reklamodawcy" showAdvertiserBadge />
          </TabsContent>

          {/* Email Campaigns Tab */}
          <TabsContent value="emails">
            <AdminEmailCampaigns />
          </TabsContent>

          {/* Settings Tab */}
          <TabsContent value="settings">
            <div className="space-y-6 mb-6">
              <AdminAppUpdater />
            </div>
            <AdminSettingsForm settings={settings} />
          </TabsContent>

          {/* Fraud Tab */}
          <TabsContent value="fraud">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900 flex items-center gap-2">
                  <Shield className="w-5 h-5 text-red-500" />
                  Wykryte zagrożenia
                </CardTitle>
              </CardHeader>
              <CardContent>
                {fraudScores.length > 0 ? (
                  <div className="space-y-4">
                    {fraudScores.map((fs) => {
                      const userData = users.find(u => u.id === fs.user_id);
                      return (
                        <div key={fs.id} className="p-4 rounded-xl bg-red-100 border border-red-500/30">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-slate-900 font-medium">{userData?.email || fs.user_id}</p>
                              <p className="text-slate-500 text-sm">Score: {fs.score}/100</p>
                            </div>
                            <Badge className={
                              fs.score >= 80 ? 'bg-red-500' :
                              fs.score >= 50 ? 'bg-orange-500' :
                              'bg-amber-500'
                            }>
                              {fs.score >= 80 ? 'critical' : fs.score >= 50 ? 'high' : 'medium'}
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-8 text-slate-500">
                    <Shield className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>Brak wykrytych zagrożeń</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Email Templates Tab */}
          <TabsContent value="templates">
            <AdminEmailTemplates />
          </TabsContent>

          {/* Partner Programs Tab */}
          <TabsContent value="partners">
            <AdminPartnerPrograms />
          </TabsContent>

          {/* Contests Tab */}
          <TabsContent value="contests">
            <AdminContestManager />
          </TabsContent>

          {/* Financial Point Rules Tab */}
          <TabsContent value="financial-rules">
            <AdminFinancialPointRules />
          </TabsContent>

          {/* Offerwall Tab */}
          <TabsContent value="offerwall">
            <AdminOfferwall />
          </TabsContent>

          {/* Sponsored Tournaments Tab */}
          <TabsContent value="sponsored-tournaments">
            <AdminSponsoredTournaments />
          </TabsContent>

          {/* Payouts Schedule Tab */}
          <TabsContent value="payouts">
            <AdminPayoutSchedule paymentRequests={paymentRequests} users={users} />
          </TabsContent>

          {/* Subscriptions Tab */}
          <TabsContent value="subscriptions">
            <AdminSubscriptions />
          </TabsContent>

          {/* Invoices Tab */}
          <TabsContent value="invoices">
            <AdminInvoices />
          </TabsContent>

          {/* Transactions Tab */}
          <TabsContent value="transactions">
            <AdminTransactionHistory />
          </TabsContent>

          {/* Recruitment Tab */}
          <TabsContent value="recruitment">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900 flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-purple-600" /> Zarządzanie rekrutacją
                </CardTitle>
              </CardHeader>
              <CardContent>
                <AdminRecruitment />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Shop Tab */}
          <TabsContent value="shop">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900 flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-emerald-600" /> Zarządzanie sklepem
                </CardTitle>
              </CardHeader>
              <CardContent>
                <AdminShopManager />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Affiliate Tab */}
          <TabsContent value="affiliate">
            <AdminAffiliatePanel />
          </TabsContent>

          {/* Cashback Engine Tab */}
          <TabsContent value="cashback-engine">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900 flex items-center gap-2">
                  <Store className="w-5 h-5 text-cyan-600" /> System Cashback i Kuponów
                </CardTitle>
              </CardHeader>
              <CardContent>
                <AdminCashbackEngine />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Guides Tab */}
          <TabsContent value="guides">
            <AdminGuides />
          </TabsContent>

          {/* Fortune Wheel Tab */}
          <TabsContent value="wheel">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900 flex items-center gap-2">
                  <Gift className="w-5 h-5 text-amber-600" /> Koło Fortuny — konfiguracja
                </CardTitle>
              </CardHeader>
              <CardContent>
                <AdminFortuneWheel settings={settings} />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Daily Bonus Tab */}
          <TabsContent value="daily-bonus">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900 flex items-center gap-2">
                  <CalendarCheck className="w-5 h-5 text-teal-600" /> Codzienny bonus — konfiguracja
                </CardTitle>
              </CardHeader>
              <CardContent>
                <AdminDailyBonus settings={settings} />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Game Analytics Tab */}
          <TabsContent value="game-analytics">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-purple-600" /> Analityka Gier Multiplayer
                </CardTitle>
              </CardHeader>
              <CardContent>
                <AdminGameAnalytics />
              </CardContent>
            </Card>
          </TabsContent>

        </Tabs>
      </div>

      {/* Ad Form Modal */}
      <AdminAdForm
        isOpen={showAdForm}
        onClose={() => { setShowAdForm(false); setEditingAd(null); }}
        onSubmit={(data) => {
          if (editingAd) {
            updateAdMutation.mutate({ id: editingAd.id, data });
          } else {
            createAdMutation.mutate(data);
          }
        }}
        editingAd={editingAd}
        isLoading={createAdMutation.isPending || updateAdMutation.isPending}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteAd} onOpenChange={() => setDeleteAd(null)}>
        <AlertDialogContent className="bg-white border-purple-200">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-900">Usuń reklamę</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-500">
              Czy na pewno chcesz usunąć "{deleteAd?.title}"? Tej operacji nie można cofnąć.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-purple-200 text-slate-900">Anuluj</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteAdMutation.mutate(deleteAd?.id)}
              className="bg-red-600 hover:bg-red-700"
            >
              Usuń
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}