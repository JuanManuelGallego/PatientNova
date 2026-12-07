import { expect, test, type Page } from '@playwright/test';
import { Env } from '../../utils/env';
import { LoginPage } from '../../pages/LoginPage';
import { createApiClient } from '../../utils/api';

// Runs once per browser language (projects i18n-en and i18n-fr): marketing pages, login and the provider's own language.
const WORDS = {
  en: { lang: 'en-US', home: '/en', reminders: '/en/reminders', remindersTitle: 'Appointment reminders', login: 'Sign in', newAppointment: 'New appointment', name: 'English' },
  fr: { lang: 'fr-CA', home: '/fr', reminders: '/fr/rappels', remindersTitle: 'Rappels de rendez-vous', login: 'Se connecter', newAppointment: 'Nouveau rendez-vous', name: 'Français' },
} as const;

function words(page: Page) {
  const browserLanguage = test.info().project.use.locale?.slice(0, 2);
  if (browserLanguage !== 'en' && browserLanguage !== 'fr') throw new Error(`i18n specs need an en or fr browser, got ${browserLanguage} on ${page.url()}`);
  return WORDS[ browserLanguage ];
}

test('the Spanish home sends the browser to its own language, and names every version', async ({ page }) => {
  const w = words(page);
  await page.goto('/');
  await expect(page).toHaveURL(new RegExp(`${w.home}$`));
  await expect(page.locator('html')).toHaveAttribute('lang', w.lang);
  const alternates = await page.locator('link[rel="alternate"][hreflang]').evaluateAll((links) => links.map((l) => l.getAttribute('hreflang')));
  expect(alternates.sort()).toEqual([ 'en', 'es', 'fr', 'x-default' ]);
});

test('a product page opens in the browser language and the footer switches it to Spanish', async ({ page }) => {
  const w = words(page);
  await page.goto('/recordatorios');
  await expect(page).toHaveURL(new RegExp(`${w.reminders}$`));
  await expect(page.getByRole('heading', { level: 1 })).toContainText(w.remindersTitle);

  await page.getByTestId('marketing-language-switcher-es').click();
  await expect(page).toHaveURL(/\/recordatorios$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-CO');
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
});

test('the login page speaks the browser language', async ({ page }) => {
  const w = words(page);
  await page.goto('/login');
  await expect(page.locator('html')).toHaveAttribute('lang', w.lang);
  await expect(page.getByTestId('login-submit-button')).toHaveText(w.login);
});

test.describe("the provider's saved language", () => {
  // Every other project signs in as this account and expects Spanish, so it goes back even after a timeout.
  test.afterEach(async ({ page }) => {
    await createApiClient(page).updateProfile({ language: 'es' });
  });

  test('wins once signed in, and changing it re-renders the app', async ({ page }) => {
    const w = words(page);
    await new LoginPage(page).login(Env.testUserEmail, Env.testUserPassword);
    await page.waitForURL(/\/dashboard/);
    // The seeded account speaks Spanish, whatever the browser says.
    await expect(page.locator('html')).toHaveAttribute('lang', 'es-CO');

    await page.goto('/settings/account');
    const option = page.getByRole('option', { name: w.name });
    // The list closes on any page scroll, which the settling page can cause right after the click.
    await expect(async () => {
      if (!(await option.isVisible())) await page.getByTestId('profile-language-select').getByRole('combobox').click();
      await option.click({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    await expect(page.locator('html')).toHaveAttribute('lang', w.lang);
    await page.goto('/calendar');
    await expect(page.getByTestId('calendar-new-appointment-button')).toHaveText(w.newAppointment);
  });
});
