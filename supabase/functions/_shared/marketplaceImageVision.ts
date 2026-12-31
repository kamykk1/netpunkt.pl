import type { LlmConfig } from "./llm.ts";

export type ImageCaptionPl = {
  caption_pl: string;
  texts_pl: string[];
};

/** OCR + tłumaczenie napisów na zdjęciu (Gemini Vision). */
export async function extractPolishImageCaptions(
  config: LlmConfig,
  imageBytes: Uint8Array,
  mimeType: string,
): Promise<ImageCaptionPl> {
  if (config.provider !== "gemini") {
    return { caption_pl: "", texts_pl: [] };
  }

  let b64 = "";
  const chunk = 0x8000;
  for (let i = 0; i < imageBytes.length; i += chunk) {
    b64 += String.fromCharCode(...imageBytes.subarray(i, i + chunk));
  }
  b64 = btoa(b64);
  const url =
    `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{
        role: "user",
        parts: [
          { inline_data: { mime_type: mimeType, data: b64 } },
          {
            text:
              "Na zdjęciu produktu e-commerce odczytaj widoczne napisy (chiński, angielski itd.). " +
              "Zwróć JSON: {\"caption_pl\": \"zwięzłe podsumowanie napisów po polsku (max 120 znaków)\", " +
              "\"texts_pl\": [\"tłumaczenie każdej istotnej linii napisów po polsku\"]}. " +
              "Gdy brak napisów: caption_pl=\"\", texts_pl=[]. Tylko JSON.",
          },
        ],
      }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(45_000),
  });

  const raw = await res.text();
  if (!res.ok) return { caption_pl: "", texts_pl: [] };

  try {
    const parsed = JSON.parse(raw);
    const text = parsed?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text).join("") || "";
    const json = JSON.parse(text) as ImageCaptionPl;
    return {
      caption_pl: String(json.caption_pl || "").trim().slice(0, 200),
      texts_pl: Array.isArray(json.texts_pl)
        ? json.texts_pl.map((s) => String(s).trim()).filter(Boolean).slice(0, 8)
        : [],
    };
  } catch {
    return { caption_pl: "", texts_pl: [] };
  }
}

export async function fetchImageBytes(url: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 Chrome/120" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const mime = res.headers.get("content-type") || "image/jpeg";
    if (!mime.includes("image")) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > 4_000_000) return null;
    return { bytes, mime };
  } catch {
    return null;
  }
}