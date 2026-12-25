import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { authorizePrivilegedSync } from "../_shared/syncAuth.ts";

const methods = "GET, POST, PUT, DELETE, OPTIONS";

/** Akcje z danymi wydawcy / naliczaniem punktów — tylko moderator lub cron. */
const PRIVILEGED_ACTIONS = new Set([
  "sync",
  "applications",
  "provisions",
  "application",
  "provision",
]);

const MAX_SYNC_PAGES = 10;
const DEFAULT_DAYS = 30;

function response(req: Request, body: unknown, status = 200) {
  return jsonCors(req, body, status, methods);
}

function inferActionType(value: unknown): string {
  const text = String(value ?? "").toLowerCase();
  if (text.includes("hipotec") || text.includes("mortgage")) return "mortgage";
  if (text.includes("konsolid") || text.includes("consolid")) return "consolidation";
  if (text.includes("gotów") || text.includes("gotow") || text.includes("cash") || text.includes("kredyt")) return "loan";
  if (text.includes("oszczęd") || text.includes("oszczed") || text.includes("saving")) return "savings_account";
  if (text.includes("lokat") || text.includes("deposit")) return "investment";
  if (text.includes("firm") || text.includes("business")) return "business_account";
  if (text.includes("konto") || text.includes("account")) return "account";
  return "other";
}

function getProvisionValue(provision: Record<string, unknown>): number {
  const candidates = [provision.ProvisionCPC, provision.ProvisionCPL, provision.ProvisionCPS, provision.Provision];
  for (const value of candidates) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

async function authenticate(apiUrl: string, login: string, password: string, configuredToken: string) {
  if (configuredToken) return configuredToken;
  if (!login || !password) throw new Error("M2M credentials are not configured");

  const authResponse = await fetch(`${apiUrl}/authorization`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ login, password }),
    signal: AbortSignal.timeout(15000),
  });
  if (!authResponse.ok) throw new Error("M2M authorization failed");
  const authData = await authResponse.json();
  const token = authData?.token ?? authData?.data?.token;
  if (!token || typeof token !== "string") throw new Error("M2M authorization returned no token");
  return token;
}

async function fetchM2M(apiUrl: string, token: string, path: string, params: Record<string, string> = {}) {
  const requestUrl = new URL(`${apiUrl}${path}`);
  Object.entries(params).forEach(([key, value]) => requestUrl.searchParams.set(key, value));
  const apiResponse = await fetch(requestUrl, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  if (!apiResponse.ok) throw new Error(`M2M request failed: ${apiResponse.status}`);
  return apiResponse.json();
}

function pageRows(payload: any): Record<string, unknown>[] {
  return Array.isArray(payload) ? payload : (Array.isArray(payload?.data) ? payload.data : []);
}

async function fetchAllProvisions(apiUrl: string, token: string, from: string, to: string) {
  const rows: Record<string, unknown>[] = [];
  let nextUrl: string | null = null;
  for (let page = 0; page < MAX_SYNC_PAGES; page++) {
    const payload = nextUrl
      ? await fetch(nextUrl, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, signal: AbortSignal.timeout(20000) }).then(async (res) => {
          if (!res.ok) throw new Error(`M2M pagination failed: ${res.status}`);
          return res.json();
        })
      : await fetchM2M(apiUrl, token, "/provision", { from, to, sortBy: "DateProvision" });
    rows.push(...pageRows(payload));
    nextUrl = typeof payload?.next_page_url === "string" ? payload.next_page_url : null;
    if (!nextUrl) break;
  }
  return rows;
}

async function getRules(supabase: any) {
  const { data } = await supabase
    .from("partner_product_rules")
    .select("action_type, action_label, points_awarded")
    .eq("partner_slug", "money2money")
    .eq("is_active", true);
  return data ?? [];
}

function pointsForAction(rules: any[], actionType: string): number {
  const rule = rules.find((item) => item.action_type === actionType);
  return Number(rule?.points_awarded ?? 100) || 0;
}

async function syncProvisions(supabase: any, apiUrl: string, token: string, days: number) {
  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
  const from = start.toISOString().slice(0, 10);
  const to = end.toISOString().slice(0, 10);
  const provisions = await fetchAllProvisions(apiUrl, token, from, to);
  const rules = await getRules(supabase);
  let imported = 0;
  let awarded = 0;
  let skipped = 0;

  for (const provision of provisions) {
    const applicationId = String(provision.IDApplication ?? "").trim();
    const epi = String(provision.EPI ?? "").trim();
    const epi2 = String(provision.EPI2 ?? "").trim();
    const referralCode = epi || epi2;
    if (!applicationId || !referralCode) {
      skipped++;
      continue;
    }

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("id")
      .in("referral_code", [epi, epi2].filter(Boolean))
      .limit(1)
      .maybeSingle();
    if (!profile?.id) {
      skipped++;
      continue;
    }

    const productName = String(provision.ProductName ?? provision.OffererName ?? "Oferta M2M");
    const actionType = inferActionType(productName);
    const points = pointsForAction(rules, actionType);
    const value = getProvisionValue(provision);
    const { data: existing } = await supabase
      .from("partner_transactions")
      .select("id, status")
      .eq("partner_slug", "money2money")
      .eq("external_order_id", applicationId)
      .limit(1)
      .maybeSingle();

    if (existing?.status === "confirmed" || existing?.status === "paid") {
      skipped++;
      continue;
    }

    if (existing) {
      await supabase.from("partner_transactions").update({
        status: "confirmed",
        points_earned: points,
        commission_value: Math.round(value * 100),
        value_pln: value || null,
        amount: value || null,
        updated_date: new Date().toISOString(),
      }).eq("id", existing.id);
    } else {
      const { error } = await supabase.from("partner_transactions").insert({
        user_id: profile.id,
        partner_slug: "money2money",
        action_type: actionType,
        action_description: productName,
        points_earned: points,
        commission_value: Math.round(value * 100),
        value_pln: value || null,
        amount: value || null,
        status: "confirmed",
        external_order_id: applicationId,
        created_date: new Date().toISOString(),
        updated_date: new Date().toISOString(),
      });
      if (error) {
        console.error("M2M transaction insert failed", error.message);
        continue;
      }
      imported++;
    }

    const { error: awardError } = await supabase.rpc("award_points_for_user", {
      p_user_id: profile.id,
      p_amount: points,
      p_type: "cashback",
      p_description: `Money2Money: ${productName}`,
      p_reference_id: applicationId,
    });
    if (awardError) {
      console.error("M2M points award failed", awardError.message);
    } else {
      awarded++;
      await supabase.from("notifications").insert({
        user_id: profile.id,
        type: "achievement",
        title: `+${points} punktów za ${productName}!`,
        message: "Prowizja z Money2Money została potwierdzona.",
        is_read: false,
        created_date: new Date().toISOString(),
        updated_date: new Date().toISOString(),
      });
    }
  }

  return { imported, awarded, skipped, total: provisions.length, from, to };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action") || "products";

  if (!PRIVILEGED_ACTIONS.has(action)) {
    const originFail = requireAllowedOrigin(req, methods);
    if (originFail) return originFail;
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    if (PRIVILEGED_ACTIONS.has(action)) {
      const authz = await authorizePrivilegedSync(req);
      if (!authz.authorized) {
        return response(req, { error: authz.error }, authz.status);
      }

      const { data: settings } = await supabase
        .from("site_settings")
        .select("setting_key, setting_value")
        .in("setting_key", [
          "m2m_enabled", "m2m_api_url", "m2m_api_key", "m2m_api_login", "m2m_api_password",
          "m2m_sync_days",
        ]);
      const getSetting = (key: string, fallback = "") =>
        settings?.find((item) => item.setting_key === key)?.setting_value || fallback;

      if (getSetting("m2m_enabled", "false") !== "true") {
        return response(req, { error: "Integracja money2money.com.pl jest wyłączona" }, 403);
      }

      const apiUrl = getSetting("m2m_api_url", "https://api.money2money.com.pl").replace(/\/$/, "");
      const parsedUrl = new URL(apiUrl);
      if (
        parsedUrl.protocol !== "https:" ||
        !["api.money2money.com.pl", "money2money.com.pl"].includes(parsedUrl.hostname.toLowerCase())
      ) {
        return response(req, { error: "API URL not allowed" }, 500);
      }

      const token = await authenticate(
        apiUrl,
        getSetting("m2m_api_login"),
        getSetting("m2m_api_password"),
        getSetting("m2m_api_key"),
      );

      if (action === "sync") {
        const days = Math.min(90, Math.max(1, Number(getSetting("m2m_sync_days", String(DEFAULT_DAYS))) || DEFAULT_DAYS));
        return response(req, { ok: true, ...(await syncProvisions(supabase, apiUrl, token, days)) });
      }

      if (action === "applications") {
        return response(req, await fetchM2M(apiUrl, token, "/application", {
          from: url.searchParams.get("from") || "",
          to: url.searchParams.get("to") || "",
          sortBy: "ApplicationEnd",
        }));
      }

      if (action === "provisions") {
        return response(req, await fetchM2M(apiUrl, token, "/provision", {
          from: url.searchParams.get("from") || "",
          to: url.searchParams.get("to") || "",
          sortBy: "DateProvision",
        }));
      }

      if (action === "application" || action === "provision") {
        const applicationId = url.searchParams.get("applicationId");
        if (!applicationId) return response(req, { error: "Missing applicationId" }, 400);
        return response(req, await fetchM2M(apiUrl, token, `/${action}/${encodeURIComponent(applicationId)}`));
      }
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return response(req, { error: "Unauthorized" }, 401);

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return response(req, { error: "Unauthorized" }, 401);

    const { data: settings } = await supabase
      .from("site_settings")
      .select("setting_key, setting_value")
      .in("setting_key", [
        "m2m_enabled", "m2m_api_url", "m2m_api_key", "m2m_api_login", "m2m_api_password",
        "m2m_partner_id", "m2m_display_name", "m2m_referral_param", "m2m_sync_days",
      ]);
    const getSetting = (key: string, fallback = "") =>
      settings?.find((item) => item.setting_key === key)?.setting_value || fallback;

    if (getSetting("m2m_enabled", "false") !== "true") {
      return response(req, { error: "Integracja money2money.com.pl jest wyłączona" }, 403);
    }

    const apiUrl = getSetting("m2m_api_url", "https://api.money2money.com.pl").replace(/\/$/, "");
    const parsedUrl = new URL(apiUrl);
    if (
      parsedUrl.protocol !== "https:" ||
      !["api.money2money.com.pl", "money2money.com.pl"].includes(parsedUrl.hostname.toLowerCase())
    ) {
      return response(req, { error: "API URL not allowed" }, 500);
    }

    const profileResult = await supabase
      .from("user_profiles")
      .select("referral_code, is_blocked")
      .eq("id", user.id)
      .maybeSingle();
    if (profileResult.data?.is_blocked) return response(req, { error: "Konto zablokowane" }, 403);

    if (action === "products") {
      const subid = profileResult.data?.referral_code || user.id;
      const partnerId = getSetting("m2m_partner_id");
      return response(req,{
        enabled: true,
        display_name: getSetting("m2m_display_name", "money2money.com.pl"),
        products: getDefaultProducts(subid, getSetting("m2m_referral_param", "subid"), apiUrl, partnerId),
        source: "money2money-api",
      });
    }

    if (action === "click") {
      const body = await req.json().catch(() => ({}));
      const productId = String(body?.product_id ?? "").slice(0, 100);
      const actionType = String(body?.action_type ?? "other").slice(0, 80);
      const subid = profileResult.data?.referral_code || user.id;
      const partnerId = getSetting("m2m_partner_id");
      await supabase.from("partner_transactions").insert({
        user_id: user.id,
        partner_slug: "money2money",
        action_type: actionType,
        action_description: `Kliknięcie: ${productId || "produkt M2M"}`,
        status: "pending",
        created_by: user.id,
      });
      const trackingUrl = `${apiUrl}/redirect?${getSetting("m2m_referral_param", "subid")}=${encodeURIComponent(subid)}&partner_id=${encodeURIComponent(partnerId)}&product_id=${encodeURIComponent(productId)}`;
      return response(req,{ tracking_url: trackingUrl });
    }

    return response(req,{ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("proxy-money2money error", error);
    return response(req,{ error: "Money2Money integration failed" }, 502);
  }
});

function getDefaultProducts(subid: string, referralParam: string, apiUrl: string, partnerId: string) {
  const baseUrl = `${apiUrl}/redirect?${referralParam}=${encodeURIComponent(subid)}&partner_id=${encodeURIComponent(partnerId)}`;
  return [
    { id: "loan", action_type: "loan", action_label: "Kredyt gotówkowy", points_awarded: 500, min_value_pln: 5000, tracking_url: `${baseUrl}&product_id=loan` },
    { id: "credit_card", action_type: "credit_card", action_label: "Karta kredytowa", points_awarded: 300, min_value_pln: 0, tracking_url: `${baseUrl}&product_id=credit_card` },
    { id: "account", action_type: "account", action_label: "Konto bankowe", points_awarded: 200, min_value_pln: 0, tracking_url: `${baseUrl}&product_id=account` },
    { id: "mortgage", action_type: "mortgage", action_label: "Kredyt hipoteczny", points_awarded: 1000, min_value_pln: 50000, tracking_url: `${baseUrl}&product_id=mortgage` },
    { id: "investment", action_type: "investment", action_label: "Lokata/inwestycja", points_awarded: 250, min_value_pln: 10000, tracking_url: `${baseUrl}&product_id=investment` },
  ];
}
