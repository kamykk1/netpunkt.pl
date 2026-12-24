// @ts-check
import { test as setup } from '@playwright/test';
import { loginWithPassword, testAccountCreds } from './helpers/auth.js';
import path from 'node:path';
import fs from 'node:fs';

const authFile = path.join('playwright', '.auth', 'user.json');
const creds = testAccountCreds();

setup('przygotuj sesję testową', async ({ page }) => {
  setup.skip(!creds, 'Ustaw E2E_TEST_EMAIL i E2E_TEST_PASSWORD');
  fs.mkdirSync(path.dirname(authFile), { recursive: true });
  await loginWithPassword(page, creds.email, creds.password);
  await page.context().storageState({ path: authFile });
});