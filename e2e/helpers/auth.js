// @ts-check

const COOKIE_CONSENT_KEY = 'np_cookie_consent_v1';

/** Baner RODO zasłania przyciski — w E2E od razu zapisujemy zgodę (jak „Tylko niezbędne”). */
export async function ensureCookieConsentForTests(page) {
  await page.addInitScript((key) => {
    try {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(
          key,
          JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: new Date().toISOString() }),
        );
      }
    } catch {
      /* ignore */
    }
  }, COOKIE_CONSENT_KEY);
}

/** Gdy baner i tak się pojawi (np. stare storageState). */
export async function dismissCookieBannerIfVisible(page) {
  const onlyNecessary = page.getByRole('button', { name: 'Tylko niezbędne' });
  if (await onlyNecessary.isVisible({ timeout: 2500 }).catch(() => false)) {
    await onlyNecessary.click();
    await onlyNecessary.waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => {});
  }
}

/**
 * Logowanie przez formularz /login (Supabase auth w przeglądarce).
 */
export async function loginWithPassword(page, email, password) {
  await ensureCookieConsentForTests(page);
  await page.goto('/login');
  await dismissCookieBannerIfVisible(page);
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