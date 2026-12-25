import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, ChevronUp, ChevronDown, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AdminSwitch } from '@/components/admin/AdminToggle';
import { loadAdminSiteSettings, upsertSiteSetting } from '@/lib/siteSettingsSave';
import {
  CASHBACK_PAGE_CONFIG_KEY,
  CASHBACK_SECTION_LABELS,
  DEFAULT_CASHBACK_PAGE_CONTENT,
  parseCashbackPageConfig,
  serializeCashbackPageConfig,
} from '@/lib/cashbackPageConfig';
import { parseCashbackStoreIds } from '@/lib/cashbackPageStores';

export default function AdminCashbackPageEditor() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sectionOrder, setSectionOrder] = useState([]);
  const [content, setContent] = useState({ ...DEFAULT_CASHBACK_PAGE_CONTENT });

  useEffect(() => {
    (async () => {
      try {
        const map = await loadAdminSiteSettings([CASHBACK_PAGE_CONFIG_KEY]);
        const raw = map[CASHBACK_PAGE_CONFIG_KEY];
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

  const { data: pickerStores = [] } = useQuery({
    queryKey: ['admin-cashback-store-picker'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_stores')
        .select('id, name, is_active')
        .eq('is_active', true)
        .order('name');
      if (error) throw error;
      return data ?? [];
    },
  });

  const recommendedIds = parseCashbackStoreIds(content.recommended_store_ids);

  const toggleRecommendedStore = (id) => {
    const next = recommendedIds.includes(id)
      ? recommendedIds.filter((x) => x !== id)
      : [...recommendedIds, id];
    setContentField('recommended_store_ids', next.join(','));
  };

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

        <div className="rounded-lg border border-slate-200 p-4 space-y-4 bg-slate-50/80">
          <p className="text-sm font-medium text-slate-800">Sekcje sklepów na stronie</p>
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label className="text-slate-700">„Najwyższy cashback teraz” (top 3)</Label>
              <p className="text-xs text-slate-500 mt-0.5">Automatycznie według stawki zwrotu.</p>
            </div>
            <AdminSwitch
              checked={(content.featured_top_enabled ?? 'true') === 'true'}
              onCheckedChange={(v) => setContentField('featured_top_enabled', v ? 'true' : 'false')}
            />
          </div>
          <div>
            <Label className="text-slate-700">Polecane — wybierz sklepy (kolejność = kolejność na stronie, max sensownie 3+)</Label>
            <p className="text-xs text-slate-500 mb-2">Na stronie widać 3 pierwsze, reszta pod „Zobacz więcej”.</p>
            <ul className="max-h-48 overflow-y-auto space-y-1 border border-slate-200 rounded-md bg-white p-2">
              {pickerStores.map((s) => (
                <li key={s.id}>
                  <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer py-1 px-1 rounded hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={recommendedIds.includes(s.id)}
                      onChange={() => toggleRecommendedStore(s.id)}
                      className="rounded border-slate-300"
                    />
                    <span className="truncate">{s.name}</span>
                  </label>
                </li>
              ))}
              {pickerStores.length === 0 && (
                <li className="text-xs text-slate-500 px-2 py-4 text-center">Brak aktywnych sklepów w bazie.</li>
              )}
            </ul>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            ['wallet_pending_label', 'Etykieta: oczekujący cashback (netPunkt)'],
            ['wallet_pending_hint', 'Podpis pod kafelkiem oczekującym'],
            ['wallet_approved_hint', 'Informacja: netPunkty zatwierdzane (pod portfelem)'],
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