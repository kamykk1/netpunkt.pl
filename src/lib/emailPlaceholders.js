/**
 * Podmiana {{full_name}}, {{login}} itd. — zgodnie z supabase/functions/_shared/emailPlaceholders.ts
 */

const MEMBERSHIP_NAMES = {
  1: 'Bronze',
  2: 'Silver',
  3: 'Gold',
  4: 'Platinum',
  5: 'Diamond',
};

export function membershipLevelName(level) {
  const n = Number(level);
  if (!Number.isFinite(n) || n < 1) return 'Bronze';
  return MEMBERSHIP_NAMES[n] || `Poziom ${n}`;
}

function escapeHtmlText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c] || c));
}

/** @param {Record<string, unknown>} vars */
export function applyEmailPlaceholders(template, vars = {}) {
  const siteUrl = vars.site_url || 'https://netpunkt.pl';
  const displayName = vars.display_name || 'Użytkowniku';
  const fullName = escapeHtmlText(displayName);
  const firstName = escapeHtmlText(String(displayName).split(/\s+/)[0] || displayName);
  const email = escapeHtmlText(vars.email || '');
  const login = escapeHtmlText(vars.login || '');
  const points = escapeHtmlText(String(vars.points_balance ?? '0'));
  const levelNum = Number(vars.membership_level);
  const level = escapeHtmlText(Number.isFinite(levelNum) && levelNum > 0 ? String(levelNum) : '1');
  const membershipName = escapeHtmlText(vars.membership_name || membershipLevelName(levelNum));
  const referralCode = escapeHtmlText(vars.referral_code || '');
  const bonusPoints = escapeHtmlText(String(vars.bonus_points ?? '0'));
  const companyName = escapeHtmlText(vars.company_name || '');

  return String(template)
    .replace(/\{\{site_url\}\}/g, siteUrl)
    .replace(/\{\{full_name\}\}/g, fullName)
    .replace(/\{\{first_name\}\}/g, firstName)
    .replace(/\{\{name\}\}/g, fullName)
    .replace(/\{\{email\}\}/g, email)
    .replace(/\{\{login\}\}/g, login)
    .replace(/\{\{points_balance\}\}/g, points)
    .replace(/\{\{membership_level\}\}/g, level)
    .replace(/\{\{membership_name\}\}/g, membershipName)
    .replace(/\{\{referral_code\}\}/g, referralCode)
    .replace(/\{\{bonus_points\}\}/g, bonusPoints)
    .replace(/\{\{company_name\}\}/g, companyName);
}