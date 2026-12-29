import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  Mail, Plus, Send, Eye, MousePointer,
  Loader2, Pencil, Trash2, Users, Target, FileText,
} from 'lucide-react';
import { navigateAdminTab } from '@/lib/adminPanelNav';

export default function AdminEmailCampaigns() {
  const [showForm, setShowForm] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [recipientPreview, setRecipientPreview] = useState(null);
  const [countingRecipients, setCountingRecipients] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    subject: '',
    content: '',
    template_id: '',
    points_reward: '',
    target_segment: 'all',
    partner_slug: '',
  });
  const queryClient = useQueryClient();

  const { data: programs = [] } = useQuery({
    queryKey: ['partnerProgramsForCampaigns'],
    queryFn: async () => {
      const { data } = await supabase.from('partner_programs_catalog').select('slug, name').order('name');
      return data ?? [];
    },
  });

  const { data: campaigns = [], isLoading } = useQuery({
    queryKey: ['emailCampaigns'],
    queryFn: () => base44.entities.EmailCampaign.list('-created_date')
  });

  const { data: emailTemplates = [] } = useQuery({
    queryKey: ['emailTemplatesForCampaigns'],
    queryFn: () => base44.entities.EmailTemplate.list(),
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.EmailCampaign.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['emailCampaigns'] });
      setShowForm(false);
      resetForm();
      toast.success('Kampania utworzona!');
    },
    onError: (e) => toast.error(e?.message || 'Nie udało się utworzyć kampanii'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.EmailCampaign.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['emailCampaigns'] });
      setShowForm(false);
      setEditingCampaign(null);
      resetForm();
      toast.success('Kampania zaktualizowana!');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.EmailCampaign.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['emailCampaigns'] });
      toast.success('Kampania usunięta!');
    }
  });

  const sendMutation = useMutation({
    mutationFn: async (campaign) => {
      const { data: session } = await supabase.auth.getSession();
      const { callEdgeFunction } = await import('@/lib/functionsHttp');
      return callEdgeFunction('/functions/v1/send-campaign', {
        method: 'POST',
        token: session?.access_token ?? '',
        body: { campaign_id: campaign.id },
      });
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['emailCampaigns'] });
      toast.success(`Kampania wysłana do ${result?.sent ?? 0} odbiorców!`);
    },
    onError: (e) => toast.error(e.message || 'Błąd wysyłki'),
  });

  const countRecipients = async () => {
    const id = editingCampaign?.id;
    if (!id) {
      toast.info('Zapisz kampanię jako szkic, potem policz odbiorców.');
      return;
    }
    setCountingRecipients(true);
    setRecipientPreview(null);
    try {
      const { data, error } = await supabase.rpc('admin_count_campaign_recipients', {
        p_campaign_id: id,
      });
      if (error) throw error;
      setRecipientPreview(data ?? 0);
      toast.success(`Szacowana liczba odbiorców: ${data ?? 0}`);
    } catch (err) {
      toast.error(err?.message || 'Nie udało się policzyć odbiorców.');
    } finally {
      setCountingRecipients(false);
    }
  };

  const resetForm = () => {
    setRecipientPreview(null);
    setFormData({
      title: '',
      subject: '',
      content: '',
      template_id: '',
      points_reward: '',
      target_segment: 'all',
      partner_slug: '',
    });
  };

  const applyTemplateById = (templateId) => {
    if (!templateId) return;
    const tpl = emailTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    setFormData((p) => ({
      ...p,
      template_id: templateId,
      subject: tpl.subject_pl || tpl.subject || p.subject,
      content: tpl.body_pl || tpl.html_content || p.content,
    }));
    toast.success('Wstawiono treść szablonu (PL).');
  };

  const handleEdit = (campaign) => {
    setEditingCampaign(campaign);
    setFormData({
      title: campaign.title || campaign.name || '',
      subject: campaign.subject || '',
      content: campaign.content || '',
      template_id: campaign.template_id || '',
      points_reward: campaign.points_reward || '',
      target_segment: campaign.target_segment || 'all',
      partner_slug: campaign.partner_slug || '',
    });
    setShowForm(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const hasBody = String(formData.content || '').trim().length > 0 || String(formData.template_id || '').trim();
    if (!hasBody) {
      toast.error('Dodaj treść HTML lub wybierz szablon z listy.');
      return;
    }
    const data = {
      name: formData.title,
      subject: formData.subject,
      content: formData.content || null,
      template_id: formData.template_id || null,
      points_reward: parseInt(formData.points_reward, 10) || 0,
      status: 'draft',
      target_segment: formData.target_segment || 'all',
      partner_slug:
        formData.target_segment === 'confirmed_partners' && formData.partner_slug
          ? formData.partner_slug
          : null,
    };

    if (editingCampaign) {
      updateMutation.mutate({ id: editingCampaign.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const statusColors = {
    draft: 'bg-slate-500/20 text-slate-500',
    scheduled: 'bg-blue-100 text-blue-600',
    sending: 'bg-amber-100 text-amber-600',
    sent: 'bg-emerald-100 text-emerald-600',
    paused: 'bg-red-100 text-red-500',
  };

  const statusLabels = {
    draft: 'Szkic',
    scheduled: 'Zaplanowana',
    sending: 'Wysyłanie...',
    sent: 'Wysłana',
    paused: 'Wstrzymana',
  };

  return (
    <div className="space-y-6">
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Mail className="w-5 h-5 text-cyan-600" />
            Kampanie Email
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="border-purple-200 text-purple-700"
              onClick={() => navigateAdminTab('templates')}
            >
              <FileText className="w-4 h-4 mr-2" />
              Szablony e-mail
            </Button>
            <Button
              onClick={() => { setEditingCampaign(null); resetForm(); setShowForm(true); }}
              className="bg-gradient-to-r from-purple-600 to-cyan-600"
            >
              <Plus className="w-4 h-4 mr-2" />
              Nowa kampania
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
            </div>
          ) : campaigns.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-purple-200">
                    <TableHead className="text-slate-500">Tytuł</TableHead>
                    <TableHead className="text-slate-500">netPunktów</TableHead>
                    <TableHead className="text-slate-500">Wysłano</TableHead>
                    <TableHead className="text-slate-500">Otwarte</TableHead>
                    <TableHead className="text-slate-500">Kliknięcia</TableHead>
                    <TableHead className="text-slate-500">Status</TableHead>
                    <TableHead className="text-slate-500">Akcje</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {campaigns.map((campaign) => (
                    <TableRow key={campaign.id} className="border-purple-200">
                      <TableCell className="text-slate-900 font-medium">{campaign.name || campaign.title}</TableCell>
                      <TableCell className="text-yellow-600">{campaign.points_reward ?? 0} netPunktów</TableCell>
                      <TableCell className="text-slate-600">{campaign.sent_count || 0}</TableCell>
                      <TableCell className="text-slate-600">
                        <span className="flex items-center gap-1">
                          <Eye className="w-4 h-4" /> {campaign.open_count ?? campaign.opened_count ?? 0}
                        </span>
                      </TableCell>
                      <TableCell className="text-slate-600">
                        <span className="flex items-center gap-1 text-slate-400" title="Śledzenie kliknięć — wkrótce">
                          <MousePointer className="w-4 h-4" /> —
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge className={statusColors[campaign.status]}>
                          {statusLabels[campaign.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          {campaign.status === 'draft' && (
                            <Button
                              size="sm"
                              className="bg-emerald-600 hover:bg-emerald-700"
                              onClick={() => sendMutation.mutate(campaign)}
                              disabled={sendMutation.isPending}
                            >
                              {sendMutation.isPending ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Send className="w-4 h-4" />
                              )}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-purple-200 text-slate-900"
                            onClick={() => handleEdit(campaign)}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-red-500/30 text-red-500"
                            onClick={() => deleteMutation.mutate(campaign.id)}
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
          ) : (
            <div className="text-center py-8 text-slate-500">
              <Mail className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>Brak kampanii email</p>
              <p className="text-sm">Utwórz pierwszą kampanię, aby wysyłać punktowane maile</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Form Modal */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="sm:max-w-lg bg-white border-purple-200 text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-slate-900">
              {editingCampaign ? 'Edytuj kampanię' : 'Nowa kampania email'}
            </DialogTitle>
            <DialogDescription className="text-slate-500">
              Użytkownicy otrzymają punkty za przeczytanie wiadomości. Możesz użyć szablonu z zakładki Szablony emaili
              (znaczniki {'{{login}}'}, {'{{points_balance}}'} itd. są podstawiane przy wysyłce).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-slate-600">Szablon (opcjonalnie)</Label>
              <select
                value={formData.template_id}
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) {
                    setFormData((p) => ({ ...p, template_id: '' }));
                    return;
                  }
                  applyTemplateById(id);
                }}
                className="w-full rounded-md border border-purple-200 bg-slate-100 px-3 py-2 text-sm text-slate-900"
              >
                <option value="">— Własna treść HTML —</option>
                {emailTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.template_key || t.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-600">Tytuł kampanii *</Label>
              <Input
                value={formData.title}
                onChange={(e) => setFormData(p => ({ ...p, title: e.target.value }))}
                className="bg-slate-100 border-purple-200 text-slate-900"
                required
              />
            </div>

            <div className="space-y-2">
              <Label className="text-slate-600">Temat emaila *</Label>
              <Input
                value={formData.subject}
                onChange={(e) => setFormData(p => ({ ...p, subject: e.target.value }))}
                className="bg-slate-100 border-purple-200 text-slate-900"
                required
              />
            </div>

            <div className="space-y-2">
              <Label className="text-slate-600">Treść (HTML) — wymagane bez szablonu</Label>
              <Textarea
                value={formData.content}
                onChange={(e) => setFormData(p => ({ ...p, content: e.target.value }))}
                className="bg-slate-100 border-purple-200 text-slate-900"
                rows={6}
                placeholder="Możesz edytować treść po wyborze szablonu lub wkleić własny HTML."
              />
            </div>

            <div className="space-y-2">
              <Label className="text-slate-600">Nagroda (punkty) *</Label>
              <Input
                type="number"
                min="1"
                value={formData.points_reward}
                onChange={(e) => setFormData(p => ({ ...p, points_reward: e.target.value }))}
                className="bg-slate-100 border-purple-200 text-slate-900"
                required
              />
            </div>

            <div className="space-y-2">
              <Label className="text-slate-600 flex items-center gap-1.5"><Target className="w-4 h-4 text-cyan-600" /> Grupa docelowa</Label>
              <select
                value={formData.target_segment}
                onChange={(e) => {
                  setRecipientPreview(null);
                  setFormData((p) => ({ ...p, target_segment: e.target.value }));
                }}
                className="w-full bg-slate-100 border border-purple-200 text-slate-900 rounded-md px-3 py-2"
              >
                <option value="all">Wszyscy użytkownicy</option>
                <option value="confirmed_partners">Użytkownicy z potwierdzonymi transakcjami partnerskimi</option>
                <option value="advertisers">Tylko reklamodawcy</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-cyan-200 text-cyan-800"
                onClick={countRecipients}
                disabled={countingRecipients || !editingCampaign?.id}
              >
                {countingRecipients ? (
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                ) : (
                  <Users className="w-4 h-4 mr-1" />
                )}
                Policz odbiorców
              </Button>
              {recipientPreview != null && (
                <span className="text-sm text-slate-600">
                  Odbiorców: <strong>{recipientPreview}</strong>
                </span>
              )}
              {!editingCampaign?.id && (
                <span className="text-xs text-slate-500">Zapisz szkic, aby policzyć grupę docelową.</span>
              )}
            </div>

            {formData.target_segment === 'confirmed_partners' && (
              <div className="space-y-2">
                <Label className="text-slate-600">Program partnerski (opcjonalnie — puste = wszyscy partnerzy)</Label>
                <select
                  value={formData.partner_slug}
                  onChange={(e) => setFormData(p => ({ ...p, partner_slug: e.target.value }))}
                  className="w-full bg-slate-100 border border-purple-200 text-slate-900 rounded-md px-3 py-2"
                >
                  <option value="">Wszyscy partnerzy</option>
                  {programs.map(p => (
                    <option key={p.slug} value={p.slug}>{p.name}</option>
                  ))}
                </select>
                <p className="text-slate-500 text-xs">
                  Np. wyślij kampanię promocyjną TradeDoubler tylko do użytkowników z potwierdzoną transakcją TradeDoubler.
                </p>
              </div>
            )}

            <div className="p-3 rounded-lg bg-slate-100/80 border border-purple-200">
              <p className="text-slate-500 text-sm flex items-center gap-2">
                <Users className="w-4 h-4" />
                {formData.target_segment === 'advertisers'
                  ? 'Wysyłka tylko do reklamodawców'
                  : formData.target_segment === 'confirmed_partners'
                    ? `Wysyłka do użytkowników z potwierdzonymi transakcjami${formData.partner_slug ? ` (${formData.partner_slug})` : ''}`
                    : `Wysyłka do wszystkich użytkowników`}
              </p>
            </div>

            <div className="flex gap-3 pt-4">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setShowForm(false)} 
                className="flex-1 border-purple-200 text-slate-900"
              >
                Anuluj
              </Button>
              <Button 
                type="submit" 
                disabled={createMutation.isPending || updateMutation.isPending}
                className="flex-1 bg-gradient-to-r from-purple-600 to-cyan-600"
              >
                {(createMutation.isPending || updateMutation.isPending) && (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                )}
                {editingCampaign ? 'Zapisz' : 'Utwórz'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}