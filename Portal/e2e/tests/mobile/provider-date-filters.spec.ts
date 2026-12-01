import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../../fixtures';
import { createTestPatient, createTestAppointment } from '../../utils/helpers';

const RANGE = 'appointment-date-range-filter';
const PARAM = /[?&]dateFilter=(\d{4}-\d{2}-\d{2})(?:,|%2C)(\d{4}-\d{2}-\d{2})/;

function slot(monthsAhead: number, day: number, hour = 15) {
  // The month the picker shows: the config pins TZ to the browser's zone, which runs behind UTC at a month's end.
  const now = new Date();
  const start = new Date(Date.UTC(now.getFullYear(), now.getMonth() + monthsAhead, day, hour));
  return { startAt: start.toISOString(), endAt: new Date(start.getTime() + 60 * 60 * 1000).toISOString() };
}

async function openFilters(page: Page): Promise<Locator> {
  await page.locator('.table-card-toolbar__button').first().click();
  const sheet = page.getByRole('dialog', { name: /Filtros/ });
  await expect(sheet).toBeVisible();
  return sheet;
}

async function closeFilters(page: Page, sheet: Locator) {
  await sheet.getByRole('button', { name: 'Ver resultados' }).click();
  await expect(sheet).toBeHidden();
}

async function expectRangeKept(page: Page): Promise<[ string, string ]> {
  await expect(page).toHaveURL(PARAM);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(PARAM);
  const [ , from, to ] = PARAM.exec(page.url())!;
  return [ from, to ];
}

test.describe('Citas date filter on a phone', () => {
  test('Desde and Hasta are picked in sheets, and the range survives them closing', async ({
    page, api, trackedPatients, trackedAppointments,
  }) => {
    const patient = await createTestPatient(api);
    trackedPatients.track(patient.id);
    const hour = 13 + Math.floor(Math.random() * 4);
    const inside = await createTestAppointment(api, patient.id, slot(1, 11, hour));
    trackedAppointments.track(inside.data.id);
    const outside = await createTestAppointment(api, patient.id, slot(1, 20, hour));
    trackedAppointments.track(outside.data.id);

    await page.goto(`/appointments?patientId=${patient.id}`);
    await expect(page.getByTestId(`appointment-card-${inside.data.id}`)).toBeVisible();
    await expect(page.getByTestId(`appointment-card-${outside.data.id}`)).toBeVisible();

    const sheet = await openFilters(page);
    await page.getByTestId(`${RANGE}-from`).click();
    const fromSheet = page.getByTestId(`${RANGE}-from-sheet`);
    await expect(fromSheet).toBeVisible();
    await fromSheet.getByRole('button', { name: 'Mes siguiente' }).click();
    await fromSheet.getByRole('table').getByRole('button', { name: / 10 de / }).click();
    await expect(fromSheet).toBeHidden();
    await expect(page.getByTestId(`${RANGE}-from`)).toHaveText(/^10\//);
    await expect(page, 'a lone Desde applies nothing').not.toHaveURL(PARAM);

    await page.getByTestId(`${RANGE}-to`).click();
    const toSheet = page.getByTestId(`${RANGE}-to-sheet`);
    await expect(toSheet).toBeVisible();
    await expect(toSheet.getByRole('table').getByRole('button', { name: / 9 de / })).toBeDisabled();
    await toSheet.getByRole('table').getByRole('button', { name: / 12 de / }).click();
    await expect(toSheet).toBeHidden();

    await expect(sheet).toBeVisible();
    const [ from, to ] = await expectRangeKept(page);
    expect(from.slice(8)).toBe('10');
    expect(to.slice(8)).toBe('12');

    await closeFilters(page, sheet);
    await expectRangeKept(page);
    await expect(page.getByTestId(`appointment-card-${inside.data.id}`)).toBeVisible();
    await expect(page.getByTestId(`appointment-card-${outside.data.id}`)).toBeHidden();
  });
});
