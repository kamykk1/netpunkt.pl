/**
 * Generowanie tekstu — domyślnie Google AI Studio (Gemini API).
 */

import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export type LlmJsonSchema = Record<string, unknown>;

export type LlmConfig = {
  provider: "gemini" | "openai_compat";
  apiKey: string;
  baseUrl: string;
  model: string;
};

export async function resolveLlmConfig(service: SupabaseClient): Promise<LlmConfig> {
  let apiKey = (
    Deno.env.get("GEMINI_API_KEY")
    || Deno.env.get("GOOGLE_API_KEY")
    || Deno.env.get("GOOGLE_AI_API_KEY")
    || ""
  ).trim();
  let model = (Deno.env.get("GEMINI_MODEL") || "").trim();
  let baseUrl = (Deno.env.get("GEMINI_API_BASE") || "").trim();

  if (!apiKey) {
    const { data: rows } = await service
      .from("site_settings")
      .select("setting_key, setting_value")
      .in("setting_key", ["ai_gemini_api_key", "ai_gemini_model", "ai_openai_api_key", "ai_llm_base_url", "ai_llm_model"]);
    const map = Object.fromEntries(
      (rows ?? []).map((r: { setting_key: string; setting_value: string }) => [
        r.setting_key,
        r.setting_value,
      ]),
    );
    apiKey = (map.ai_gemini_api_key || "").trim();
    if (!model && map.ai_gemini_model) model = map.ai_gemini_model.trim();
  }

  if (apiKey) {
    return {
      provider: "gemini",
      apiKey,
      baseUrl: (baseUrl || "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, ""),
      model: model || "gemini-2.0-flash",
    };
  }

  const openaiKey = (Deno.env.get("OPENAI_API_KEY") || Deno.env.get("XAI_API_KEY") || "").trim();
  if (!openaiKey) {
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
    const fromDb = (map.ai_openai_api_key || "").trim();
    if (fromDb) {
      return {
        provider: "openai_compat",
        apiKey: fromDb,
        baseUrl: (map.ai_llm_base_url || Deno.env.get("OPENAI_BASE_URL") || "https://api.openai.com/v1").replace(/\/$/, ""),
        model: map.ai_llm_model || Deno.env.get("OPENAI_MODEL") || "gpt-4o-mini",
      };
    }
  } else {
    return {
      provider: "openai_compat",
      apiKey: openaiKey,
      baseUrl: (Deno.env.get("OPENAI_BASE_URL") || Deno.env.get("XAI_BASE_URL") || "https://api.openai.com/v1").replace(/\/$/, ""),
      model: Deno.env.get("OPENAI_MODEL") || Deno.env.get("XAI_MODEL") || "gpt-4o-mini",
    };
  }

  throw new Error(
    "Brak klucza AI: ustaw GEMINI_API_KEY (Google AI Studio) w .env kontenera edge, lub ai_gemini_api_key w ustawieniach admina.",
  );
}

async function invokeGemini(
  config: LlmConfig,
  system: string,
  userContent: string,
  responseJsonSchema?: LlmJsonSchema | null,
): Promise<string> {
  const url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;

  const generationConfig: Record<string, unknown> = { temperature: 0.7 };
  if (responseJsonSchema) {
    generationConfig.responseMimeType = "application/json";
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: userContent }] }],
      generationConfig,
    }),
  });

  const raw = await res.text();
  let parsed: {
    error?: { message?: string };
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Gemini HTTP ${res.status}: niepoprawna odpowiedź.`);
  }

  if (!res.ok) {
    throw new Error(parsed?.error?.message || `Gemini HTTP ${res.status}`);
  }

  const text = (parsed.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "").trim();
  if (!text) throw new Error("Pusta odpowiedź Gemini.");
  return text;
}

async function invokeOpenAiCompat(
  config: LlmConfig,
  system: string,
  userContent: string,
  responseJsonSchema?: LlmJsonSchema | null,
): Promise<string> {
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
  return content;
}

export async function invokeLlm(
  config: LlmConfig,
  prompt: string,
  responseJsonSchema?: LlmJsonSchema | null,
): Promise<Record<string, unknown> | { text: string }> {
  const system =
    "Jesteś pomocnym asystentem platformy netpunkt.pl. Odpowiadaj po polsku, gdy polecenie jest po polsku. " +
    "Gdy wymagany jest JSON, zwróć wyłącznie jeden poprawny obiekt JSON, bez markdown i bez komentarzy.";

  const userContent = responseJsonSchema
    ? `${prompt}\n\nZwróć JSON zgodny ze schematem (tylko pola ze schematu):\n${JSON.stringify(responseJsonSchema)}`
    : prompt;

  const content = config.provider === "gemini"
    ? await invokeGemini(config, system, userContent, responseJsonSchema)
    : await invokeOpenAiCompat(config, system, userContent, responseJsonSchema);

  if (responseJsonSchema) {
    try {
      return JSON.parse(content) as Record<string, unknown>;
    } catch {
      throw new Error("Model nie zwrócił poprawnego JSON.");
    }
  }
  return { text: content };
}