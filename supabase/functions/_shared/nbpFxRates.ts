/** Kursy NBP (tabela A) — cache w site_settings. */

export type NbpRates = { usdPln: number; eurPln: number; updatedAt: string };

export async function fetchNbpTableA(): Promise<NbpRates | null> {
  try {
    const res = await fetch("https://api.nbp.pl/api/exchangerates/tables/a/?format=json", {
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const rates = data?.[0]?.rates;
    if (!Array.isArray(rates)) return null;
    const usd = rates.find((r: { code?: string }) => r.code === "USD");
    const eur = rates.find((r: { code?: string }) => r.code === "EUR");
    if (!usd?.mid || !eur?.mid) return null;
    return {
      usdPln: Number(usd.mid),
      eurPln: Number(eur.mid),
      updatedAt: String(data[0]?.effectiveDate || new Date().toISOString().slice(0, 10)),
    };
  } catch {
    return null;
  }
}

export async function refreshNbpFxInSettings(
  service: {
    from: (t: string) => {
      upsert: (rows: object[], opts: object) => Promise<unknown>;
    };
  },
): Promise<NbpRates | null> {
  const rates = await fetchNbpTableA();
  if (!rates) return null;
  const now = new Date().toISOString();
  await service.from("site_settings").upsert([
    { setting_key: "shop_fx_usd_pln", setting_value: String(rates.usdPln), setting_type: "number", category: "shop" },
    { setting_key: "shop_fx_eur_pln", setting_value: String(rates.eurPln), setting_type: "number", category: "shop" },
    { setting_key: "shop_nbp_fx_updated_at", setting_value: now, setting_type: "text", category: "shop" },
  ], { onConflict: "setting_key" });
  return rates;
}