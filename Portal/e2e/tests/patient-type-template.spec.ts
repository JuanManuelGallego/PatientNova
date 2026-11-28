import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { MedicalRecordsPage } from '../pages/MedicalRecordsPage';
import { HttpMethods, Routes } from '../utils/const';
import { createTestPatient } from '../utils/helpers';
import { randomString } from '../utils/test-data';

type SavedType = { id: string; template: { sections: { title: string; fields: { key: string; label: string }[] }[] } };

const typePatch = (page: Page, id?: string) => page.waitForResponse((response) =>
  response.request().method() === HttpMethods.PATCH && response.url().includes(`/v1/patient-types/${id ?? ''}`));

test.describe('Patient type template editor', () => {
  test('builds a template on a new type, reorders it from the keyboard and fills it on a record', async ({ page, api }) => {
    const name = `Plantilla ${randomString()}`;
    let typeId: string | undefined;
    let patientId: string | undefined;
    try {
      await page.goto(`${Routes.SETTINGS}/patient-types`);
      await page.getByTestId('settings-new-patient-type-button').click();
      await page.getByTestId('patient-type-name-input').fill(name);
      const created = page.waitForResponse((r) => r.request().method() === HttpMethods.POST && r.url().endsWith('/v1/patient-types'));
      await page.getByTestId('patient-type-save-button').click();
      typeId = ((await (await created).json()) as { data: SavedType }).data.id;

      await page.getByTestId(`patient-type-template-link-${typeId}`).click();
      await expect(page.getByTestId('template-editor')).toBeVisible();

      await page.getByTestId('template-add-section').click();
      await page.keyboard.type('Consulta');
      const section = page.getByTestId('template-section');
      await section.getByTestId('template-add-field').click();
      await page.keyboard.type('Primero');
      await section.getByTestId('template-add-field').click();
      await page.keyboard.type('Motivo e2e');

      // Move "Motivo e2e" above "Primero" with the keyboard sensor. dnd-kit measures on the next frame, so each key waits
      // for the screen-reader announcement of the previous one.
      const announcement = page.locator('[id^="DndLiveRegion"]');
      await page.getByRole('button', { name: 'Mover el campo «Motivo e2e»' }).focus();
      await page.keyboard.press('Space');
      await expect(announcement).toContainText('Tomaste el campo «Motivo e2e», posición 2 de 2 en la sección «Consulta»');
      await page.keyboard.press('ArrowUp');
      await expect(announcement).toContainText('Moviendo el campo «Motivo e2e»: posición 1 de 2');
      await page.keyboard.press('Space');
      await expect(announcement).toContainText('Soltaste el campo «Motivo e2e»');
      await expect(section.getByTestId('template-field-label').first()).toHaveValue('Motivo e2e');

      await page.getByTestId('template-tab-preview').click();
      await expect(page.getByTestId('template-preview').getByText('Motivo e2e')).toBeVisible();
      await page.getByTestId('template-tab-edit').click();

      const saved = typePatch(page, typeId);
      await page.getByTestId('template-save-button').click();
      const response = await saved;
      expect(response.status()).toBe(200);
      const template = ((await response.json()) as { data: SavedType }).data.template;
      expect(template.sections.map((s) => [ s.title, s.fields.map((f) => f.label) ])).toEqual([ [ 'Consulta', [ 'Motivo e2e', 'Primero' ] ] ]);
      const key = template.sections[ 0 ]!.fields[ 0 ]!.key;
      await expect(page.getByTestId('template-save-bar')).not.toContainText('Cambios sin guardar');

      const patient = await createTestPatient(api, { patientTypeId: typeId });
      patientId = patient.id;
      await page.goto(Routes.MEDICAL_RECORDS);
      const records = new MedicalRecordsPage(page);
      await records.selectPatient(patient.name);
      await records.createRecord();
      await expect(page.getByTestId(`record-field-${key}`)).toBeVisible();

      const recordSaved = page.waitForResponse((r) => r.request().method() === HttpMethods.PATCH && r.url().includes('/v1/medical-records/'));
      await records.fillRecordField(key, 'Escrito en la plantilla nueva');
      expect((await recordSaved).status()).toBe(200);
      await page.reload();
      await records.selectPatient(patient.name);
      await records.expectRecordField(key, 'Escrito en la plantilla nueva');
    } finally {
      // A type stays in use while any patient has it, deleted ones included: move the patient off it first.
      if (patientId) {
        const defaultType = await api.defaultPatientType();
        await api.requestRaw('PATCH', `/patients/${patientId}`, { patientTypeId: defaultType.id });
        await api.deletePatient(patientId);
      }
      if (typeId) await api.requestRaw('DELETE', `/patient-types/${typeId}`);
    }
  });
});
