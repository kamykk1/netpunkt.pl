import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FileText, Loader2, Save } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { loadAdminSiteSettings, upsertSiteSetting } from '@/lib/siteSettingsSave';
import { GAME_RULES } from '@/lib/gameRulesContent';

const LEGAL_KEYS = [
  'legal_privacy_html',
  'legal_terms_html',
  'legal_privacy_lead',
  'legal_terms_lead',
  'legal_game_rules_json',
  'legal_documents_updated',
];

const EXAMPLE_RULES_JSON = `{
  "pasjans": {
    "title": "Pasjans (Klondike)",
    "summary": "Twój skrócony opis…",
    "sections": [
      { "heading": "Cel gry", "body": "…" }
    ]
  }
}`;

export default function AdminLegalDocuments() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    legal_privacy_html: '',
    legal_terms_html: '',
    legal_privacy_lead: '',
    legal_terms_lead: '',
    legal_game_rules_json: '{}',
    legal_documents_updated: '',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['adminLegalDocs'],
    queryFn: () => loadAdminSiteSettings(LEGAL_KEYS),
  });

  useEffect(() => {
    if (!data) return;
    setForm((prev) => ({
      ...prev,
      ...data,
      legal_game_rules_json: data.legal_game_rules_json?.trim() || '{}',
    }));
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const rulesRaw = form.legal_game_rules_json?.trim() || '{}';
      try {
        JSON.parse(rulesRaw);
      } catch {
        throw new Error('JSON zasad gier jest niepoprawny');
      }
      for (const key of LEGAL_KEYS) {
        await upsertSiteSetting(key, form[key] ?? '', 'legal');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminLegalDocs'] });
      queryClient.invalidateQueries({ queryKey: ['publicLegalSettings'] });
      toast.success('Zapisano dokumenty prawne i zasady gier.');
    },
    onError: (e) => {
      toast.error(e?.message?.includes('JSON')
        ? 'Niepoprawny JSON zasad gier.'
        : (e?.message || 'Nie udało się zapisać (wymagany moderator).'));
    },
  });

  const set = (key, value) => setForm((p) => ({ ...p, [key]: value }));

  const confirmOverwrite = (message) => {
    if (typeof window === 'undefined') return true;
    return window.confirm(message);
  };

  const loadCatalogRulesJson = () => {
    if (!confirmOverwrite('Zastąpić pole JSON pełnym katalogiem zasad z kodu? Zapisz dopiero po edycji.')) return;
    set('legal_game_rules_json', JSON.stringify(GAME_RULES, null, 2));
    toast.message('Wczytano katalog zasad — edytuj i kliknij Zapisz.');
  };

  const clearRulesOverrides = () => {
    if (!confirmOverwrite('Wyczyścić nadpisania zasad (zostanie sam katalog w kodzie)?')) return;
    set('legal_game_rules_json', '{}');
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
      </div>
    );
  }

  return (
    <Card className="border-purple-200 bg-white">
      <CardHeader>
        <CardTitle className="text-slate-900 flex items-center gap-2">
          <FileText className="w-5 h-5 text-purple-600" />
          Dokumenty prawne i zasady gier
        </CardTitle>
        <CardDescription className="text-slate-600">
          Polityka prywatności, regulamin (HTML) oraz nadpisania zasad gier (JSON).
          Puste pola HTML — domyślna treść wbudowana w aplikację.
          Klucze gier: {Object.keys(GAME_RULES).length} ({' '}
          <span className="font-mono text-xs">pasjans</span>,{' '}
          <span className="font-mono text-xs">literaki</span>, …).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <Label className="text-slate-600">Data aktualizacji (stopka)</Label>
            <Input
              value={form.legal_documents_updated}
              onChange={(e) => set('legal_documents_updated', e.target.value)}
              placeholder="np. 29 grudnia 2026"
            />
          </div>
        </div>

        <Tabs defaultValue="privacy">
          <TabsList className="flex flex-wrap h-auto gap-1">
            <TabsTrigger value="privacy">Polityka prywatności</TabsTrigger>
            <TabsTrigger value="terms">Regulamin</TabsTrigger>
            <TabsTrigger value="rules">Zasady gier (JSON)</TabsTrigger>
          </TabsList>

          <TabsContent value="privacy" className="space-y-3 mt-4">
            <div>
              <Label className="text-slate-600">Lead (pod tytułem)</Label>
              <Input
                value={form.legal_privacy_lead}
                onChange={(e) => set('legal_privacy_lead', e.target.value)}
              />
            </div>
            <div>
              <Label className="text-slate-600">Treść HTML (pusta = domyślna)</Label>
              <Textarea
                className="min-h-[280px] font-mono text-xs"
                value={form.legal_privacy_html}
                onChange={(e) => set('legal_privacy_html', e.target.value)}
                placeholder="<section><h2>…</h2><p>…</p></section>"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => set('legal_privacy_html', '')}
            >
              Wyczyść HTML — pokaż wbudowaną politykę
            </Button>
          </TabsContent>

          <TabsContent value="terms" className="space-y-3 mt-4">
            <div>
              <Label className="text-slate-600">Lead</Label>
              <Input
                value={form.legal_terms_lead}
                onChange={(e) => set('legal_terms_lead', e.target.value)}
              />
            </div>
            <div>
              <Label className="text-slate-600">Treść HTML</Label>
              <Textarea
                className="min-h-[280px] font-mono text-xs"
                value={form.legal_terms_html}
                onChange={(e) => set('legal_terms_html', e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => set('legal_terms_html', '')}
            >
              Wyczyść HTML — pokaż wbudowany regulamin
            </Button>
          </TabsContent>

          <TabsContent value="rules" className="space-y-3 mt-4">
            <p className="text-sm text-slate-600">
              JSON mapuje slug gry na pola <code className="text-xs">title</code>,{' '}
              <code className="text-xs">summary</code>, <code className="text-xs">sections</code>.
              Widoczne na /GameRulesHub, /Gra/* i w dialogu zasad w Strefie gier.
            </p>
            <Textarea
              className="min-h-[320px] font-mono text-xs"
              value={form.legal_game_rules_json}
              onChange={(e) => set('legal_game_rules_json', e.target.value)}
              placeholder={EXAMPLE_RULES_JSON}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={loadCatalogRulesJson}>
                Wczytaj pełny katalog zasad z kodu
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={clearRulesOverrides}>
                Wyczyść nadpisania ({'{}'})
              </Button>
            </div>
          </TabsContent>
        </Tabs>

        <Button
          className="bg-purple-600 hover:bg-purple-700"
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate()}
        >
          {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
          Zapisz dokumenty
        </Button>
      </CardContent>
    </Card>
  );
}