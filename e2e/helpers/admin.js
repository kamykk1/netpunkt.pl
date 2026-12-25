// @ts-check
import { expect } from '@playwright/test';

/**
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<boolean>}
 */
export async function ensureAdminPanel(page) {
  await page.goto('/AdminPanel');
  const denied = page.getByRole('heading', { name: 'Brak dostępu' });
  if (await denied.isVisible({ timeout: 8000 }).catch(() => false)) {
    return false;
  }
  await expect(
    page.getByRole('navigation', { name: 'Nawigacja panelu administracyjnego' }),
  ).toBeVisible({ timeout: 30_000 });
  return true;
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} buttonLabel — tekst przycisku w sidebarze (shortLabel ?? label)
 */
export async function openAdminSidebarTab(page, buttonLabel) {
  const nav = page.getByRole('navigation', { name: 'Nawigacja panelu administracyjnego' });
  await nav.getByRole('button', { name: buttonLabel, exact: true }).click();
}