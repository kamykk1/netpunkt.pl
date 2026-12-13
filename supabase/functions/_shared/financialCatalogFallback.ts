/**
 * Oferty „witryny” z reguł partnerów — gdy API SP/TD/CL nie zwraca produktów.
 */
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

const ACTION_TO_CATEGORY: Record<string, { key: string; label: string; icon: string }> = {
  loan: { key: "kredyt_gotowkowy", label: "Kredyty gotówkowe", icon: "Landmark" },
  account: { key: "konto_osobiste", label: "Konta osobiste", icon: "PiggyBank" },
  mortgage: { key: "kredyt_hipoteczny", label: "Kredyty hipoteczne", icon: "Home" },
  investment: { key: "lokata", label: "Lokaty i inwestycje", icon: "TrendingUp" },
  insurance: { key: "ubezpieczenie", label: "Ubezpieczenia", icon: "Shield" },
  lead: { key: "inne", label: "Oferty partnerskie", icon: "Landmark" },
  signup: { key: "konto_osobiste", label: "Konta i rejestracje", icon: "PiggyBank" },
};

export async function fetchFinancialCatalogFallback(
  serviceClient: SupabaseClient,
): Promise<{ key: string; label: string; icon: string; partner: string; products: Record<string, unknown>[] }[]> {
  const { data: programs } = await serviceClient
    .from("partner_programs")
    .select("slug, name, api_url, tracking_url, is_enabled")
    .eq("is_enabled", true)
    .in("slug", ["comperialead", "systempartnerski", "tradedoubler", "money2money"]);

  if (!programs?.length) return [];

  const slugs = programs.map((p) => p.slug);
  const { data: rules } = await serviceClient
    .from("partner_product_rules")
    .select("partner_slug, action_type, action_label, points_awarded, offer_url, description")
    .eq("is_active", true)
    .in("partner_slug", slugs);

  if (!rules?.length) return [];

  const progBySlug = new Map(programs.map((p) => [p.slug, p]));
  const byCat = new Map<string, { key: string; label: string; icon: string; partner: string; products: Record<string, unknown>[] }>();

  for (const rule of rules) {
    const prog = progBySlug.get(rule.partner_slug);
    if (!prog) continue;
    const meta = ACTION_TO_CATEGORY[rule.action_type] ?? ACTION_TO_CATEGORY.lead;
    const lead =
      (rule.offer_url && String(rule.offer_url).startsWith("http") ? rule.offer_url : null) ||
      prog.tracking_url ||
      prog.api_url;
    if (!lead || !String(lead).startsWith("http")) continue;

    const catKey = `${meta.key}_${rule.partner_slug}`;
    if (!byCat.has(catKey)) {
      byCat.set(catKey, {
        key: meta.key,
        label: meta.label,
        icon: meta.icon,
        partner: rule.partner_slug === "comperialead" ? "comperialead" : rule.partner_slug,
        products: [],
      });
    }
    const cat = byCat.get(catKey)!;
    cat.products.push({
      product_id: `catalog_${rule.partner_slug}_${rule.action_type}`,
      product_name: rule.action_label || meta.label,
      bank_name: prog.name,
      logo_url: null,
      lead_url: lead,
      partner: cat.partner,
      description: rule.description || `Zdobądź do ${rule.points_awarded} pkt po potwierdzeniu przez partnera.`,
      product_type: rule.action_type,
      points_hint: rule.points_awarded,
      is_catalog_placeholder: true,
    });
  }

  return [...byCat.values()].filter((c) => c.products.length > 0);
}