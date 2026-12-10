/**
 * Prosta sanityzacja HTML kampanii — usuwa najgroźniejsze wektory XSS.
 * Pełne szablony nadal edytuje moderator; blokujemy skrypty i javascript: w URL.
 */

export function sanitizeCampaignEmailHtml(raw: string): string {
  let html = String(raw ?? "");
  html = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");
  html = html.replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, "");
  html = html.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  html = html.replace(/javascript:/gi, "");
  html = html.replace(/data:text\/html/gi, "");
  return html;
}