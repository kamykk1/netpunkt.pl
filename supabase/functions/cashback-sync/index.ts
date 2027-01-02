import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { authorizePrivilegedSync } from "../_shared/syncAuth.ts";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { translateToPolishIfNeeded } from "../_shared/translateToPolish.ts";
import { resolveCashbackCategorySlug, normalizeCashbackCategorySlug } from "../_shared/cashbackCategories.ts";

const methods = "GET, POST, OPTIONS";

function json(req: Request, body: unknown, status = 200) {
  return jsonCors(req, body, status, methods);
}

function slugify(text: string): string {
  const map: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };
  return text
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (ch) => map[ch] ?? ch)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "sklep";
}

// "5.5%" / "5.50 PLN" / "up to 12.5" → liczba lub null
function parseCommissionValue(raw: unknown): number | null {
  if (raw == null) return null;
  const m = String(raw).replace(",", ".").match(/(\d+(\.\d+)?)/);
  if (!m) return null;
  const v = parseFloat(m[1]);
  return Number.isFinite(v) ? v : null;
}

function parseShareRatio(percentRaw: string): number {
  const n = parseFloat(percentRaw);
  if (!Number.isFinite(n) || n <= 0) return 0.45;
  return Math.min(1, Math.max(0.01, n / 100));
}

function userRateFromOffer(offer: number | null, shareRatio: number): number {
  if (offer == null || !Number.isFinite(offer) || offer <= 0) return 0;
  return Math.round(offer * shareRatio * 100) / 100;
}

function userRateFromRaw(raw: unknown, shareRatio: number): number {
  return userRateFromOffer(parseCommissionValue(raw), shareRatio);
}

// ── Admitad ──────────────────────────────────────────────────────────────

const MYLEAD_API_BASE = "https://api.mylead.global/v1";

async function admitadToken(clientId: string, clientSecret: string): Promise<string | null> {
  const res = await fetch("https://api.admitad.com/token/", { signal: AbortSignal.timeout(15_000),
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      scope: "coupons advcampaigns deeplink_generator websites",
    }).toString(),
  });
  if (!res.ok) {
    console.error("admitad token:", res.status, await res.text());
    return null;
  }
  return (await res.json()).access_token ?? null;
}

async function admitadCoupons(token: string, programIds: string) {
  const coupons: Record<string, unknown>[] = [];
  const campaigns: Record<string, unknown>[] = [];
  const limit = 100;

  for (let offset = 0; offset < 1000; offset += limit) {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (programIds) params.set("campaign", programIds);
    const res = await fetch(`https://api.admitad.com/coupons/?${params}`, { signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) { console.error("admitad coupons:", res.status); break; }
    const data = await res.json();
    const results = data.results ?? [];
    coupons.push(...results);
    if (results.length < limit) break;
  }

  for (let offset = 0; offset < 400; offset += limit) {
    const res = await fetch(`https://api.admitad.com/advcampaigns/?limit=${limit}&offset=${offset}`, { signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) { console.error("admitad campaigns:", res.status); break; }
    const data = await res.json();
    const results = data.results ?? [];
    campaigns.push(...results);
    if (results.length < limit) break;
  }

  return { coupons, campaigns };
}

// Link afiliacyjny Admitad przez generator deeplinków (wymaga scope deeplink_generator).
async function admitadDeeplink(token: string, websiteId: string, campaignId: string, destUrl: string): Promise<string> {
  const res = await fetch(
    `https://api.admitad.com/deeplink/${websiteId}/advcampaign/${campaignId}/?ulp=${encodeURIComponent(destUrl)}`,
    { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) },
  );
  if (!res.ok) return destUrl;
  try {
    const arr = await res.json();
    return Array.isArray(arr) && arr[0]?.link ? String(arr[0].link) : destUrl;
  } catch {
    return destUrl;
  }
}

// ── Awin ─────────────────────────────────────────────────────────────────

interface AwinProgramme {
  id: string;
  name: string;
  clickThroughUrl?: string;
  logoUrl?: string | null;
  description?: string | null;
  primarySector?: string | null;
  commission?: unknown;
}

// Wszystkie programy przyłączone do konta wydawcy (zamiast ręcznych ID).
// Uwaga: odpowiedź to płaska lista (nie obiekt z polem "programmes").
async function awinJoinedProgrammes(token: string, publisherId: string): Promise<AwinProgramme[]> {
  const out: AwinProgramme[] = [];
  for (let page = 1; page <= 20; page++) {
    const res = await fetch(
      `https://api.awin.com/publishers/${encodeURIComponent(publisherId)}/programmes?relationship=joined&page=${page}&pageSize=100`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) },
    );
    if (!res.ok) { console.error("awin programmes:", res.status, await res.text()); break; }
    const data = await res.json();
    const items = Array.isArray(data) ? data : (data.programmes ?? []);
    for (const p of items) {
      const shaft = Array.isArray(p.commissionShaft) && p.commissionShaft.length
        ? p.commissionShaft[p.commissionShaft.length - 1]
        : null;
      out.push({
        id: String(p.id ?? p.advertiserId ?? ""),
        name: String(p.name ?? p.advertiserName ?? ""),
        clickThroughUrl: p.clickThroughUrl ?? null,
        logoUrl: p.logoUrl ?? null,
        description: p.description ?? null,
        primarySector: p.primarySector ?? null,
        commission: p.maxCommissionRate ?? shaft?.commissionRate ?? shaft?.maxCommissionRate ?? null,
      });
    }
    if (items.length < 100) break;
  }
  return out.filter((p) => p.id);
}

async function awinCoupons(token: string, programIds: string[]) {
  const out: { campaign: Record<string, unknown>; promos: Record<string, unknown>[] }[] = [];
  // API promotions często zwraca 404 per reklamodawca — ograniczamy liczbę zapytań w jednym syncu.
  const ids = programIds.slice(0, 40);
  let consecutive404 = 0;
  for (const aid of ids) {
    const res = await fetch(`https://api.awin.com/advertisers/${aid}/promotions`, { signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      console.error("awin promotions:", res.status);
      if (res.status === 404) {
        consecutive404 += 1;
        if (consecutive404 >= 5) break;
      }
      continue;
    }
    consecutive404 = 0;
    const data = await res.json();
    out.push({ campaign: { id: aid, name: data.advertiserName ?? `Awin ${aid}` }, promos: data.promotions ?? [] });
  }
  return out;
}

// Grupy prowizji Awin: osobny endpoint per reklamodawca (max stawka procentowa
// z grup; przy stawce kwotowej zapisujemy kwotę). Wymaga przyłączonego programu.
async function awinCommissionGroups(token: string, publisherId: string, advertiserIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const aid of advertiserIds) {
    try {
      const res = await fetch(
        `https://api.awin.com/publishers/${encodeURIComponent(publisherId)}/commissiongroups?advertiserId=${encodeURIComponent(aid)}`,
        { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) },
      );
      if (!res.ok) continue;
      const data = await res.json();
      const groups: any[] = data?.commissionGroups ?? [];
      let best: string | null = null;
      let bestVal = -1;
      for (const g of groups) {
        if (g.type === "percentage" && typeof g.percentage === "number" && g.percentage > bestVal) {
          bestVal = g.percentage;
          best = `${g.percentage}%`;
        } else if (g.type === "amount" && typeof g.amount === "number" && bestVal < 0) {
          best = `${g.amount} ${data.currencyCode ?? ""}`.trim();
        }
      }
      if (best) out.set(String(aid), best);
    } catch { /* pojedynczy brak grup nie przerywa syncu */ }
  }
  return out;
}

// ── TradeDoubler ─────────────────────────────────────────────────────────

// Kupony TradeDoubler: jedyny działający endpoint to /1.0/vouchers.json (token w query).
// Każdy kupon niesie programId/programName — z tej samej odpowiedzi budujemy i sklepy, i kupony.
async function tradedoublerVouchers(token: string, programIds: string[]): Promise<Record<string, unknown>[]> {
  const res = await fetch(`https://api.tradedoubler.com/1.0/vouchers.json?token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) {
    console.error("tradedoubler vouchers:", res.status, await res.text());
    return [];
  }
  const data = await res.json();
  const items = Array.isArray(data) ? data : (data.vouchers ?? []);
  if (!programIds.length) return items;
  return items.filter((v: any) => programIds.includes(String(v.programId ?? v.program?.id ?? "")));
}

interface TdProgramStats {
  clicks: number;
  orders: number;
  sales: number;
  commission: number;
  currency: string;
}

// Statystyki per program z raportu program/basic (wymaga tokenu systemu REPORT —
// do uzyskania u supportu TradeDoubler; bez tokenu zwraca pustą mapę).
async function tradedoublerProgramStats(token: string): Promise<Map<string, TdProgramStats>> {
  const out = new Map<string, TdProgramStats>();
  if (!token) return out;
  const since = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const res = await fetch(
    `https://api.tradedoubler.com/1.0/report/program/basic.json?token=${encodeURIComponent(token)}&startDate=${since}&endDate=${new Date().toISOString().slice(0, 10)}`,
    { signal: AbortSignal.timeout(15_000) },
  );
  if (!res.ok) {
    console.error("tradedoubler report:", res.status, await res.text());
    return out;
  }
  const data = await res.json();
  for (const row of data?.report?.items ?? []) {
    const pid = String(row.programId ?? "");
    if (!pid) continue;
    out.set(pid, {
      clicks: Number(row.numberOfClicks ?? row.clicks ?? 0),
      orders: Number(row.numberOfOrders ?? row.orders ?? 0),
      sales: Number(row.sales ?? row.orderValue ?? 0),
      commission: Number(row.publisherCommission ?? row.commission ?? 0),
      currency: String(row.currencyId ?? row.currency ?? "PLN"),
    });
  }
  return out;
}

// Najlepsza przewidywalna prowizja z kuponów programu (pole isPercentage/discountAmount
// w voucherach TD: „15%” lub kwotowa „150 zł za 1000 zł”).
function bestTdCommission(items: Record<string, unknown>[]): string | null {
  const pct = items
    .filter((v) => v.isPercentage === true)
    .map((v) => Number(v.discountAmount ?? 0))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => b - a)[0];
  if (pct != null) return `${pct}%`;
  const amount = items
    .filter((v) => v.isPercentage === false)
    .map((v) => ({ v: Number(v.discountAmount ?? 0), cur: String(v.currencyId ?? "PLN") }))
    .find((x) => Number.isFinite(x.v) && x.v > 0);
  return amount ? `${amount.v.toFixed(0)} ${amount.cur}` : null;
}

async function myLeadOffers(apiKey: string, campaignId: string) {
  const offers: Record<string, unknown>[] = [];
  const page = async (pageParam: string | null): Promise<void> => {
    const params = new URLSearchParams({ api_key: apiKey });
    if (campaignId) params.set("campaign_id", campaignId);
    if (pageParam) params.set("page", pageParam);
    const res = await fetch(`${MYLEAD_API_BASE}/offers?${params}`, { signal: AbortSignal.timeout(15_000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) { console.error("mylead offers:", res.status); return; }
    const data = await res.json();
    const items = Array.isArray(data) ? data : (data.offers ?? data.data ?? []);
    offers.push(...items);
    const next = data?.meta?.next_page ?? data?.next_page ?? null;
    if (next && typeof next === "string" && next !== pageParam) await page(next);
  };
  await page(null);
  return offers;
}

// ── WebPartners (webePartners API v3) ───────────────────────────────────
// Auth: Basic — login = e-mail konta, hasło = klucz API (panel → API).
const WEBEP_API = "https://api2.webepartners.pl";
const WEBEP_RELATION_ACCEPTED = 4;

function webepBasicAuth(email: string, apiKey: string): string {
  const raw = `${email.trim()}:${apiKey.trim()}`;
  const bytes = new TextEncoder().encode(raw);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return `Basic ${btoa(binary)}`;
}

type WebepFetchFail = { ok: false; status: number; body: string };
type WebepFetchOk<T> = { ok: true; data: T };

async function webepartnersFetch<T>(
  email: string,
  apiKey: string,
  path: string,
): Promise<WebepFetchOk<T> | WebepFetchFail> {
  const res = await fetch(`${WEBEP_API}${path}`, {
    headers: {
      Authorization: webepBasicAuth(email, apiKey),
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) {
    const body = await res.text();
    console.error(`webepartners ${path}:`, res.status, body);
    return { ok: false, status: res.status, body };
  }
  return { ok: true, data: await res.json() as T };
}

interface WebepProgram {
  programId?: number;
  programName?: string | null;
  programLogoUrl?: string | null;
  programUrl?: string | null;
  affiliateTrackingProgramUrl?: string | null;
  cpsCommission?: number;
  cpcCommission?: number;
  leadCommission?: number;
  relationId?: number;
  categoryName?: string | null;
}

interface WebepVoucher {
  voucherId?: string;
  voucherName?: string | null;
  voucherCode?: string | null;
  voucherText?: string | null;
  programId?: number;
  voucherTrackingUrl?: string | null;
  voucherUrl?: string | null;
  dateTo?: string;
  relationId?: number | null;
}

async function webepartnersPrograms(
  email: string,
  apiKey: string,
): Promise<{ programmes: WebepProgram[]; apiError?: WebepFetchFail }> {
  const res = await webepartnersFetch<WebepProgram[]>(email, apiKey, "/Wydawca/GetPrograms");
  if (!res.ok) return { programmes: [], apiError: res };
  const data = res.data;
  return { programmes: Array.isArray(data) ? data : [] };
}

async function webepartnersVouchers(
  email: string,
  apiKey: string,
): Promise<{ vouchers: WebepVoucher[]; apiError?: WebepFetchFail }> {
  const res = await webepartnersFetch<WebepVoucher[]>(email, apiKey, "/Wydawca/GetVouchers");
  if (!res.ok) return { vouchers: [], apiError: res };
  const data = res.data;
  return { vouchers: Array.isArray(data) ? data : [] };
}

function webepCommissionLabel(p: WebepProgram): string | null {
  const cps = p.cpsCommission;
  if (cps != null && Number.isFinite(cps) && cps > 0) return `${cps}%`;
  const lead = p.leadCommission;
  if (lead != null && Number.isFinite(lead) && lead > 0) return `${lead} PLN (lead)`;
  const cpc = p.cpcCommission;
  if (cpc != null && Number.isFinite(cpc) && cpc > 0) return `${cpc} PLN (CPC)`;
  return null;
}

// ── Upserts ──────────────────────────────────────────────────────────────

interface StoreUpsert {
  network: string;
  externalId: string;
  name: string;
  description?: string;
  logoUrl?: string | null;
  category?: string;
  affiliateUrl: string;
  rateType?: "percent" | "fixed";
  rateValue?: number;
  networkProgramId?: string;
  networkCommission?: string | null;
}

interface CouponUpsert {
  network: string;
  storeExternalId: string;
  externalId: string;
  code?: string | null;
  title: string;
  description?: string;
  targetUrl: string;
  expiresAt?: string | null;
  networkCommission?: string | null;
}

async function upsertStore(
  admin: any,
  u: StoreUpsert,
  autoCreate: boolean,
  shareRatio: number,
): Promise<string | null> {
  const now = new Date().toISOString();
  // Admin-owned fields (rate_value) are NOT overwritten for existing stores.
  const syncPayload = {
    name: u.name,
    description: u.description ?? null,
    logo_url: u.logoUrl ?? null,
    category: resolveCashbackCategorySlug(u.name, u.category ?? null),
    affiliate_url: u.affiliateUrl,
    network_program_id: u.networkProgramId ?? u.externalId,
    network_commission: u.networkCommission ?? null,
    last_synced_at: now,
    updated_at: now,
  };

  // Najpierw UPDATE (jeden roundtrip) — nie rusza pól admina (rate_value,
  // is_approved, is_active) w istniejących sklepach.
  const { data: updated, error: updErr } = await admin
    .from("cashback_stores")
    .update(syncPayload)
    .eq("network", u.network)
    .eq("external_id", u.externalId)
    .select("id")
    .single();
  if (!updErr && updated) return updated.id;

  // Nie istnieje → INSERT (nowe programy czekają na zatwierdzenie przez admina).
  if (!autoCreate) return null;
  const startRate = userRateFromRaw(u.networkCommission ?? u.rateValue, shareRatio);
  const { data: created, error } = await admin
    .from("cashback_stores")
    .insert({
      ...syncPayload,
      slug: `${slugify(u.name)}-${u.externalId.slice(-6)}`,
      network: u.network,
      external_id: u.externalId,
      rate_type: u.rateType ?? "percent",
      rate_value: startRate,
      is_active: false,
      is_approved: false,
    })
    .select("id")
    .single();
  if (error) { console.error("store insert:", error.message); return null; }
  return created.id;
}

async function upsertCoupon(admin: any, storeDbId: string, c: CouponUpsert) {
  const payload = {
    code: c.code ?? null,
    title: c.title,
    description: c.description ?? null,
    target_url: c.targetUrl,
    expires_at: c.expiresAt ?? null,
    network_commission: c.networkCommission ?? null,
    is_active: !(c.expiresAt && new Date(c.expiresAt) < new Date()),
  };

  // Jeden roundtrip zamiast dwóch (upsert po unikalnym store_id + external_id).
  const { error } = await admin
    .from("cashback_coupons")
    .upsert({ ...payload, store_id: storeDbId, external_id: c.externalId }, { onConflict: "store_id,external_id" });
  if (error) console.error("coupon upsert:", error.message);
}

async function syncNetworkStoresCoupons(
  admin: any,
  network: string,
  stores: StoreUpsert[],
  coupons: CouponUpsert[],
  autoCreate: boolean,
  shareRatio: number,
  translatePl: boolean,
  outOfTime: () => boolean = () => false,
) {
  const now = new Date().toISOString();

  const translateCap = 28;
  const doTranslate = translatePl
    && stores.length <= translateCap
    && coupons.length <= translateCap;
  if (translatePl && !doTranslate) {
    console.warn(
      `cashback-sync ${network}: pomijam translate PL (stores=${stores.length}, coupons=${coupons.length}, limit=${translateCap})`,
    );
  }
  if (doTranslate) {
    for (const s of stores) {
      if (outOfTime()) break;
      s.name = (await translateToPolishIfNeeded(s.name, true)) ?? s.name;
      if (s.description) s.description = (await translateToPolishIfNeeded(s.description, true)) ?? s.description;
    }
    for (const c of coupons) {
      if (outOfTime()) break;
      c.title = (await translateToPolishIfNeeded(c.title, true)) ?? c.title;
      if (c.description) c.description = (await translateToPolishIfNeeded(c.description, true)) ?? c.description;
    }
  }

  // 1) UPDATE istniejących po kluczu sieciowym — 1 roundtrip na całą partię
  // (nie rusza pól admina: rate_value, is_approved, is_active).
  let storesTouched = 0;
  const storeIdByExternal = new Map<string, string>();
  if (stores.length) {
    const { data: existingRows } = await admin
      .from("cashback_stores")
      .select("id, external_id, name, description, logo_url, affiliate_url, network_program_id, network_commission, category_locked")
      .eq("network", network);
    const existingByExt = new Map<string, any>();
    for (const row of existingRows ?? []) {
      storeIdByExternal.set(String(row.external_id), row.id);
      existingByExt.set(String(row.external_id), row);
    }

    // Aktualizujemy TYLKO sklepy, których dane faktycznie się zmieniły
    // (każdy roundtrip to koszt — bez zmian nie ma sensu go płacić).
    const changed = stores.filter((s) => {
      const ex = existingByExt.get(s.externalId);
      if (!ex) return false;
      return ex.name !== s.name
        || (ex.description ?? null) !== (s.description ?? null)
        || (ex.logo_url ?? null) !== (s.logoUrl ?? null)
        || ex.affiliate_url !== s.affiliateUrl
        || (ex.network_program_id ?? null) !== (s.networkProgramId ?? s.externalId)
        || (ex.network_commission ?? null) !== (s.networkCommission ?? null);
    });
    for (const s of changed) {
      const id = storeIdByExternal.get(s.externalId)!;
      const exRow = existingByExt.get(s.externalId)!;
      const patch: Record<string, unknown> = {
        name: s.name,
        description: s.description ?? null,
        logo_url: s.logoUrl ?? null,
        affiliate_url: s.affiliateUrl,
        network_program_id: s.networkProgramId ?? s.externalId,
        network_commission: s.networkCommission ?? null,
        rate_type: s.rateType ?? "percent",
        rate_value: userRateFromRaw(s.networkCommission ?? s.rateValue, shareRatio),
        last_synced_at: now,
        updated_at: now,
      };
      if (!exRow.category_locked) {
        patch.category = resolveCashbackCategorySlug(s.name, s.category ?? null);
      }
      const { error } = await admin.from("cashback_stores").update(patch).eq("id", id);
      if (!error) storesTouched++;
      if (outOfTime()) break;
    }
  }

  // 2) INSERT nowych (jedna partia, jeden roundtrip).
  const toInsert = stores
    .filter((s) => !storeIdByExternal.has(s.externalId))
    .slice(0, autoCreate ? stores.length : 0)
    .map((s) => ({
      slug: `${slugify(s.name)}-${s.externalId.slice(-6)}`,
      network,
      external_id: s.externalId,
      name: s.name,
      description: s.description ?? null,
      logo_url: s.logoUrl ?? null,
      category: resolveCashbackCategorySlug(s.name, s.category ?? null),
      affiliate_url: s.affiliateUrl,
      network_program_id: s.networkProgramId ?? s.externalId,
      network_commission: s.networkCommission ?? null,
      rate_type: s.rateType ?? "percent",
      rate_value: userRateFromRaw(s.networkCommission ?? s.rateValue, shareRatio),
      // auto_import: tylko rejestracja — publikacja po zatwierdzeniu w panelu cashback.
      is_active: false,
      is_approved: false,
      last_synced_at: now,
      updated_at: now,
    }));
  if (toInsert.length) {
    const { data: inserted, error: insErr } = await admin
      .from("cashback_stores")
      .upsert(toInsert, { onConflict: "network,external_id" })
      .select("id, external_id");
    if (!insErr && inserted) {
      for (const row of inserted) storeIdByExternal.set(String(row.external_id), row.id);
      storesTouched += inserted.length;
    } else if (insErr) {
      console.error("store batch insert:", insErr.message);
    }
  }

  // 3) Kupony — jedna partia na wszystko (1 roundtrip).
  const couponRows = coupons.map((c) => {
    let storeId = storeIdByExternal.get(c.storeExternalId);
    if (!storeId && autoCreate) {
      // powłoka sklepu dla kuponu bez sklepu — partia niżej
      storeId = `shell:${c.storeExternalId}` as any;
    }
    return { c, storeId };
  });
  // Najpierw partia powłok dla nowych sklepów z kuponów:
  const shellExternals = [...new Set(couponRows.filter((r) => typeof r.storeId === "string" && (r.storeId as string).startsWith("shell:")).map((r) => (r.storeId as string).slice(6)))];
  if (autoCreate && shellExternals.length) {
    const { data: shellInserted, error: shellErr } = await admin
      .from("cashback_stores")
      .upsert(
        shellExternals.map((ext) => ({
          slug: `sklep-${ext.slice(-6)}`,
          network,
          external_id: ext,
          name: `Sklep ${ext}`,
          is_active: false,
          is_approved: false,
          last_synced_at: now,
          updated_at: now,
        })),
        { onConflict: "network,external_id" },
      )
      .select("id, external_id");
    if (!shellErr && shellInserted) {
      for (const row of shellInserted) storeIdByExternal.set(String(row.external_id), row.id);
    }
  }
  const couponUpserts = couponRows
    .filter((r) => r.storeId && !(typeof r.storeId === "string" && (r.storeId as string).startsWith("shell:")))
    .map((r) => {
      const c = r.c;
      return {
        store_id: storeIdByExternal.get(c.storeExternalId),
        external_id: c.externalId,
        code: c.code ?? null,
        title: c.title,
        description: c.description ?? null,
        target_url: c.targetUrl,
        expires_at: c.expiresAt ?? null,
        network_commission: c.networkCommission ?? null,
        is_active: !(c.expiresAt && new Date(c.expiresAt) < new Date()),
      };
    })
    .filter((row) => row.store_id);
  let couponsTouched = 0;
  const CHUNK = 200;
  for (let i = 0; i < couponUpserts.length; i += CHUNK) {
    const { error } = await admin
      .from("cashback_coupons")
      .upsert(couponUpserts.slice(i, i + CHUNK), { onConflict: "store_id,external_id" });
    if (error) { console.error("coupon batch upsert:", error.message); break; }
    couponsTouched += couponUpserts.slice(i, i + CHUNK).length;
  }

  return { stores: storesTouched, coupons: couponsTouched };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }
  if (req.method !== "GET" && req.method !== "POST") {
    return json(req, { error: "Method not allowed" }, 405);
  }
  try {
    const authz = await authorizePrivilegedSync(req);
    if (!authz.authorized) {
      const originFail = requireAllowedOrigin(req, methods);
      if (originFail) return originFail;
      return json(req, { error: authz.error }, authz.status);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: settings } = await admin
      .from("site_settings")
      .select("setting_key, setting_value")
      .or("setting_key.like.cashback_%,setting_key.in.(admitad_client_id,admitad_client_secret,admitad_website_id,awin_api_token,tradedoubler_api_token,tradedoubler_vouchers_token,mylead_api_key,mylead_campaign_id,awin_publisher_id,tradedoubler_site_id,webepartners_api_email,webepartners_api_key)");

    const get = (key: string, def = "") =>
      settings?.find(s => s.setting_key === key)?.setting_value ?? def;

    if (get("cashback_sync_enabled", "false") !== "true") {
      return json(req, { ok: true, message: "Auto-sync wyłączony (cashback_sync_enabled != true)" });
    }

    const url = new URL(req.url);
    let onlyNetwork: string | null = url.searchParams.get("network");
    if (!onlyNetwork && req.method === "POST") {
      const ct = req.headers.get("content-type") ?? "";
      if (ct.includes("application/json")) {
        try {
          const body = await req.json() as { network?: string };
          if (typeof body?.network === "string" && body.network.trim()) {
            onlyNetwork = body.network.trim();
          }
        } catch {
          /* puste body OK */
        }
      }
    }

    const autoCreate = get("cashback_auto_import_stores", "false") === "true";
    const shareRatio = parseShareRatio(get("cashback_user_share_percent", "45"));
    const translatePl = get("cashback_translate_to_pl", "true") === "true";
    const summary: Record<string, unknown>[] = [];
    // Jeden sync na sieć (cron VPS) = krótszy budżet; pełny = wszystkie sieci po kolei w osobnych requestach.
    const deadlineMs =
      onlyNetwork === "webepartners" ? 180_000
      : onlyNetwork === "admitad" ? 120_000
        : onlyNetwork ? 90_000
          : 120_000;
    const deadline = Date.now() + deadlineMs;
    const outOfTime = () => Date.now() >= deadline;

    const runMylead = async () => {
    // ── MyLead ──
    if (get("cashback_sync_mylead", "false") === "true") {
      const apiKey = get("mylead_api_key");
      const campaignId = get("cashback_sync_program_ids_mylead") || get("mylead_campaign_id");
      if (apiKey) {
        try {
          const offers = await myLeadOffers(apiKey, campaignId);
          const stores: StoreUpsert[] = [];
          const cpons: CouponUpsert[] = [];
          for (const o of offers) {
            const externalId = String(o.id || o.offer_id || "");
            if (!externalId) continue;
            const name = String(o.name || o.title || `MyLead ${externalId}`);
            const tracking = String(o.tracking_url || o.affiliate_url || o.url || "");
            const payout = parseFloat(String(o.payout ?? o.commission ?? "0")) || 0;
            stores.push({
              network: "mylead",
              externalId,
              name,
              description: o.description || o.short_description || null,
              logoUrl: o.image || o.logo || o.thumbnail || null,
              category: o.category ? normalizeCashbackCategorySlug(String(o.category)) : "inne",
              affiliateUrl: tracking || `https://api.mylead.global/v1/offer/${externalId}`,
              rateType: "fixed",
              rateValue: payout,
              networkProgramId: externalId,
              networkCommission: o.payout != null ? String(o.payout) : null,
            });
            if (tracking) {
              cpons.push({
                network: "mylead",
                storeExternalId: externalId,
                externalId: `${externalId}-action`,
                code: null,
                title: name,
                description: o.description || null,
                targetUrl: tracking,
                expiresAt: null,
              });
            }
          }
          const r = await syncNetworkStoresCoupons(admin, "mylead", stores, cpons, autoCreate, shareRatio, translatePl, outOfTime);
          summary.push({ network: "mylead", status: "ok", ...r });
        } catch (err) {
          console.error("mylead sync:", err);
          summary.push({ network: "mylead", status: "error", message: String(err) });
        }
      } else {
        summary.push({ network: "mylead", status: "not_configured", hint: "wpisz mylead_api_key poniżej" });
      }
    }

    };
    const runAwin = async () => {
    // ── Awin ──
    if (get("cashback_sync_awin", "true") === "true") {
      const token = get("awin_api_token");
      const publisherId = get("awin_publisher_id");
      const manualIds = get("cashback_sync_program_ids_awin")
        .split(",").map(s => s.trim()).filter(Boolean);
      const autoAll = get("cashback_sync_awin_auto_all", "true") === "true";

      if (token && publisherId && (autoAll || manualIds.length)) {
        try {
          let joined: AwinProgramme[] = [];
          if (autoAll) {
            joined = await awinJoinedProgrammes(token, publisherId);
          }
          const joinedById = new Map(joined.map(p => [p.id, p]));
          const allIds = [...new Set([...joined.map(p => p.id), ...manualIds])];
          const commissionByAid = await awinCommissionGroups(token, publisherId, allIds);

          // Sklep tworzymy dla KAŻDEGO programu (nie tylko tych z kuponami).
          const stores: StoreUpsert[] = [];
          const cpons: CouponUpsert[] = [];
          if (outOfTime()) {
            summary.push({ network: "awin", status: "skipped", message: "przekroczono budżet czasu — dokończy się przy następnym syncu" });
          } else
          for (const pid of allIds) {
            const p = joinedById.get(pid);
            stores.push({
              network: "awin",
              externalId: pid,
              name: String(p?.name ?? `Awin ${pid}`),
              description: p?.description ?? null,
              logoUrl: p?.logoUrl ?? null,
              category: p?.primarySector ? normalizeCashbackCategorySlug(String(p.primarySector)) : undefined,
              affiliateUrl: p?.clickThroughUrl
                ?? `https://www.awin1.com/cread.php?awinmid=${pid}&awinaffid=${encodeURIComponent(publisherId)}`,
              rateType: "percent",
              rateValue: parseCommissionValue(commissionByAid.get(pid) ?? p?.commission) ?? 0,
              networkProgramId: pid,
              networkCommission: commissionByAid.get(pid) ?? (p?.commission != null ? `${p.commission}%` : null),
            });
          }
          for (const { campaign, promos } of await awinCoupons(token, allIds)) {
            for (const pr of promos) {
              const target = pr.link ?? pr.trackingLink ?? "";
              if (!target) continue;
              cpons.push({
                network: "awin",
                storeExternalId: String(campaign.id),
                externalId: String(pr.id ?? `${campaign.id}-${pr.promoType}-${pr.title ?? ""}`.slice(0, 60)),
                code: pr.code ?? null,
                title: pr.title ?? pr.description ?? "Promocja Awin",
                description: pr.description ?? null,
                targetUrl: String(target),
                expiresAt: pr.endDate ?? pr.endDateUtc ?? null,
              });
            }
          }
          const r = await syncNetworkStoresCoupons(admin, "awin", stores, cpons, autoCreate, shareRatio, translatePl, outOfTime);
          summary.push({ network: "awin", status: "ok", programmes: allIds.length, ...r });
        } catch (err) {
          console.error("awin sync:", err);
          summary.push({ network: "awin", status: "error", message: String(err) });
        }
      } else {
        summary.push({
          network: "awin",
          status: "not_configured",
          hint: !token
            ? "ustaw awin_api_token"
            : !publisherId
              ? "wpisz awin_publisher_id (ID wydawcy Awin)"
              : "brak programów do pobrania",
        });
      }
    }

    };
    const runTd = async () => {
    // ── TradeDoubler ──
    if (get("cashback_sync_tradedoubler", "true") === "true") {
      // TradeDoubler wymaga osobnego tokenu dla systemu VOUCHERS (Account → Manage tokens).
      const token = get("tradedoubler_vouchers_token") || get("tradedoubler_api_token");
      const siteId = get("tradedoubler_site_id");
      const manualIds = get("cashback_sync_program_ids_tradedoubler")
        .split(",").map(s => s.trim()).filter(Boolean);

      if (token && siteId) {
        try {
          const vouchers = await tradedoublerVouchers(token, manualIds);
          // Grupujemy kupony po programie — z tej samej grupy powstaje sklep.
          const byProgram = new Map<string, Record<string, unknown>[]>();
          for (const v of vouchers) {
            const pid = String(v.programId ?? v.program?.id ?? "");
            if (!pid) continue;
            const list = byProgram.get(pid) ?? [];
            list.push(v);
            byProgram.set(pid, list);
          }
          const stores: StoreUpsert[] = [];
          const cpons: CouponUpsert[] = [];
          if (outOfTime()) {
            summary.push({ network: "tradedoubler", status: "skipped", message: "przekroczono budżet czasu — dokończy się przy następnym syncu" });
          } else
          for (const [pid, items] of byProgram) {
            const name = String(items[0]?.programName ?? items[0]?.program?.name ?? `TradeDoubler ${pid}`);
            const logo = items.map((v) => v.logoPath).find((l) => typeof l === "string" && l) ?? null;
            stores.push({
              network: "tradedoubler",
              externalId: pid,
              name,
              logoUrl: logo,
              affiliateUrl: `https://clk.tradedoubler.com/click?p=${pid}&a=${encodeURIComponent(siteId)}`,
              rateType: "percent",
              rateValue: parseCommissionValue(bestTdCommission(items)) ?? 0,
              networkProgramId: pid,
              networkCommission: bestTdCommission(items),
            });
            for (const p of items) {
              const target = String(p.defaultTrackUri ?? p.defaultTrackingUrl ?? p.trackingUrl ?? p.url ?? "");
              if (!target) continue;
              cpons.push({
                network: "tradedoubler",
                storeExternalId: pid,
                externalId: String(p.id ?? `${pid}-${p.code ?? p.title ?? ""}`.slice(0, 60)),
                code: p.code ?? null,
                title: String(p.title ?? p.description ?? "Kupon TradeDoubler"),
                description: p.description ?? null,
                targetUrl: target,
                expiresAt: p.expirationDate ?? null,
              });
            }
          }
          const r = await syncNetworkStoresCoupons(admin, "tradedoubler", stores, cpons, autoCreate, shareRatio, translatePl, outOfTime);
          summary.push({
            network: "tradedoubler",
            status: "ok",
            programmes: byProgram.size,
            ...r,
          });
        } catch (err) {
          console.error("tradedoubler sync:", err);
          summary.push({ network: "tradedoubler", status: "error", message: String(err) });
        }
      } else {
        summary.push({
          network: "tradedoubler",
          status: "not_configured",
          hint: !token
            ? "ustaw token VOUCHERS w polu „TradeDoubler — token VOUCHERS”"
            : !siteId
              ? "wpisz tradedoubler_site_id (ID witryny TradeDoubler)"
              : "brak kuponów do pobrania (token VOUCHERS bez uprawnień lub brak kuponów w sieci)",
        });
      }
    }

    };
    const runAdmitad = async () => {
    // ── Admitad ──
    const tAdmitad0 = Date.now();
    if (get("cashback_sync_admitad", "true") === "true") {
      const clientId = get("admitad_client_id");
      const clientSecret = get("admitad_client_secret");
      const programIds = get("cashback_sync_program_ids_admitad");
      if (clientId && clientSecret) {
        try {
          const token = await admitadToken(clientId, clientSecret);
          if (!token) {
            summary.push({ network: "admitad", status: "auth_error" });
          } else {
            const admitadWebsite = get("admitad_website_id") || await (async () => {
              const res = await fetch("https://api.admitad.com/websites/?limit=1", { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
              if (!res.ok) return "";
              const d = await res.json();
              return String(d.results?.[0]?.id ?? "");
            })();
            const { coupons, campaigns } = await admitadCoupons(token, programIds);
            // Pole "connected" oznacza, że konto wydawcy jest przyłączone do programu.
            const connected = campaigns.filter((c: any) => c.connected === true);
            // Linki afiliacyjne sklepów: gotowe linki z poprzednich synców są
            // ponownie używane — deeplinki generujemy tylko dla NOWYCH programów
            // (pełna generacja trwa zbyt długo i wywala timeout bramki).
            const { data: existingAdmitadStores } = await admin
              .from("cashback_stores")
              .select("external_id, affiliate_url")
              .eq("network", "admitad");
            const existingUrlByExt = new Map<string, string>(
              (existingAdmitadStores ?? []).map((s: any) => [String(s.external_id), String(s.affiliate_url ?? "")]),
            );
            const deeplinkByCampaign = new Map<string, string>();
            if (admitadWebsite) {
              const maxDeeplinks = onlyNetwork === "admitad" ? 25 : 12;
              let deeplinkCount = 0;
              for (const c of connected) {
                const cid = String(c.id);
                const known = existingUrlByExt.get(cid);
                // Prawdziwe deeplinki siedzą na alitems.com / ad.admitad.com —
                // fallback "admitad.com/redirect/campaign/…" to zaślepka, którą warto odświeżyć.
                if (known && !known.includes("admitad.com/redirect/campaign")) { deeplinkByCampaign.set(cid, known); continue; }
                if (outOfTime() || deeplinkCount >= maxDeeplinks) break;
                const siteUrl = String(c.site_url ?? "");
                if (!siteUrl) continue;
                const link = await admitadDeeplink(token, admitadWebsite, cid, siteUrl);
                deeplinkCount += 1;
                if (link && link !== siteUrl) deeplinkByCampaign.set(cid, link);
              }
            }
            const connectedSlice = connected.slice(0, 120);
            const stores: StoreUpsert[] = connectedSlice
              .map((c: any) => {
                const saleActions = (c.actions ?? []).filter((a: any) => a.type === "sale");
                const paymentSizes = saleActions.map((a: any) => String(a.payment_size ?? "")).filter(Boolean);
                const bestPct = saleActions
                  .map((a: any) => parseCommissionValue(a.payment_size))
                  .filter((v): v is number => v != null)
                  .sort((a, b) => b - a)[0] ?? null;
                return {
                  network: "admitad",
                  externalId: String(c.id),
                  name: c.name ?? `Admitad ${c.id}`,
                  description: c.description ?? null,
                  logoUrl: c.image ?? c.logo ?? null,
                  category: c.categories?.[0]?.name
                    ? normalizeCashbackCategorySlug(c.categories[0].name)
                    : resolveCashbackCategorySlug(String(c.name ?? "")),
                  affiliateUrl: deeplinkByCampaign.get(String(c.id)) ?? c.site_url ?? `https://admitad.com/redirect/campaign/${c.id}/`,
                  rateType: "percent",
                  rateValue: bestPct ?? 0,
                  networkProgramId: String(c.id),
                  networkCommission: paymentSizes.length ? paymentSizes.join(", ") : null,
                };
              });
            const cpons: CouponUpsert[] = [];
            for (const c of coupons) {
              if (outOfTime()) break;
              const cid = String(c.campaign?.id ?? "unknown");
              const siteUrl = stores.find((s) => s.externalId === cid)?.affiliateUrl ?? "";
              let target = c.promocode_link ?? c.goto_link ?? c.gotolink ?? "";
              if (!target && siteUrl && admitadWebsite) {
                if (outOfTime()) break;
                target = await admitadDeeplink(token, admitadWebsite, cid, siteUrl);
              }
              if (!target) continue;
              cpons.push({
                network: "admitad",
                storeExternalId: cid,
                externalId: String(c.id),
                code: c.promocode ?? null,
                title: c.name ?? "Kupon",
                description: c.description ?? null,
                targetUrl: target,
                expiresAt: c.date_end ?? null,
              });
            }
            const r = await syncNetworkStoresCoupons(admin, "admitad", stores, cpons, autoCreate, shareRatio, translatePl, outOfTime);
            summary.push({
              network: "admitad",
              status: "ok",
              ...r,
              connected: connected.length,
              couponsFetched: coupons.length,
              reusedLinks: [...deeplinkByCampaign.values()].filter((l) => !l.includes("admitad.com/redirect")).length,
              elapsedMs: Date.now() - tAdmitad0,
              outOfTime: outOfTime(),
            });
          }
        } catch (err) {
          console.error("admitad sync:", err);
          summary.push({ network: "admitad", status: "error", message: String(err) });
        }
      } else {
        summary.push({ network: "admitad", status: "not_configured", hint: "wpisz admitad_client_id i admitad_client_secret w polach powyżej" });
      }
    }

    };

    const runWebepartners = async () => {
      if (get("cashback_sync_webepartners", "false") !== "true") return;
      const email = get("webepartners_api_email").trim();
      const apiKey = get("webepartners_api_key").trim();
      const manualIds = get("cashback_sync_program_ids_webepartners")
        .split(",").map((s) => s.trim()).filter(Boolean);
      if (!email || !apiKey) {
        summary.push({
          network: "webepartners",
          status: "not_configured",
          hint: "wpisz webepartners_api_email (e-mail konta) i webepartners_api_key (klucz z panelu WebPartners → API)",
        });
        return;
      }
      try {
        const { programmes, apiError: programsApiError } = await webepartnersPrograms(email, apiKey);
        if (programsApiError) {
          const auth = programsApiError.status === 401 || programsApiError.status === 403;
          summary.push({
            network: "webepartners",
            status: auth ? "auth_failed" : "error",
            hint: auth
              ? "Odrzucone logowanie API — sprawdź e-mail konta i klucz API (Basic Auth)"
              : `API GetPrograms HTTP ${programsApiError.status}`,
          });
          return;
        }
        const accepted = programmes.filter((p) => p.relationId === WEBEP_RELATION_ACCEPTED);
        const filtered = manualIds.length
          ? accepted.filter((p) => manualIds.includes(String(p.programId ?? "")))
          : accepted;
        const stores: StoreUpsert[] = [];
        for (const p of filtered) {
          const externalId = String(p.programId ?? "");
          if (!externalId) continue;
          const tracking = p.affiliateTrackingProgramUrl || p.programUrl || "";
          if (!tracking) continue;
          const comm = webepCommissionLabel(p);
          const cps = p.cpsCommission;
          stores.push({
            network: "webepartners",
            externalId,
            name: p.programName || `WebPartners ${externalId}`,
            logoUrl: p.programLogoUrl ?? null,
            category: p.categoryName
              ? normalizeCashbackCategorySlug(p.categoryName)
              : resolveCashbackCategorySlug(String(p.programName ?? "")),
            affiliateUrl: tracking,
            rateType: cps != null && cps > 0 ? "percent" : "fixed",
            rateValue: cps != null && cps > 0 ? cps : (p.leadCommission ?? p.cpcCommission ?? 0),
            networkProgramId: externalId,
            networkCommission: comm,
          });
        }
        const voucherResult = outOfTime()
          ? { vouchers: [] as WebepVoucher[] }
          : await webepartnersVouchers(email, apiKey);
        const cpons: CouponUpsert[] = [];
        for (const v of voucherResult.vouchers) {
          if (v.relationId != null && v.relationId !== WEBEP_RELATION_ACCEPTED) continue;
          const pid = String(v.programId ?? "");
          if (!pid) continue;
          if (manualIds.length && !manualIds.includes(pid)) continue;
          const target = v.voucherTrackingUrl || v.voucherUrl || "";
          if (!target) continue;
          cpons.push({
            network: "webepartners",
            storeExternalId: pid,
            externalId: String(v.voucherId ?? `${pid}-${v.voucherCode ?? v.voucherName ?? ""}`.slice(0, 80)),
            code: v.voucherCode ?? null,
            title: v.voucherName || v.voucherCode || "Kod WebPartners",
            description: v.voucherText ?? null,
            targetUrl: target,
            expiresAt: v.dateTo ?? null,
          });
        }
        const r = await syncNetworkStoresCoupons(admin, "webepartners", stores, cpons, autoCreate, shareRatio, translatePl, outOfTime);
        const hint =
          filtered.length === 0 && programmes.length > 0
            ? "Brak programów z relationId=4 (zaakceptowane) — zaakceptuj programy w panelu webepartners.pl"
            : filtered.length === 0 && programmes.length === 0
              ? "API zwróciło 0 programów — sprawdź konto wydawcy"
              : stores.length > 0 && r.stores === 0 && !autoCreate
                ? "Programy pobrane, ale cashback_auto_import_stores=off — włącz auto-dodawanie lub zaimportuj ręcznie w Cashback"
                : undefined;
        summary.push({
          network: "webepartners",
          status: "ok",
          programmes: filtered.length,
          programmesTotal: programmes.length,
          preparedStores: stores.length,
          autoImport: autoCreate,
          ...(hint ? { hint } : {}),
          ...r,
        });
      } catch (err) {
        console.error("webepartners sync:", err);
        summary.push({ network: "webepartners", status: "error", message: String(err) });
      }
    };

    // Sieci pominięte w poprzednim syncu (limicie czasu) idą pierwsze —
    // dzięki rotacji każda sieć odświeża się cyklicznie mimo budżetu 150 s.
    let order = ["mylead", "awin", "tradedoubler", "webepartners", "admitad"];
    if (onlyNetwork) {
      if (!order.includes(onlyNetwork)) {
        return json(req, { error: `Nieznana sieć: ${onlyNetwork}` }, 400);
      }
      order = [onlyNetwork];
    }
    try {
      const prio = JSON.parse(get("cashback_sync_priority", "[]"));
      if (Array.isArray(prio) && !onlyNetwork) {
        order = [...prio.filter((n: string) => order.includes(n)), ...order.filter((n: string) => !prio.includes(n))];
      }
    } catch { /* domyślna kolejność */ }
    const runners: Record<string, () => Promise<void>> = {
      mylead: runMylead,
      awin: runAwin,
      tradedoubler: runTd,
      webepartners: runWebepartners,
      admitad: runAdmitad,
    };
    for (const n of order) {
      if (outOfTime()) {
        // Sieć nie zdążyła w tym syncu — dostaje priorytet w następnym.
        summary.push({ network: n, status: "skipped", message: "przekroczono budżet czasu — priorytet przy następnym syncu" });
        continue;
      }
      try {
        await runners[n]();
      } catch (err) {
        console.error(`cashback-sync runner ${n}:`, err);
        summary.push({ network: n, status: "error", message: String(err) });
      }
      // Sieć zgłosiła "ok", ale budżet wyczerpał się zanim cokolwiek zapisała
      // (0 sklepów, 0 kuponów) — traktuj jak pominiętą, by dostała priorytet następnym razem.
      if (outOfTime()) {
        const entry = summary.find((r) => r.network === n);
        if (entry && entry.status === "ok" && entry.stores === 0 && entry.coupons === 0) {
          entry.status = "skipped";
          entry.message = "przekroczono budżet czasu — priorytet przy następnym syncu";
        }
      }
    }

    const skippedNetworks = summary.filter((r) => r.status === "skipped").map((r) => r.network);
    if (skippedNetworks.length || get("cashback_sync_priority", "[]") !== "[]") {
      await admin
        .from("site_settings")
        .upsert({ setting_key: "cashback_sync_priority", setting_value: JSON.stringify(skippedNetworks), updated_date: new Date().toISOString() }, { onConflict: "setting_key" });
    }

    await admin
      .from("site_settings")
      .update({ setting_value: new Date().toISOString(), updated_date: new Date().toISOString() })
      .eq("setting_key", "cashback_last_sync_at");

    return json(req, { ok: true, synced_at: new Date().toISOString(), networks: summary });
  } catch (err) {
    console.error("cashback-sync error:", err);
    return json(req, { error: "Błąd synchronizacji." }, 500);
  }
});
