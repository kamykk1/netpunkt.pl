// @ts-check
/**
 * Logowanie przez formularz /login (Supabase auth w przeglądarce).
 */
export async function loginWithPassword(page, email, password) {
  await page.goto('/login');
  await page.locator('input[type="email"], input[name="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
  await page.waitForURL(/\/Dashboard/i, { timeout: 45_000 });
}

/** Dane konta testowego z env (bez haseł w repozytorium). */
export function testAccountCreds() {
  const email = process.env.E2E_TEST_EMAIL?.trim();
  const password = process.env.E2E_TEST_PASSWORD;
  if (!email || !password) return null;
  return { email, password };
}

/** Drugie konto (multiplayer) — opcjonalne. */
export function testAccount2Creds() {
  const email = process.env.E2E_TEST_EMAIL_2?.trim();
  const password = process.env.E2E_TEST_PASSWORD_2;
  if (!email || !password) return null;
  return { email, password };
}