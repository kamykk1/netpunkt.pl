import React, { useState } from 'react';
import DOMPurify from 'dompurify';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { AdminSwitch } from '@/components/admin/AdminToggle';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Mail, Plus, Pencil, Loader2, Eye, Wand2, Copy, Send } from 'lucide-react';
import { navigateAdminTab } from '@/lib/adminPanelNav';
import { placeholdersForTemplateKey } from '@/lib/emailTemplatePlaceholders';
import { buildDefaultTemplateFields } from '@/lib/emailDefaultTemplates';
import { NETPUNKT_EMAIL_LOGO_URL, NETPUNKT_BOLT_LOGO_URL } from '@/lib/emailLayout';

const DEFAULT_TEMPLATES = [
  { template_key: 'welcome', name: 'Email powitalny', variables: '{{full_name}}, {{email}}, {{referral_code}}, {{bonus_points}}' },
  { template_key: 'welcome_advertiser', name: 'Powitanie reklamodawcy', variables: '{{full_name}}, {{email}}, {{company_name}}' },
  { template_key: 'withdrawal_pending', name: 'Wypłata oczekuje', variables: '{{full_name}}, {{amount}}, {{method}}' },
  { template_key: 'withdrawal_completed', name: 'Wypłata zrealizowana', variables: '{{full_name}}, {{amount}}, {{method}}, {{date}}' },
  { template_key: 'password_reset', name: 'Reset hasła', variables: '{{full_name}}, {{reset_link}}' },
  { template_key: 'referral_bonus', name: 'Bonus za polecenie', variables: '{{full_name}}, {{bonus_amount}}, {{referred_user}}' },
  { template_key: 'level_up', name: 'Awans poziomu', variables: '{{full_name}}, {{new_level}}, {{benefits}}' },
  {
    template_key: 'shop_order_status',
    name: 'Status zamówienia sklepu',
    variables: '{{product_name}}, {{order_ref}}, {{status_label}}, {{status_message}}, {{tracking_block}}, {{profile_url}}, {{full_name}}',
  },
  {
    template_key: 'shop_product_alert',
    name: 'Alert sklepu (watch / lista życzeń)',
    variables: '{{alert_title}}, {{alert_message}}, {{alert_url}}, {{cta_block}}, {{full_name}}',
  },
  {
    template_key: 'shop_weekly_digest',
    name: 'Cotygodniowy digest sklepu',
    variables: '{{digest_title}}, {{digest_message}}, {{product_list}}, {{shop_url}}, {{cta_block}}, {{full_name}}',
  },
];

export default function AdminEmailTemplates() {
  const [showForm, setShowForm] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [previewHtml, setPreviewHtml] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [generatingAI, setGeneratingAI] = useState(false);
  const [emailShowBolt, setEmailShowBolt] = useState(true);
  const [emailCustomLogoUrl, setEmailCustomLogoUrl] = useState('');
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState({
    template_key: '',
    name: '',
    subject_pl: '',
    subject_en: '',
    body_pl: '',
    body_en: '',
    is_active: true
  });

  const activePlaceholders = placeholdersForTemplateKey(formData.template_key);

  const copyPlaceholder = async (tag) => {
    try {
      await navigator.clipboard.writeText(tag);
      toast.success(`Skopiowano ${tag}`);
    } catch {
      toast.error('Nie udało się skopiować znacznika');
    }
  };

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['emailTemplates'],
    queryFn: () => base44.entities.EmailTemplate.list()
  });

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      // Mirror subject/body into the legacy columns so the send-campaign
      // edge function (which reads subject + html_content) keeps working.
      const payload = {
        template_key: data.template_key,
        name: data.name,
        subject: data.subject_pl,
        html_content: data.body_pl,
        subject_pl: data.subject_pl,
        subject_en: data.subject_en,
        body_pl: data.body_pl,
        body_en: data.body_en,
        variables: data.variables,
        is_active: data.is_active,
      };
      if (editingTemplate?.id) {
        return base44.entities.EmailTemplate.update(editingTemplate.id, payload);
      }
      return base44.entities.EmailTemplate.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['emailTemplates'] });
      setShowForm(false);
      setEditingTemplate(null);
      resetForm();
      toast.success('Szablon zapisany!');
    },
    onError: (err) => {
      toast.error(err?.message || 'Nie udało się zapisać szablonu (wymagany moderator).');
    },
  });

  const resetForm = () => {
    setFormData({
      template_key: '',
      name: '',
      subject_pl: '',
      subject_en: '',
      body_pl: '',
      body_en: '',
      is_active: true
    });
  };

  const handleEdit = (template) => {
    setEditingTemplate(template?.id ? template : null);
    setFormData({
      template_key: template.template_key,
      name: template.name,
      subject_pl: template.subject_pl || template.subject || '',
      subject_en: template.subject_en || '',
      body_pl: template.body_pl || template.html_content || '',
      body_en: template.body_en || '',
      is_active: template.is_active !== false,
    });
    setShowForm(true);
  };

  const generateWithAI = async () => {
    if (!formData.template_key || !formData.name) {
      toast.error('Najpierw wybierz typ szablonu');
      return;
    }

    setGeneratingAI(true);
    const defaultTpl = DEFAULT_TEMPLATES.find(t => t.template_key === formData.template_key);
    const placeholderList = activePlaceholders.map((p) => p.tag).join(', ');

    try {
      const result = await base44.integrations.Core.InvokeLLM({
        admin_only: true,
        prompt: `Wygeneruj profesjonalny szablon email dla platformy netpunkt.pl.

Typ szablonu: ${formData.name}
Dostępne zmienne (wstaw w treści dosłownie): ${placeholderList || defaultTpl?.variables || '{{full_name}}, {{email}}'}

Wygeneruj:
1. subject_pl — temat po polsku (krótki)
2. subject_en — temat po angielsku
3. body_pl — treść HTML po polsku (inline style, tło ciemne #0f0f18, akcenty fiolet #8b5cf6 i cyjan #06b6d4, przycisk CTA)
4. body_en — treść HTML po angielsku (ten sam layout)

Bez markdown. HTML gotowy do wysyłki.
Użyj nagłówka z ikoną punktów (piorun) ${emailShowBolt ? NETPUNKT_BOLT_LOGO_URL : '(bez)'} obok logo ${emailCustomLogoUrl || NETPUNKT_EMAIL_LOGO_URL}. Wyśrodkuj w tabeli HTML. Potem tytuł i treść w ciemnym boxie (#0f0f18, obramowanie #8b5cf6). Na dole stopka z linkiem {{site_url}}.`,
        response_json_schema: {
          type: 'object',
          properties: {
            subject_pl: { type: 'string' },
            subject_en: { type: 'string' },
            body_pl: { type: 'string' },
            body_en: { type: 'string' },
          },
          required: ['subject_pl', 'body_pl'],
        },
      });

      if (!result?.subject_pl && !result?.body_pl) {
        throw new Error('Model nie zwrócił treści szablonu.');
      }

      setFormData(prev => ({
        ...prev,
        subject_pl: result.subject_pl || prev.subject_pl,
        subject_en: result.subject_en || prev.subject_en,
        body_pl: result.body_pl || prev.body_pl,
        body_en: result.body_en || prev.body_en,
      }));
      toast.success('Szablon wygenerowany przez AI.');
    } catch (err) {
      toast.error(err?.message || 'Generowanie AI nie powiodło się.');
    } finally {
      setGeneratingAI(false);
    }
  };

  const applyDefaultNetpunktTemplate = () => {
    if (!formData.template_key) {
      toast.error('Wybierz typ szablonu');
      return;
    }
    const defaults = buildDefaultTemplateFields(formData.template_key, {
      showBolt: emailShowBolt,
      logoUrl: emailCustomLogoUrl.trim() || null,
    });
    if (!defaults) {
      toast.error('Brak domyślnego szablonu dla tego typu');
      return;
    }
    setFormData((prev) => ({
      ...prev,
      subject_pl: defaults.subject_pl,
      subject_en: defaults.subject_en,
      body_pl: defaults.body_pl,
      body_en: defaults.body_en,
    }));
    toast.success('Wstawiono standardowy szablon netPunkt (logo + znaczniki).');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const defaultTpl = DEFAULT_TEMPLATES.find(t => t.template_key === formData.template_key);
    saveMutation.mutate({
      ...formData,
      variables: defaultTpl?.variables || formData.variables
    });
  };

  // Merge DB templates with defaults
  const allTemplates = DEFAULT_TEMPLATES.map(def => {
    const dbTemplate = templates.find(t => t.template_key === def.template_key);
    return dbTemplate || { ...def, is_active: false, id: null };
  });

  return (
    <div className="space-y-6">
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Mail className="w-5 h-5 text-cyan-600" />
            Szablony emaili
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="border-purple-200 text-purple-700"
              onClick={() => navigateAdminTab('emails')}
            >
              <Send className="w-4 h-4 mr-2" />
              Kampanie e-mail
            </Button>
            <Button
              onClick={() => { setEditingTemplate(null); resetForm(); setShowForm(true); }}
              className="bg-gradient-to-r from-purple-600 to-cyan-600"
            >
              <Plus className="w-4 h-4 mr-2" />
              Nowy szablon
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-purple-200">
                  <TableHead className="text-slate-500">Nazwa</TableHead>
                  <TableHead className="text-slate-500">Klucz</TableHead>
                  <TableHead className="text-slate-500">Temat (PL)</TableHead>
                  <TableHead className="text-slate-500">Status</TableHead>
                  <TableHead className="text-slate-500">Akcje</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allTemplates.map((template) => (
                  <TableRow key={template.template_key} className="border-purple-200">
                    <TableCell className="text-slate-900 font-medium">{template.name}</TableCell>
                    <TableCell className="text-slate-500 font-mono text-xs">{template.template_key}</TableCell>
                    <TableCell className="text-slate-600 max-w-xs truncate">
                      {template.subject_pl || template.subject || '—'}
                    </TableCell>
                    <TableCell>
                      {template.id ? (
                        <Badge className={template.is_active ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-500/20 text-slate-500'}>
                          {template.is_active ? 'Aktywny' : 'Nieaktywny'}
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-100 text-amber-600">Do skonfigurowania</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-purple-200 text-purple-600"
                          onClick={() => handleEdit(template)}
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        {(template.body_pl || template.html_content) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-cyan-200 text-cyan-600"
                            onClick={() => {
                              setPreviewHtml(template.body_pl || template.html_content);
                              setShowPreview(true);
                            }}
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Edit Form Modal */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto bg-white border-purple-200">
          <DialogHeader>
            <DialogTitle className="text-slate-900">
              {editingTemplate ? 'Edytuj szablon' : 'Nowy szablon email'}
            </DialogTitle>
            <DialogDescription className="text-slate-500">
              W treści i temacie używaj znaczników w formacie {'{{nazwa}}'} — system podstawi dane użytkownika przy wysyłce.
              Generowanie AI: klucz z Google AI Studio jako GEMINI_API_KEY w .env Docker lub ai_gemini_api_key w ustawieniach.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-600">Typ szablonu *</Label>
                <select
                  value={formData.template_key}
                  onChange={(e) => {
                    const tpl = DEFAULT_TEMPLATES.find(t => t.template_key === e.target.value);
                    setFormData(prev => ({ 
                      ...prev, 
                      template_key: e.target.value,
                      name: tpl?.name || prev.name
                    }));
                  }}
                  className="w-full h-9 px-3 rounded-md bg-slate-100 border border-purple-200 text-slate-900"
                  required
                >
                  <option value="">Wybierz...</option>
                  {DEFAULT_TEMPLATES.map(tpl => (
                    <option key={tpl.template_key} value={tpl.template_key}>{tpl.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Nazwa</Label>
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
            </div>

            <div className="rounded-lg border border-cyan-200 bg-cyan-50/80 p-3 space-y-2">
              <p className="text-sm font-medium text-slate-800">
                Znaczniki dla tego szablonu
                {!formData.template_key && (
                  <span className="text-slate-500 font-normal"> — wybierz typ szablonu</span>
                )}
              </p>
              {formData.template_key ? (
                <ul className="grid sm:grid-cols-2 gap-2 text-xs">
                  {activePlaceholders.map((p) => (
                    <li key={p.tag} className="flex items-start gap-2 text-slate-700">
                      <button
                        type="button"
                        onClick={() => copyPlaceholder(p.tag)}
                        className="shrink-0 text-cyan-700 hover:text-cyan-900"
                        title="Kopiuj znacznik"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <span>
                        <code className="text-purple-700">{p.tag}</code>
                        <span className="text-slate-500"> — {p.label}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">
                  Po wyborze typu zobaczysz listę m.in. {'{{login}}'}, {'{{membership_level}}'}, {'{{previous_level}}'} (dla awansu).
                </p>
              )}
            </div>

            <div className="rounded-lg border border-purple-200 bg-purple-50/60 p-3 space-y-3">
              <p className="text-sm font-medium text-slate-800">Nagłówek marki w mailu</p>
              <div className="flex items-center justify-between gap-4">
                <Label className="text-slate-600 text-sm">Ikona punktów (piorun) obok logo</Label>
                <AdminSwitch checked={emailShowBolt} onCheckedChange={setEmailShowBolt} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-600 text-sm">Własny URL logo (opcjonalnie)</Label>
                <Input
                  value={emailCustomLogoUrl}
                  onChange={(e) => setEmailCustomLogoUrl(e.target.value)}
                  placeholder={NETPUNKT_EMAIL_LOGO_URL}
                  className="bg-white border-purple-200 text-slate-900 text-sm"
                />
                <p className="text-xs text-slate-500">
                  Domyślnie: napis netpunkt.pl — piorun: {NETPUNKT_BOLT_LOGO_URL}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                onClick={applyDefaultNetpunktTemplate}
                variant="outline"
                className="border-cyan-300 text-cyan-800"
              >
                <Mail className="w-4 h-4 mr-2" />
                Wstaw szablon netPunkt
              </Button>
              <Button
                type="button"
                onClick={generateWithAI}
                disabled={generatingAI}
                variant="outline"
                className="border-purple-200 text-purple-600"
              >
                {generatingAI ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Wand2 className="w-4 h-4 mr-2" />}
                Generuj treść AI
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-600">Temat (PL) *</Label>
                <Input
                  value={formData.subject_pl}
                  onChange={(e) => setFormData(prev => ({ ...prev, subject_pl: e.target.value }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600">Temat (EN)</Label>
                <Input
                  value={formData.subject_en}
                  onChange={(e) => setFormData(prev => ({ ...prev, subject_en: e.target.value }))}
                  className="bg-slate-100 border-purple-200 text-slate-900"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-600">Treść HTML (PL) *</Label>
              <Textarea
                value={formData.body_pl}
                onChange={(e) => setFormData(prev => ({ ...prev, body_pl: e.target.value }))}
                className="bg-slate-100 border-purple-200 text-slate-900 font-mono text-sm"
                rows={8}
                required
              />
            </div>

            <div className="space-y-2">
              <Label className="text-slate-600">Treść HTML (EN)</Label>
              <Textarea
                value={formData.body_en}
                onChange={(e) => setFormData(prev => ({ ...prev, body_en: e.target.value }))}
                className="bg-slate-100 border-purple-200 text-slate-900 font-mono text-sm"
                rows={8}
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AdminSwitch
                  checked={formData.is_active}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_active: checked }))}
                />
                <Label className="text-slate-600">Szablon aktywny</Label>
              </div>
            </div>

            <div className="flex gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)} className="flex-1 border-purple-200 text-slate-900">
                Anuluj
              </Button>
              <Button type="submit" disabled={saveMutation.isPending} className="flex-1 bg-gradient-to-r from-purple-600 to-cyan-600">
                {saveMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                Zapisz
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Preview Modal */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="sm:max-w-2xl max-h-[80vh] overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle>Podgląd emaila</DialogTitle>
          </DialogHeader>
          <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(previewHtml) }} />
        </DialogContent>
      </Dialog>
    </div>
  );
}