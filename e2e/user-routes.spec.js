// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';

const creds = testAccountCreds();

/** Trasy zalogowanego użytkownika (AUTH lub typowe ścieżki). */
const USER_ROUTES = [
  { path: '/EarnAds', title: /Zarabiaj punkty/ },
  { path: '/Payments', title: /Wypłaty/ },
  { path: '/PointsHistory', title: /Historia punktów/ },
  { path: '/Missions', title: /Misje/ },
  { path: '/BattlePass', title: /Battle Pass|aktywnego|Sezon/i },
  { path: '/Referrals', title: /Program poleceń/ },
  { path: '/Shop', title: /Sklep z nagrodami/ },
  { path: '/RewardsCatalog', title: /nagrod|katalog|nagrody/i },
  { path: '/Cashback', title: /cashback|Katalog sklepów|nagrody za zakupy/i },
  { path: '/CashbackStore', title: /sklep|cashback|nagrod/i },
  { path: '/PartnerShop', title: /Sklep partnerski|partnerski/i },
  { path: '/Ranking', title: /Ranking/ },
  { path: '/Tournaments', title: /Turniej/i },
  { path: '/Contests', title: /Konkurs/i },
  { path: '/Offerwall', title: /Offerwall|Zadania/i },
  { path: '/Contact', title: /Kontakt|formularz|wiadomość/i },
];

const describeUser = creds ? test.describe : test.describe.skip;

describeUser('VPS — trasy użytkownika', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 });

  for (const { path, title } of USER_ROUTES) {
    test(`ładuje ${path}`, async ({ page }) => {
      await page.goto(path);
      const heading = page.getByRole('heading').first();
      await expect(heading).toBeVisible({ timeout: 30_000 });
      await expect(heading).toContainText(title);
    });
  }
});