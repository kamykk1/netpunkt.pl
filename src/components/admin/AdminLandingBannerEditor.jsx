import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ChevronDown, ChevronUp, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { loadAdminSiteSettings, upsertSiteSetting } from '@/lib/siteSettingsSave';
import {
  LANDING_PAGE_CONFIG_KEY,
  LANDING_BANNER_SLIDE_IDS,
  LANDING_SLIDE_LABELS,
  LANDING_EARN_ICON_OPTIONS,
  MEMBERSHIP_COLOR_OPTIONS,
  buildDefaultLandingPageConfig,
  parseLandingPageConfig,
  serializeLandingPageConfig,
} from '@/lib/landingPageConfig';

const LEGACY_KEYS = [
  'landing_hero_top',
  'landing_hero_main',
  'landing_hero_bottom',
  'landing_hero_badge',
  'landing_step_1',
  'landing_step_2',
  'landing_step_3',
];

export default function AdminLandingBannerEditor() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState(() => buildDefaultLandingPageConfig());

  useEffect(() => {
    (async () => {
      try {
        const map = await loadAdminSiteSettings([LANDING_PAGE_CONFIG_KEY, ...LEGACY_KEYS]);
        const legacy = {};
        LEGACY_KEYS.forEach((k) => {
          if (map[k]) legacy[k] = map[k];
        });
        setConfig(parseLandingPageConfig(map[LANDING_PAGE_CONFIG_KEY], legacy));
      } catch (e) {
        toast.error(e?.message || 'Nie udało się wczytać banera strony głównej.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const moveSlide = (index, dir) => {
    setConfig((c) => {
      const order = [...c.slideOrder];
      const j = index + dir;
      if (j < 0 || j >= order.length) return c;
      [order[index], order[j]] = [order[j], order[index]];
      return { ...c, slideOrder: order };
    });
  };

  const patchHero = (field, value) => {
    setConfig((c) => ({
      ...c,
      slides: { ...c.slides, hero: { ...c.slides.hero, [field]: value } },
    }));
  };

  const setTrustItem = (idx, value) => {
    setConfig((c) => {
      const trustItems = [...(c.slides.hero.trustItems || [])];
      trustItems[idx] = value;
      return { ...c, slides: { ...c.slides, hero: { ...c.slides.hero, trustItems } } };
    });
  };

  const patchHow = (field, value) => {
    setConfig((c) => ({
      ...c,
      slides: { ...c.slides, how_it_works: { ...c.slides.how_it_works, [field]: value } },
    }));
  };

  const patchHowStep = (idx, field, value) => {
    setConfig((c) => {
      const steps = [...c.slides.how_it_works.steps];
      steps[idx] = { ...steps[idx], [field]: value };
      return {
        ...c,
        slides: { ...c.slides, how_it_works: { ...c.slides.how_it_works, steps } },
      };
    });
  };

  const patchMembership = (field, value) => {
    setConfig((c) => ({
      ...c,
      slides: { ...c.slides, membership: { ...c.slides.membership, [field]: value } },
    }));
  };

  const patchMembershipLevel = (idx, field, value) => {
    setConfig((c) => {
      const levels = [...c.slides.membership.levels];
      levels[idx] = { ...levels[idx], [field]: value };
      return { ...c, slides: { ...c.slides, membership: { ...c.slides.membership, levels } } };
    });
  };

  const setMembershipPopular = (idx) => {
    setConfig((c) => ({
      ...c,
      slides: {
        ...c.slides,
        membership: {
          ...c.slides.membership,
          levels: c.slides.membership.levels.map((lvl, i) => ({
            ...lvl,
            popular: i === idx,
          })),
        },
      },
    }));
  };

  const patchEarn = (field, value) => {
    setConfig((c) => ({
      ...c,
      slides: { ...c.slides, earn_methods: { ...c.slides.earn_methods, [field]: value } },
    }));
  };

  const patchEarnItem = (idx, field, value) => {
    setConfig((c) => {
      const items = [...c.slides.earn_methods.items];
      items[idx] = { ...items[idx], [field]: value };
      return { ...c, slides: { ...c.slides, earn_methods: { ...c.slides.earn_methods, items } } };
    });
  };

  const moveEarnItem = (idx, dir) => {
    setConfig((c) => {
      const items = [...c.slides.earn_methods.items];
      const j = idx + dir;
      if (j < 0 || j >= items.length) return c;
      [items[idx], items[j]] = [items[j], items[idx]];
      return { ...c, slides: { ...c.slides, earn_methods: { ...c.slides.earn_methods, items } } };
    });
  };

  const addEarnItem = () => {
    setConfig((c) => ({
      ...c,
      slides: {
        ...c.slides,
        earn_methods: {
          ...c.slides.earn_methods,
          items: [
            ...c.slides.earn_methods.items,
            { iconKey: 'star', title: 'Nowa metoda', desc: 'Opis metody zarobku.' },
          ],
        },
      },
    }));
  };

  const removeEarnItem = (idx) => {
    setConfig((c) => {
      const items = c.slides.earn_methods.items.filter((_, i) => i !== idx);
      return {
        ...c,
        slides: {
          ...c.slides,
          earn_methods: { ...c.slides.earn_methods, items: items.length ? items : c.slides.earn_methods.items },
        },
      };
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = serializeLandingPageConfig(config);
      await upsertSiteSetting(LANDING_PAGE_CONFIG_KEY, payload, 'landing');
      const hero = config.slides.hero;
      const how = config.slides.how_it_works;
      await upsertSiteSetting('landing_hero_badge', hero.badge, 'landing');
      await upsertSiteSetting('landing_hero_top', hero.top, 'landing');
      await upsertSiteSetting('landing_hero_main', hero.main, 'landing');
      await upsertSiteSetting('landing_hero_bottom', hero.bottom, 'landing');
      for (let i = 0; i < how.steps.length; i += 1) {
        const step = how.steps[i];
        await upsertSiteSetting(`landing_step_${i + 1}`, `${step.title}|${step.desc}`, 'landing');
      }
      toast.success('Baner strony głównej zapisany.');
    } catch (e) {
      toast.error(e?.message || 'Błąd zapisu banera.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
      </div>
    );
  }

  const hero = config.slides.hero;
  const how = config.slides.how_it_works;
  const membership = config.slides.membership;
  const earn = config.slides.earn_methods;

  return (
    <Card className="bg-gradient-to-br from-purple-50 to-cyan-50 border-purple-200">
      <CardHeader>
        <CardTitle className="text-slate-900">Baner ze slajdami (strona główna)</CardTitle>
        <p className="text-sm text-slate-600">
          Karuzela u góry strony (2 slajdy: powitanie i „Jak to działa?”). Sekcja metod zarobku jest zawsze pod banerem.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <Label className="text-slate-700 font-medium">Kolejność slajdów banera</Label>
          <ul className="mt-2 space-y-2">
            {config.slideOrder.filter((id) => LANDING_BANNER_SLIDE_IDS.includes(id)).map((id, i, arr) => (
              <li
                key={id}
                className="flex items-center justify-between gap-2 rounded-lg border border-purple-200 px-3 py-2 bg-white/80"
              >
                <span className="text-sm text-slate-800">
                  {i + 1}. {LANDING_SLIDE_LABELS[id] || id}
                </span>
                <div className="flex gap-1">
                  <Button type="button" size="icon" variant="outline" className="h-8 w-8" disabled={i === 0} onClick={() => moveSlide(config.slideOrder.indexOf(id), -1)}>
                    <ChevronUp className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8"
                    disabled={i === arr.length - 1}
                    onClick={() => moveSlide(config.slideOrder.indexOf(id), 1)}
                  >
                    <ChevronDown className="w-4 h-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3 p-4 rounded-xl bg-white border border-purple-100">
          <p className="font-semibold text-slate-800 text-sm">Slajd 1 — powitanie</p>
          <Input value={hero.badge} onChange={(e) => patchHero('badge', e.target.value)} placeholder="Odznaka" />
          <Input value={hero.top} onChange={(e) => patchHero('top', e.target.value)} placeholder="Nagłówek górny" />
          <Textarea rows={2} value={hero.main} onChange={(e) => patchHero('main', e.target.value)} placeholder="Tekst kolorowy" />
          <Textarea rows={2} value={hero.bottom} onChange={(e) => patchHero('bottom', e.target.value)} placeholder="Tekst dolny" />
          <div className="grid sm:grid-cols-2 gap-2">
            <Input value={hero.ctaPrimary} onChange={(e) => patchHero('ctaPrimary', e.target.value)} placeholder="Przycisk główny" />
            <Input value={hero.ctaSecondary} onChange={(e) => patchHero('ctaSecondary', e.target.value)} placeholder="Przycisk drugi" />
          </div>
          <Label className="text-xs text-slate-500">Punkty zaufania (3 linie)</Label>
          {[0, 1, 2].map((idx) => (
            <Input
              key={idx}
              value={hero.trustItems?.[idx] || ''}
              onChange={(e) => setTrustItem(idx, e.target.value)}
              placeholder={`Punkt ${idx + 1}`}
            />
          ))}
        </div>

        <div className="space-y-3 p-4 rounded-xl bg-white border border-emerald-100">
          <p className="font-semibold text-slate-800 text-sm">Slajd 2 — Jak to działa?</p>
          <Input value={how.title} onChange={(e) => patchHow('title', e.target.value)} />
          {how.steps.map((step, idx) => (
            <div key={idx} className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-400">Krok 0{idx + 1}</span>
              <Input value={step.title} onChange={(e) => patchHowStep(idx, 'title', e.target.value)} placeholder="Tytuł" />
              <Textarea rows={2} value={step.desc} onChange={(e) => patchHowStep(idx, 'desc', e.target.value)} placeholder="Opis" />
            </div>
          ))}
        </div>

        <div className="space-y-3 p-4 rounded-xl bg-white border border-amber-100">
          <p className="font-semibold text-slate-800 text-sm">Baner — poziomy członkostwa (3 poziomy)</p>
          <Input value={membership.title} onChange={(e) => patchMembership('title', e.target.value)} placeholder="Tytuł sekcji" />
          <Input value={membership.subtitle} onChange={(e) => patchMembership('subtitle', e.target.value)} placeholder="Podtytuł" />
          {membership.levels.map((lvl, idx) => (
            <div key={idx} className="rounded-lg border border-slate-200 p-3 space-y-2 bg-slate-50">
              <span className="text-xs font-medium text-slate-500">Poziom {idx + 1}</span>
              <div className="grid sm:grid-cols-2 gap-2">
                <Input value={lvl.name} onChange={(e) => patchMembershipLevel(idx, 'name', e.target.value)} placeholder="Nazwa" />
                <select
                  className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm"
                  value={lvl.colorKey}
                  onChange={(e) => patchMembershipLevel(idx, 'colorKey', e.target.value)}
                >
                  {MEMBERSHIP_COLOR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <Input value={lvl.multiplier} onChange={(e) => patchMembershipLevel(idx, 'multiplier', e.target.value)} placeholder="Mnożnik" />
                <Input value={lvl.ads} onChange={(e) => patchMembershipLevel(idx, 'ads', e.target.value)} placeholder="Reklamy/dzień" />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="radio"
                  name="membership_popular"
                  checked={Boolean(lvl.popular)}
                  onChange={() => setMembershipPopular(idx)}
                />
                Oznacz jako „Najpopularniejszy”
              </label>
              <Textarea
                rows={3}
                value={(lvl.perks || []).join('\n')}
                onChange={(e) => patchMembershipLevel(idx, 'perks', e.target.value.split('\n').map((s) => s.trim()).filter(Boolean))}
                placeholder="Korzyści — jedna linia = jeden punkt"
              />
            </div>
          ))}
        </div>

        <div className="space-y-3 p-4 rounded-xl bg-white border border-cyan-100">
          <p className="font-semibold text-slate-800 text-sm">Sekcja pod banerem — sposoby na zarobek (karuzela)</p>
          <Input value={earn.introTitle} onChange={(e) => patchEarn('introTitle', e.target.value)} placeholder="Tytuł slajdu wprowadzającego" />
          <Textarea rows={2} value={earn.introDesc} onChange={(e) => patchEarn('introDesc', e.target.value)} placeholder="Opis wprowadzenia" />
          <Label className="text-xs text-slate-500">Metody — kolejność strzałkami</Label>
          <div className="space-y-2">
            {earn.items.map((item, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 p-3 space-y-2 bg-slate-50">
                <div className="flex justify-between items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">#{idx + 1}</span>
                  <div className="flex gap-1">
                    <Button type="button" size="icon" variant="outline" className="h-7 w-7" disabled={idx === 0} onClick={() => moveEarnItem(idx, -1)}>
                      <ChevronUp className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-7 w-7"
                      disabled={idx === earn.items.length - 1}
                      onClick={() => moveEarnItem(idx, 1)}
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-7 w-7 text-red-600"
                      disabled={earn.items.length <= 1}
                      onClick={() => removeEarnItem(idx)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
                <select
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-sm"
                  value={item.iconKey}
                  onChange={(e) => patchEarnItem(idx, 'iconKey', e.target.value)}
                >
                  {LANDING_EARN_ICON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <Input value={item.title} onChange={(e) => patchEarnItem(idx, 'title', e.target.value)} placeholder="Tytuł" />
                <Textarea rows={2} value={item.desc} onChange={(e) => patchEarnItem(idx, 'desc', e.target.value)} placeholder="Opis" />
              </div>
            ))}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addEarnItem}>
            <Plus className="w-4 h-4 mr-1" />
            Dodaj metodę
          </Button>
        </div>

        <Button onClick={save} disabled={saving} className="bg-purple-600 hover:bg-purple-700 text-white">
          {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
          Zapisz baner strony głównej
        </Button>
      </CardContent>
    </Card>
  );
}