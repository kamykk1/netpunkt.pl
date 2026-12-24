/**
 * Wywołanie modelu chat (OpenAI-compatible API) — klucz tylko po stronie edge.
 */

export type LlmJsonSchema = Record<string, unknown>;

import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export async function resolveLlmConfig(
  service: SupabaseClient,
): Promise<{ apiKey: string; baseUrl: string; model: string }> {
  const envKey = (Deno.env.get("OPENAI_API_KEY") || Deno.env.get("XAI_API_KEY") || "").trim();
  const envBase = (Deno.env.get("OPENAI_BASE_URL") || Deno.env.get("XAI_BASE_URL") || "").trim();
  const envModel = (Deno.env.get("OPENAI_MODEL") || Deno.env.get("XAI_MODEL") || "").trim();

  let apiKey = envKey;
  let baseUrl = envBase || "https://api.openai.com/v1";
  let model = envModel || "gpt-4o-mini";

  if (!apiKey) {
    const { data: rows } = await service
      .from("site_settings")
      .select("setting_key, setting_value")
      .in("setting_key", ["ai_openai_api_key", "ai_llm_base_url", "ai_llm_model"]);
    const map = Object.fromEntries(
      (rows ?? []).map((r: { setting_key: string; setting_value: string }) => [
        r.setting_key,
        r.setting_value,
      ]),
    );
    apiKey = (map.ai_openai_api_key || "").trim();
    if (map.ai_llm_base_url) baseUrl = map.ai_llm_base_url.trim();
    if (map.ai_llm_model) model = map.ai_llm_model.trim();
  }

  if (!apiKey) {
    throw new Error(
      "Brak klucza AI: ustaw OPENAI_API_KEY (lub XAI_API_KEY) w .env kontenera edge, albo ai_openai_api_key w ustawieniach admina.",
    );
  }

  return { apiKey, baseUrl: baseUrl.replace(/\/$/, ""), model };
}

export async function invokeLlm(
  config: { apiKey: string; baseUrl: string; model: string },
  prompt: string,
  responseJsonSchema?: LlmJsonSchema | null,
): Promise<Record<string, unknown> | { text: string }> {
  const system =
    "Jesteś pomocnym asystentem platformy netpunkt.pl. Odpowiadaj po polsku, gdy polecenie jest po polsku. " +
    "Gdy wymagany jest JSON, zwróć wyłącznie jeden poprawny obiekt JSON, bez markdown i bez komentarzy.";

  const userContent = responseJsonSchema
    ? `${prompt}\n\nZwróć JSON zgodny ze schematem (tylko pola ze schematu):\n${JSON.stringify(responseJsonSchema)}`
    : prompt;

  const body: Record<string, unknown> = {
    model: config.model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: userContent },
    ],
    temperature: 0.7,
  };
  if (responseJsonSchema) {
    body.response_format = { type: "json_object" };
  }

  const res = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const raw = await res.text();
  let parsed: { error?: { message?: string }; choices?: { message?: { content?: string } }[] };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`AI HTTP ${res.status}: niepoprawna odpowiedź.`);
  }

  if (!res.ok) {
    throw new Error(parsed?.error?.message || `AI HTTP ${res.status}`);
  }

  const content = (parsed.choices?.[0]?.message?.content || "").trim();
  if (!content) throw new Error("Pusta odpowiedź modelu AI.");

  if (responseJsonSchema) {
    try {
      return JSON.parse(content) as Record<string, unknown>;
    } catch {
      throw new Error("Model nie zwrócił poprawnego JSON.");
    }
  }
  return { text: content };
}