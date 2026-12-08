import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, ChevronUp, ChevronDown, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { loadAdminSiteSettings, upsertSiteSetting } from '@/lib/siteSettingsSave';
import {
  CASHBACK_PAGE_CONFIG_KEY,
  CASHBACK_SECTION_LABELS,
  DEFAULT_CASHBACK_PAGE_CONTENT,
  parseCashbackPageConfig,
  serializeCashbackPageConfig,
} from '@/lib/cashbackPageConfig';

export default function AdminCashbackPageEditor() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sectionOrder, setSectionOrder] = useState([]);
  const [content, setContent] = useState({ ...DEFAULT_CASHBACK_PAGE_CONTENT });

  useEffect(() => {
    (async () => {
      try {
        const rows = await loadAdminSiteSettings([CASHBACK_PAGE_CONFIG_KEY]);
        const raw = rows.find((r) => r.setting_key === CASHBACK_PAGE_CONFIG_KEY)?.setting_value;
        const parsed = parseCashbackPageConfig(raw);
        setSectionOrder(parsed.sectionOrder);
        setContent(parsed.content);
      } catch (e) {
        toast.error(e?.message || 'Nie udało się wczytać układu Cashback.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const moveSection = (index, dir) => {
    const next = [...sectionOrder];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    setSectionOrder(next);
  };

  const setContentField = (key, value) => setContent((c) => ({ ...c, [key]: value }));

  const setStepField = (idx, field, value) => {
    setContent((c) => {
      const steps = [...(c.steps || DEFAULT_CASHBACK_PAGE_CONTENT.steps)];
      steps[idx] = { ...steps[idx], [field]: value };
      return { ...c, steps };
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      await upsertSiteSetting(
        CASHBACK_PAGE_CONFIG_KEY,
        serializeCashbackPageConfig({ sectionOrder, content }),
        'cashback',
      );
      toast.success('Układ strony Cashback zapisany.');
    } catch (e) {
      toast.error(e?.message || 'Błąd zapisu.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <Card className="bg-white border-slate-200">
      <CardHeader>
        <CardTitle className="text-slate-900">Układ i treści strony Cashback</CardTitle>
        <p className="text-sm text-slate-500">
          Kolejność sekcji widocznych dla użytkownika oraz nagłówki portfela i banera.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <Label className="text-slate-700 font-medium">Kolejność sekcji</Label>
          <ul className="mt-2 space-y-2">
            {sectionOrder.map((id, i) => (
              <li key={id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 bg-slate-50">
                <span className="text-sm text-slate-800">{CASHBACK_SECTION_LABELS[id] || id}</span>
                <div className="flex gap-1">
                  <Button type="button" size="icon" variant="outline" className="h-8 w-8" disabled={i === 0} onClick={() => moveSection(i, -1)}>
                    <ChevronUp className="w-4 h-4" />
                  </Button>
                  <Button type="button" size="icon" variant="outline" className="h-8 w-8" disabled={i === sectionOrder.length - 1} onClick={() => moveSection(i, 1)}>
                    <ChevronDown className="w-4 h-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Label>Tytuł banera</Label>
            <Input className="mt-1" value={content.hero_title || ''} onChange={(e) => setContentField('hero_title', e.target.value)} />
          </div>
          <div className="md:col-span-2">
            <Label>Podtytuł banera</Label>
            <Textarea className="mt-1" rows={2} value={content.hero_subtitle || ''} onChange={(e) => setContentField('hero_subtitle', e.target.value)} />
          </div>
          <div>
            <Label>Kafelek poleceń — tytuł</Label>
            <Input className="mt-1" value={content.referral_title || ''} onChange={(e) => setContentField('referral_title', e.target.value)} />
          </div>
          <div>
            <Label>Tekst „Poleć i zarabiaj”</Label>
            <Textarea className="mt-1" rows={2} value={content.referral_body || ''} onChange={(e) => setContentField('referral_body', e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            ['wallet_approved_label', 'Etykieta: zatwierdzony cashback'],
            ['wallet_pending_label', 'Etykieta: oczekujący cashback'],
            ['wallet_pending_points_label', 'Etykieta: oczekujące punkty'],
            ['wallet_approved_points_label', 'Etykieta: punkty zatwierdzone'],
            ['wallet_approved_points_hint', 'Podpis pod punktami zatwierdzonymi'],
            ['payout_button', 'Przycisk wypłaty'],
          ].map(([key, label]) => (
            <div key={key}>
              <Label>{label}</Label>
              <Input className="mt-1" value={content[key] || ''} onChange={(e) => setContentField(key, e.target.value)} />
            </div>
          ))}
        </div>

        <div>
          <Label className="font-medium text-slate-700">Kroki „Jak to działa”</Label>
          <div className="mt-2 space-y-3">
            {(content.steps || []).map((step, idx) => (
              <div key={step.step} className="rounded-lg border border-slate-200 p-3 space-y-2">
                <Input value={step.title} onChange={(e) => setStepField(idx, 'title', e.target.value)} placeholder="Tytuł" />
                <Textarea value={step.body} rows={2} onChange={(e) => setStepField(idx, 'body', e.target.value)} placeholder="Opis" />
              </div>
            ))}
          </div>
        </div>

        <Button onClick={save} disabled={saving} className="bg-emerald-600 hover:bg-emerald-700 text-white">
          {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
          Zapisz układ Cashback
        </Button>
      </CardContent>
    </Card>
  );
}