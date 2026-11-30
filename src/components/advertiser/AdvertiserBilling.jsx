import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { 
  CreditCard, Plus, FileText, Download, Loader2, 
  CheckCircle, Clock, XCircle, BarChart3
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import BillingReports from './BillingReports.jsx';
import { sendNotification } from '@/components/notifications/notificationHelpers.jsx';

export default function AdvertiserBilling({ user }) {
  const [showTopUp, setShowTopUp] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('');
  const queryClient = useQueryClient();

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ['advertiserInvoices', user?.id],
    queryFn: () => base44.entities.Invoice.filter({ user_id: user?.id }, '-created_date'),
    enabled: !!user?.id
  });

  const topUpMutation = useMutation({
    mutationFn: async (amount) => {
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) throw new Error('Nie jesteś zalogowany');

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/proxy-advertiser-topup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.session.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ amount }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `Błąd ${res.status}`);

      // Low balance warning after top-up if still below threshold
      if ((json.new_balance || 0) < 5000) {
        await sendNotification({
          userId: user.id, userEmail: user.email,
          type: 'campaign_budget_low',
          title: 'Niskie saldo konta reklamodawcy',
          message: `Twoje saldo wynosi ${((json.new_balance / 100)).toFixed(2)} zł. Doładuj konto, aby kampanie działały bez przerw.`,
          sendEmail: true
        });
      }
      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      queryClient.invalidateQueries({ queryKey: ['advertiserInvoices'] });
      setShowTopUp(false);
      setTopUpAmount('');
      toast.success('Konto doładowane!');
    }
  });

  const statusConfig = {
    draft: { color: 'bg-slate-500/20 text-slate-500', label: 'Szkic' },
    issued: { color: 'bg-blue-100 text-blue-600', label: 'Wystawiona' },
    paid: { color: 'bg-emerald-100 text-emerald-600', label: 'Opłacona' },
    cancelled: { color: 'bg-red-100 text-red-500', label: 'Anulowana' },
  };

  return (
    <div className="space-y-6">
      <Tabs defaultValue="overview">
        <TabsList className="bg-white border border-purple-200 mb-4">
          <TabsTrigger value="overview" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
            <CreditCard className="w-4 h-4 mr-2" /> Saldo i faktury
          </TabsTrigger>
          <TabsTrigger value="reports" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
            <BarChart3 className="w-4 h-4 mr-2" /> Raporty finansowe
          </TabsTrigger>
        </TabsList>
        <TabsContent value="reports">
          <BillingReports user={user} />
        </TabsContent>
        <TabsContent value="overview">
      {/* Balance & Top Up */}
      <Card className="bg-gradient-to-r from-purple-500/20 to-cyan-500/20 border-purple-200">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <p className="text-slate-500 mb-1">Saldo konta reklamodawcy</p>
              <p className="text-4xl font-bold text-slate-900">
                {((user?.advertiser_balance || 0) / 100).toFixed(2)} zł
              </p>
            </div>
            <Button
              onClick={() => setShowTopUp(true)}
              className="bg-gradient-to-r from-purple-600 to-cyan-600"
            >
              <Plus className="w-4 h-4 mr-2" />
              Doładuj konto
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Company Data */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900">Dane do faktur</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label className="text-slate-500">Nazwa firmy</Label>
              <p className="text-slate-900">{user?.advertiser_company_name || '—'}</p>
            </div>
            <div>
              <Label className="text-slate-500">NIP</Label>
              <p className="text-slate-900">{user?.advertiser_nip || '—'}</p>
            </div>
            <div className="md:col-span-2">
              <Label className="text-slate-500">Adres</Label>
              <p className="text-slate-900">{user?.advertiser_address || '—'}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Invoices */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-cyan-600" />
            Historia faktur
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
            </div>
          ) : invoices.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow className="border-purple-200">
                  <TableHead className="text-slate-500">Nr faktury</TableHead>
                  <TableHead className="text-slate-500">Data</TableHead>
                  <TableHead className="text-slate-500">Kwota netto</TableHead>
                  <TableHead className="text-slate-500">VAT</TableHead>
                  <TableHead className="text-slate-500">Brutto</TableHead>
                  <TableHead className="text-slate-500">Status</TableHead>
                  <TableHead className="text-slate-500">Akcje</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((inv) => {
                  const config = statusConfig[inv.status] || statusConfig.draft;
                  return (
                    <TableRow key={inv.id} className="border-purple-200">
                      <TableCell className="text-slate-900">{inv.invoice_number || `FV/${inv.id.slice(0, 8)}`}</TableCell>
                      <TableCell className="text-slate-600">
                        {inv.issue_date || new Date(inv.created_date).toLocaleDateString('pl-PL')}
                      </TableCell>
                      <TableCell className="text-slate-900">{((inv.subtotal || 0) / 100).toFixed(2)} zł</TableCell>
                      <TableCell className="text-slate-500">{((inv.vat_amount || 0) / 100).toFixed(2)} zł</TableCell>
                      <TableCell className="text-emerald-600 font-bold">{((inv.total || 0) / 100).toFixed(2)} zł</TableCell>
                      <TableCell>
                        <Badge className={config.color}>{config.label}</Badge>
                      </TableCell>
                      <TableCell>
                        {inv.pdf_url && (
                          <Button size="sm" variant="outline" className="border-purple-200 text-slate-900">
                            <Download className="w-4 h-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8 text-slate-500">
              <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>Brak faktur</p>
            </div>
          )}
        </CardContent>
      </Card>

        </TabsContent>
      </Tabs>
      {/* Top Up Modal */}
      <Dialog open={showTopUp} onOpenChange={setShowTopUp}>
        <DialogContent className="sm:max-w-md bg-white border-purple-200">
          <DialogHeader>
            <DialogTitle className="text-slate-900">Doładuj konto</DialogTitle>
            <DialogDescription className="text-slate-500">
              Wybierz kwotę doładowania
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-3 gap-2">
              {[50, 100, 200, 500, 1000, 2000].map((amount) => (
                <Button
                  key={amount}
                  variant="outline"
                  className={`border-purple-200 text-slate-900 ${topUpAmount === amount.toString() ? 'bg-purple-100 border-purple-500' : 'bg-transparent'}`}
                  onClick={() => setTopUpAmount(amount.toString())}
                >
                  {amount} zł
                </Button>
              ))}
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Lub wpisz kwotę</Label>
              <Input
                type="number"
                min="10"
                step="0.01"
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900"
                placeholder="Kwota w zł"
              />
            </div>
            <Button
              onClick={() => topUpMutation.mutate(topUpAmount)}
              disabled={!topUpAmount || parseFloat(topUpAmount) < 10 || topUpMutation.isPending}
              className="w-full bg-gradient-to-r from-purple-600 to-cyan-600"
            >
              {topUpMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <CreditCard className="w-4 h-4 mr-2" />
              )}
              Doładuj {topUpAmount ? `${topUpAmount} zł` : ''}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}