/**
 * Słownik Literaki (filtrowany słownik Hunspell PL, słowa 2–9 znaków).
 * Plik generowany z pakietu dictionary-pl przy deployu (deploy/update-vps.sh).
 */

let wordSet: Set<string> | null = null;

function loadWords(): Set<string> {
  const path = new URL("./literaki-words.txt", import.meta.url).pathname;
  const raw = Deno.readTextFileSync(path);
  const set = new Set<string>();
  for (const line of raw.split("\n")) {
    const w = line.trim().toLowerCase();
    if (w.length >= 2) set.add(w);
  }
  return set;
}

export function literakiDict(): Set<string> {
  if (!wordSet) wordSet = loadWords();
  return wordSet;
}

export function isValidLiterakiWord(word: string): boolean {
  return literakiDict().has(word.toLowerCase());
}