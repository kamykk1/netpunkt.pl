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

/** Komunikat błędu z formularza logowania (czerwony box). */
function loginFormError(page) {
  return page.locator('.text-red-500.bg-red-100');
}

/**
 * Logowanie przez formularz /login (Supabase auth w przeglądarce).
 * Hasło musi mieć ≥10 znaków (walidacja HTML na stronie rejestracji/logowania).
 */
export async function loginWithPassword(page, email, password) {
  if (!password || password.length < 10) {
    throw new Error(
      `Logowanie (${email}): hasło w E2E musi mieć co najmniej 10 znaków (obecnie ${password?.length ?? 0}).`,
    );
  }
  await ensureCookieConsentForTests(page);
  await page.goto('/login');
  await dismissCookieBannerIfVisible(page);
  const emailInput = page.locator('input[type="email"], input[name="email"]').first();
  const passInput = page.locator('input[type="password"]').first();
  await emailInput.fill(email);
  await passInput.fill(password);
  await page.getByRole('button', { name: 'Zaloguj się', exact: true }).click();

  const loginErr = loginFormError(page);
  try {
    await page.waitForURL(/\/Dashboard/i, { timeout: 45_000 });
  } catch {
    if (await loginErr.isVisible().catch(() => false)) {
      const msg = (await loginErr.textContent())?.trim() || 'nieznany błąd';
      throw new Error(`Logowanie nie powiodło się (${email}): ${msg}`);
    }
    const invalidCount = await page.locator('input:invalid').count();
    if (invalidCount > 0 && /\/login/i.test(page.url())) {
      throw new Error(
        `Logowanie nie powiodło się (${email}): formularz nie przeszedł walidacji przeglądarki (sprawdź e-mail i hasło ≥10 znaków).`,
      );
    }
    throw new Error(
      `Logowanie nie powiodło się (${email}): brak przekierowania na /Dashboard w 45s (URL: ${page.url()}).`,
    );
  }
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

/** Trzecie konto (np. 3-5-8) — opcjonalne. */
export function testAccount3Creds() {
  const email = process.env.E2E_TEST_EMAIL_3?.trim();
  const password = process.env.E2E_TEST_PASSWORD_3;
  if (!email || !password) return null;
  return { email, password };
}

/** Czwarte konto (np. Pan) — opcjonalne. */
export function testAccount4Creds() {
  const email = process.env.E2E_TEST_EMAIL_4?.trim();
  const password = process.env.E2E_TEST_PASSWORD_4;
  if (!email || !password) return null;
  return { email, password };
}