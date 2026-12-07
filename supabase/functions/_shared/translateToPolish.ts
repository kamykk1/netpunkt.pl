/**
 * Proste tłumaczenie na polski przy sync (MyMemory, bez klucza API).
 * Nie dotyka kodów kuponów — tylko pola tekstowe przekazane przez wywołującego.
 */

const POLISH_HINT_RE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;
const POLISH_WORDS = /\b(oraz|jest|przy|rabat|kupon|zamów|zakup|darmow|promocja|sklep)\b/i;

export function looksPolish(text: string | null | undefined): boolean {
  const t = String(text ?? "").trim();
  if (!t) return true;
  if (POLISH_HINT_RE.test(t)) return true;
  if (POLISH_WORDS.test(t)) return true;
  return false;
}

let lastTranslateMs = 0;

async function throttleTranslate(): Promise<void> {
  const wait = 220 - (Date.now() - lastTranslateMs);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastTranslateMs = Date.now();
}

export async function translateToPolishIfNeeded(
  text: string | null | undefined,
  enabled: boolean,
): Promise<string | null> {
  const t = String(text ?? "").trim();
  if (!enabled || !t || looksPolish(t)) return t || null;
  if (t.length > 480) {
    const head = t.slice(0, 480);
    const rest = await translateToPolishIfNeeded(head, true);
    return rest ? `${rest}…` : t;
  }
  try {
    await throttleTranslate();
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(t)}&langpair=en|pl`;
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return t;
    const data = await res.json();
    const out = String(data?.responseData?.translatedText ?? "").trim();
    if (!out || out.toUpperCase() === "INVALID LANGUAGE PAIR") return t;
    return out;
  } catch {
    return t;
  }
}

export async function translateFields<T extends Record<string, unknown>>(
  row: T,
  keys: (keyof T)[],
  enabled: boolean,
): Promise<T> {
  if (!enabled) return row;
  const out = { ...row };
  for (const key of keys) {
    if (typeof out[key] === "string") {
      out[key] = (await translateToPolishIfNeeded(out[key] as string, true)) as T[keyof T];
    }
  }
  return out;
}