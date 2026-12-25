import { supabase } from '@/lib/supabase';

const ACTION_TO_CATEGORY = {
  loan: { key: 'kredyt_gotowkowy', label: 'Kredyty gotówkowe', icon: 'Landmark' },
  account: { key: 'konto_osobiste', label: 'Konta osobiste', icon: 'PiggyBank' },
  mortgage: { key: 'kredyt_hipoteczny', label: 'Kredyty hipoteczne', icon: 'Home' },
  investment: { key: 'lokata', label: 'Lokaty i inwestycje', icon: 'TrendingUp' },
  insurance: { key: 'ubezpieczenie', label: 'Ubezpieczenia', icon: 'Shield' },
  lead: { key: 'inne', label: 'Oferty partnerskie', icon: 'Landmark' },
  signup: { key: 'konto_osobiste', label: 'Konta i rejestracje', icon: 'PiggyBank' },
};

const PROGRAM_SLUGS = ['comperialead', 'systempartnerski', 'tradedoubler', 'money2money'];

/** Katalog z PostgREST (anon może czytać aktywne reguły) — gdy edge API jest puste lub niedostępne. */
export async function fetchFinancialCatalogFromDb() {
  const { data: programs, error: progErr } = await supabase
    .from('partner_programs_catalog')
    .select('slug, name, api_url, tracking_url, is_enabled')
    .in('slug', PROGRAM_SLUGS);

  if (progErr || !programs?.length) {
    return { categories: [], error: progErr?.message || null };
  }

  const enabledSlugs = programs.filter((p) => p.is_enabled !== false).map((p) => p.slug);
  if (!enabledSlugs.length) {
    return { categories: [], error: null };
  }

  const { data: rules, error: rulesErr } = await supabase
    .from('partner_product_rules')
    .select('partner_slug, action_type, action_label, points_awarded, offer_url, description')
    .eq('is_active', true)
    .in('partner_slug', enabledSlugs);

  if (rulesErr || !rules?.length) {
    return { categories: [], error: rulesErr?.message || null };
  }

  const progBySlug = new Map(programs.map((p) => [p.slug, p]));
  const byCat = new Map();

  for (const rule of rules) {
    const prog = progBySlug.get(rule.partner_slug);
    if (!prog || prog.is_enabled === false) continue;
    const meta = ACTION_TO_CATEGORY[rule.action_type] ?? ACTION_TO_CATEGORY.lead;
    const lead =
      (rule.offer_url && String(rule.offer_url).startsWith('http') ? rule.offer_url : null) ||
      prog.tracking_url ||
      prog.api_url;
    if (!lead || !String(lead).startsWith('http')) continue;

    const catKey = `${meta.key}_${rule.partner_slug}`;
    if (!byCat.has(catKey)) {
      byCat.set(catKey, {
        key: meta.key,
        label: meta.label,
        icon: meta.icon,
        partner: rule.partner_slug === 'comperialead' ? 'comperialead' : rule.partner_slug,
        products: [],
      });
    }
    byCat.get(catKey).products.push({
      product_id: `catalog_${rule.partner_slug}_${rule.action_type}`,
      product_name: rule.action_label || meta.label,
      bank_name: prog.name,
      logo_url: null,
      lead_url: lead,
      partner: rule.partner_slug === 'comperialead' ? 'comperialead' : rule.partner_slug,
      description:
        rule.description ||
        `Zdobądź do ${rule.points_awarded} netPunktów po potwierdzeniu przez partnera.`,
      product_type: rule.action_type,
      points_hint: rule.points_awarded,
      is_catalog_placeholder: true,
    });
  }

  const categories = [...byCat.values()].filter((c) => c.products.length > 0);
  return { categories, error: null };
}