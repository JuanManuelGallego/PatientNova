import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { screenshotLanguage } from './language';

const email = process.env.SCREENSHOT_EMAIL || 'admin@patientnova.net';
const password = process.env.SCREENSHOT_PASSWORD;
const language = screenshotLanguage();
const outDir = process.env.SCREENSHOT_OUT || join(__dirname, '..', '..', 'src', 'assets', 'screenshots', language);
const messages = JSON.parse(readFileSync(join(__dirname, '..', '..', 'messages', `${language}.json`), 'utf8'));
const WORDS = {
  history: messages.Reminders.tabs.history as string,
  tooMany: (messages.ApiErrors.status.tooMany as string).split('.')[ 0 ]!,
};

const RECORD_PATIENT_ID = '0a7a0001-0000-4000-8000-000000000001';

const RATE_WINDOW_MS = 65_000;

interface Shot {
  name: string;
  path: string;
  area?: { content: number } | { selector: string };
  prepare?: (page: Page) => Promise<void>;
}

const CONTENT_X = 260;

// The calendar marks Colombian holidays for every account; an English or French practice would not have them.
const COLOMBIAN_HOLIDAYS_HIDDEN = '.cal-holiday-label { display: none !important; } .cal-cell--holiday { background: none !important; }';

const SHOTS: Shot[] = [
  {
    name: 'calendar',
    path: '/calendar',
    // The seed books ahead, so on a weekend the lunch blocks and pending requests are all in next week.
    prepare: async (page) => {
      if (![ 0, 6 ].includes(new Date().getDay())) return;
      await page.getByTestId('calendar-nav-next-button').click();
      await page.waitForLoadState('networkidle');
    },
  },
  { name: 'requests', path: '/requests', area: { content: 600 } },
  { name: 'booking-availability', path: '/settings/booking', area: { selector: '#online-booking-availability' } },
  {
    name: 'reminders',
    path: '/reminders',
    area: { content: 900 },
    prepare: async (page) => {
      await page.getByRole('button', { name: WORDS.history, exact: true }).click();
      await page.waitForLoadState('networkidle');
    },
  },
  { name: 'medical-record', path: `/medical-records?patientId=${RECORD_PATIENT_ID}`, area: { content: 900 } },
];

async function login(page: Page) {
  if (!password) throw new Error('Set SCREENSHOT_PASSWORD (or put it in e2e/.env.screenshots): the local password of the seeded account.');
  await page.addInitScript(() => {
    try { localStorage.setItem('patientnova-theme', 'light'); } catch { /* private mode */ }
  });
  await page.context().addCookies([ { name: 'NEXT_LOCALE', value: language, url: test.info().project.use.baseURL! } ]);
  await page.goto('/login');
  await page.getByTestId('login-email-input').fill(email);
  await page.getByTestId('login-password-input').fill(password);
  const signedIn = page.waitForResponse((r) => r.url().endsWith('/auth/login') && r.ok());
  await page.getByTestId('login-submit-button').click();
  const account = (await (await signedIn).json()).data as { language?: string };
  await page.waitForURL(/\/dashboard/);
  // An API older than `User.language` does not say; the cookie above still sets the page language.
  if (account.language !== undefined && account.language !== language) {
    throw new Error(`The account is seeded in "${account.language}", not "${language}": run \`pnpm run db:seed-data -- --language=${language}\` in Server/ first.`);
  }
}

async function open(page: Page, path: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.waitForTimeout(RATE_WINDOW_MS);
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    if (page.url().includes('/login')) throw new Error(`Logged out while opening ${path}`);
    const limited = await page.getByText(WORDS.tooMany).count();
    if (!limited) return;
  }
  throw new Error(`Rate limited on ${path}; wait a minute and run again.`);
}

async function clean(page: Page) {
  await page.locator('.sidebar-user__name').waitFor({ state: 'visible', timeout: 15_000 });
  await page.addStyleTag({
    content: `
      nextjs-portal, .warning-banner { display: none !important; }
      ${language === 'es' ? '' : COLOMBIAN_HOLIDAYS_HIDDEN}
      *, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
    `,
  });
  await page.evaluate(() => {
    document.querySelectorAll('.sidebar-user__avatar').forEach((el) => {
      const name = document.querySelector('.sidebar-user__name')?.textContent ?? '';
      el.textContent = name.split(/\s+/).filter((w) => w && !w.endsWith('.') && w !== 'Dre').slice(0, 2).map((w) => w[ 0 ]).join('');
    });
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
}

test('marketing screenshots', async ({ page }) => {
  test.setTimeout(SHOTS.length * 3 * RATE_WINDOW_MS);
  mkdirSync(outDir, { recursive: true });
  await login(page);
  const only = process.env.SCREENSHOT_ONLY?.split(',').map((n) => n.trim());
  for (const shot of SHOTS.filter((s) => !only || only.includes(s.name))) {
    await open(page, shot.path);
    await shot.prepare?.(page);
    await clean(page);
    const path = join(outDir, `${shot.name}.png`);
    const area = shot.area;
    if (area && 'selector' in area) {
      await page.locator(area.selector).screenshot({ path });
    } else {
      const clip = area
        ? { x: CONTENT_X, y: 0, width: 1440 - CONTENT_X, height: area.content }
        : { x: 0, y: 0, width: 1440, height: 900 };
      await page.screenshot({ path, clip });
    }
  }
});
