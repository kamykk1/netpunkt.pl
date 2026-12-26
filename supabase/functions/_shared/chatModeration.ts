/** Reguły moderacji czatu w grach (PL/EN) — bez zewnętrznego LLM. */

const MAX_MESSAGE_LEN = 200;

/** Rdzenie słów po normalizacji (bez spacji, zamian znaków). */
const PROFANITY_ROOTS = [
  "kurw",
  "chuj",
  "chuja",
  "chuje",
  "pierdol",
  "jebac",
  "jebie",
  "jeban",
  "skurwysyn",
  "skurw",
  "pizd",
  "cipa",
  "kutas",
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "debil",
  "idiot",
  "zjeb",
  "wypier",
  "pojeb",
  "nigger",
  "nigga",
  "faggot",
];

/** Elastyczne wzorce na oryginalnym tekście (spacje, gwiazdki, podkreślenia). */
const FLEX_PROFANITY_PATTERNS: RegExp[] = [
  /\bk[\s.*_\-@4]*u[\s.*_\-@4]*r[\s.*_\-@4]*w[\s.*_\-@4]*a?\b/gi,
  /\bch[\s.*_\-@4]*u[\s.*_\-@4]*j\b/gi,
  /\bp[\s.*_\-@4]*i[\s.*_\-@4]*e[\s.*_\-@4]*r[\s.*_\-@4]*d[\s.*_\-@4]*o[\s.*_\-@4]*l/gi,
  /\bj[\s.*_\-@4]*e[\s.*_\-@4]*b[\s.*_\-@4]*a[\s.*_\-@4]*[ćc]?\b/gi,
  /\bs[\s.*_\-@4]*k[\s.*_\-@4]*u[\s.*_\-@4]*r[\s.*_\-@4]*w/gi,
  /\bp[\s.*_\-@4]*i[\s.*_\-@4]*z[\s.*_\-@4]*d/gi,
  /\bc[\s.*_\-@4]*i[\s.*_\-@4]*p[\s.*_\-@4]*a\b/gi,
  /\bf[\s.*_\-@4]*u[\s.*_\-@4]*c[\s.*_\-@4]*k/gi,
  /\bs[\s.*_\-@4]*h[\s.*_\-@4]*i[\s.*_\-@4]*t\b/gi,
];

const URL_PATTERN = /https?:\/\/[^\s]+|www\.[^\s]+/gi;
const EMAIL_PATTERN = /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi;
const SPAM_PATTERNS: RegExp[] = [
  /t\.me\/\S+/gi,
  /telegram\.me\/\S+/gi,
  /wyślij\s+(mi\s+)?punkty/gi,
  /przele[jw]\s+(mi\s+)?(kasę|pieniądze|krypto)/gi,
  /bitcoin\s+na\s+mój/gi,
];

export type ChatModerationResult = {
  message: string;
  was_moderated: boolean;
  blocked: boolean;
};

function normalizeForDetection(input: string): string {
  let s = input.normalize("NFKD").toLowerCase();
  s = s.replace(/ł/g, "l");
  const map: Record<string, string> = {
    "@": "a",
    "4": "a",
    "3": "e",
    "1": "i",
    "!": "i",
    "0": "o",
    "$": "s",
    "5": "s",
    "7": "t",
  };
  s = s.replace(/[@4310$57!]/g, (c) => map[c] ?? c);
  s = s.replace(/[\s.*_\-+]+/g, "");
  s = s.replace(/[^a-ząćęńóśźż]/g, "");
  return s;
}

function containsProfanityRoots(compact: string): boolean {
  return PROFANITY_ROOTS.some((root) => compact.includes(root));
}

function meaningfulContentRatio(text: string): number {
  const letters = (text.match(/[\p{L}\p{N}]/gu) || []).length;
  const total = text.replace(/\s/g, "").length;
  if (total === 0) return 0;
  return letters / total;
}

/**
 * @param raw — treść od użytkownika
 * @param strict — gdy false, tylko przycinanie długości (ustawienie admina wyłącza AI)
 */
export function moderateChatMessage(raw: string, strict: boolean): ChatModerationResult {
  let message = String(raw ?? "").trim().slice(0, MAX_MESSAGE_LEN);
  if (!message) {
    return { message: "", was_moderated: false, blocked: true };
  }

  if (!strict) {
    return { message, was_moderated: false, blocked: false };
  }

  let was_moderated = false;

  const replaceAll = (re: RegExp, replacement = "***") => {
    const next = message.replace(re, replacement);
    if (next !== message) was_moderated = true;
    message = next;
  };

  replaceAll(URL_PATTERN);
  replaceAll(EMAIL_PATTERN);
  for (const re of SPAM_PATTERNS) replaceAll(re);

  for (const re of FLEX_PROFANITY_PATTERNS) {
    replaceAll(re);
  }

  const compact = normalizeForDetection(message);
  if (containsProfanityRoots(compact)) {
    return { message: "", was_moderated: true, blocked: true };
  }

  const compactRaw = normalizeForDetection(raw);
  if (containsProfanityRoots(compactRaw) && message.includes("***")) {
    was_moderated = true;
  }

  const visible = message.replace(/\*+/g, "").replace(/\s/g, "");
  if (!visible.length && was_moderated) {
    return { message: "", was_moderated: true, blocked: true };
  }

  const rawHadUrl = /https?:\/\/|www\./i.test(raw);
  if (meaningfulContentRatio(message) < 0.15 && (rawHadUrl || was_moderated)) {
    return { message: "", was_moderated: true, blocked: true };
  }

  return { message, was_moderated, blocked: false };
}