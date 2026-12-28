// @ts-check
import { test as setup } from '@playwright/test';
import {
  loginWithPassword,
  testAccountCreds,
  testAccount2Creds,
  testAccount3Creds,
  testAccount4Creds,
} from './helpers/auth.js';
import path from 'node:path';
import fs from 'node:fs';

const authFile = path.join('playwright', '.auth', 'user.json');
const authFile2 = path.join('playwright', '.auth', 'user2.json');
const authFile3 = path.join('playwright', '.auth', 'user3.json');
const creds = testAccountCreds();
const creds2 = testAccount2Creds();
const creds3 = testAccount3Creds();
const creds4 = testAccount4Creds();

setup('przygotuj sesję testową', async ({ page }) => {
  setup.skip(!creds, 'Ustaw E2E_TEST_EMAIL i E2E_TEST_PASSWORD');
  fs.mkdirSync(path.dirname(authFile), { recursive: true });
  await loginWithPassword(page, creds.email, creds.password);
  await page.context().storageState({ path: authFile });
});

setup('przygotuj sesję drugiego gracza', async ({ page }) => {
  setup.skip(!creds2, 'Opcjonalnie: E2E_TEST_EMAIL_2 i E2E_TEST_PASSWORD_2');
  if (creds && creds2.email === creds.email) {
    setup.skip(true, 'E2E_TEST_EMAIL_2 musi różnić się od E2E_TEST_EMAIL');
  }
  fs.mkdirSync(path.dirname(authFile2), { recursive: true });
  await loginWithPassword(page, creds2.email, creds2.password);
  await page.context().storageState({ path: authFile2 });
});

setup('przygotuj sesję trzeciego gracza', async ({ page }) => {
  setup.skip(!creds3, 'Opcjonalnie: E2E_TEST_EMAIL_3 i E2E_TEST_PASSWORD_3');
  const emails = [creds?.email, creds2?.email].filter(Boolean);
  if (emails.includes(creds3.email)) {
    setup.skip(true, 'E2E_TEST_EMAIL_3 musi różnić się od kont 1 i 2');
  }
  fs.mkdirSync(path.dirname(authFile3), { recursive: true });
  await loginWithPassword(page, creds3.email, creds3.password);
  await page.context().storageState({ path: authFile3 });
});

setup('przygotuj sesję czwartego gracza', async ({ page }) => {
  setup.skip(!creds4, 'Opcjonalnie: E2E_TEST_EMAIL_4 i E2E_TEST_PASSWORD_4');
  const emails = [creds?.email, creds2?.email, creds3?.email].filter(Boolean);
  if (emails.includes(creds4.email)) {
    setup.skip(true, 'E2E_TEST_EMAIL_4 musi różnić się od kont 1–3');
  }
  const authFile4 = path.join('playwright', '.auth', 'user4.json');
  fs.mkdirSync(path.dirname(authFile4), { recursive: true });
  await loginWithPassword(page, creds4.email, creds4.password);
  await page.context().storageState({ path: authFile4 });
});