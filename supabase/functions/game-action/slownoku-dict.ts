import { isValidLiterakiWord } from "./literaki-dict.ts";

let fiveLetterCache: string[] | null = null;

/** Słowa dokładnie 5-literowe ze słownika Literaki (Hunspell PL). */
export function slownokuFiveLetterWords(): string[] {
  if (fiveLetterCache) return fiveLetterCache;
  const path = new URL("./literaki-words.txt", import.meta.url).pathname;
  const raw = Deno.readTextFileSync(path);
  const list: string[] = [];
  for (const line of raw.split("\n")) {
    const w = line.trim();
    if (w.length === 5) list.push(w.toLocaleUpperCase("pl-PL"));
  }
  if (list.length < 500) throw new Error("Słownik Słówoku: za mało słów pięcioliterowych.");
  fiveLetterCache = list;
  return list;
}

export function pickSlownokuTarget(): string {
  const words = slownokuFiveLetterWords();
  const i = crypto.getRandomValues(new Uint32Array(1))[0] % words.length;
  return words[i];
}

export function isValidSlownokuGuess(raw: string): boolean {
  const w = raw.trim().toLocaleLowerCase("pl-PL");
  return w.length === 5 && isValidLiterakiWord(w);
}