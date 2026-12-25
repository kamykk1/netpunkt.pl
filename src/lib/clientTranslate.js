const POLISH_HINT_RE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;
const POLISH_WORDS = /\b(oraz|jest|przy|rabat|kupon|zamów|zakup|darmow|promocja|sklep|zwrot|cashback)\b/i;

export function looksPolish(text) {
  const t = String(text ?? '').trim();
  if (!t) return true;
  if (POLISH_HINT_RE.test(t)) return true;
  if (POLISH_WORDS.test(t)) return true;
  return false;
}

function guessLangPair(text) {
  if (/[\u0400-\u04FF]/.test(text)) return 'ru|pl';
  if (/[äöüßÄÖÜ]/.test(text)) return 'de|pl';
  if (/[àâçéèêëïîôùûüý]/i.test(text)) return 'fr|pl';
  return 'en|pl';
}

const cache = new Map();

/** Tłumaczenie do wyświetlenia (MyMemory, bez klucza API). */
export async function translateTextToPolish(text) {
  const t = String(text ?? '').trim();
  if (!t || looksPolish(t)) return t;
  if (cache.has(t)) return cache.get(t);
  const pairs = [guessLangPair(t), 'en|pl', 'de|pl', 'ru|pl'];
  for (const pair of pairs) {
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(t.slice(0, 480))}&langpair=${pair}`;
      const res = await fetch(url);
      if (!res.ok) continue;
      const data = await res.json();
      const out = String(data?.responseData?.translatedText ?? '').trim();
      if (out && out !== t && out.toUpperCase() !== 'INVALID LANGUAGE PAIR') {
        cache.set(t, out);
        return out;
      }
    } catch {
      /* następna para */
    }
  }
  cache.set(t, t);
  return t;
}