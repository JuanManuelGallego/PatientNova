import { describe, it, expect } from 'vitest';
import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { createPatientSchema, updatePatientSchema } from '../../../src/patients/patient.schemas.js';
import { startBookingSchema } from '../../../src/portal/portal-booking.schemas.js';
import { activeKeyring } from '../../../src/utils/encryption/keyring.js';
import { decrypt } from '../../../src/utils/encryption/field-encryption.js';
import { nameTokens } from '../../../src/utils/encryption/blind-index.js';
import { createTestPatient, createTestUser } from '../helpers.js';

/** Another tenant's name exactly as a leaked dump would show it. */
async function stolenCiphertext(): Promise<string> {
  const victim = await createTestPatient((await createTestUser()).id, { name: 'Dummy Alpha' });
  const [ raw ] = await prisma.$queryRaw<{ name: string }[]>`SELECT "name" FROM patients WHERE id = ${victim.id}::uuid`;
  return raw!.name;
}

const storedPatient = async (id: string) => (await prisma.$queryRaw<{ name: string; notes: string | null; nameTokens: string[] }[]>`
  SELECT "name", "notes", "nameTokens" FROM patients WHERE id = ${id}::uuid`)[ 0 ]!;

describe('ciphertext sent as input is treated as plaintext (GHSA-3mp6-vrhq-w334)', () => {
  it('create returns the literal input and stores it encrypted', async () => {
    const stolen = await stolenCiphertext();
    const attacker = await createTestUser();

    const created = await createTestPatient(attacker.id, { name: stolen });

    expect(created.name).toBe(stolen);
    const raw = await storedPatient(created.id);
    expect(raw.name).not.toBe(stolen);
    expect(decrypt(raw.name, activeKeyring()!)).toBe(stolen);
    expect(raw.nameTokens).toEqual(nameTokens(stolen));
  });

  it('update and later reads return the literal input', async () => {
    const stolen = await stolenCiphertext();
    const patient = await createTestPatient((await createTestUser()).id);

    const updated = await prisma.patient.update({ where: { id: patient.id }, data: { notes: stolen } });

    expect(updated.notes).toBe(stolen);
    expect((await prisma.patient.findUniqueOrThrow({ where: { id: patient.id } })).notes).toBe(stolen);
  });

  it('a nested write returns the literal input', async () => {
    const stolen = await stolenCiphertext();
    const patient = await createTestPatient((await createTestUser()).id);

    const record = await prisma.medicalRecord.create({
      data: { patientId: patient.id, data: '{}', evolutionNotes: { create: [ { date: new Date(), text: stolen } ] } },
      include: { evolutionNotes: true },
    });

    expect(record.evolutionNotes[ 0 ]!.text).toBe(stolen);
  });

  it('passing the same arguments twice encrypts once each time', async () => {
    const patient = await createTestPatient((await createTestUser()).id);
    const args = {
      data: { patientId: patient.id, data: '{}', evolutionNotes: { create: [ { date: new Date(), text: 'Nota' } ] } },
      include: { evolutionNotes: true },
    };

    const first = await prisma.medicalRecord.create(args);
    await prisma.medicalRecord.delete({ where: { id: first.id } });
    const second = await prisma.medicalRecord.create(args);

    expect(second.evolutionNotes[ 0 ]!.text).toBe('Nota');
  });
});

describe('patient names are too short to carry ciphertext', () => {
  // The shortest value the app would open: the v1 prefix, then an unpadded IV and auth tag.
  const shortest = `enc:v1:${'A'.repeat(38)}`;
  const booking = (name: string, lastName: string) => ({
    typeId: '11111111-1111-4111-8111-111111111111',
    locationId: '22222222-2222-4222-8222-222222222222',
    startUtc: '2030-01-07T15:00:00.000Z',
    patientTimezone: 'America/Bogota',
    consentAccepted: true,
    captchaToken: 'token',
    patient: { name, lastName },
    contact: { channel: 'EMAIL', email: 'ana@test.local' },
  });
  const accepts = {
    create: (value: string) => createPatientSchema.pick({ name: true, lastName: true }).safeParse({ name: value, lastName: value }).success,
    update: (value: string) => updatePatientSchema.safeParse({ name: value }).success && updatePatientSchema.safeParse({ lastName: value }).success,
    booking: (value: string) => startBookingSchema.safeParse(booking(value, value)).success,
  };

  it.each(Object.entries(accepts))('%s takes 40 characters and refuses the shortest ciphertext', (_, accepted) => {
    expect(accepted('a'.repeat(40))).toBe(true);
    expect(accepted('a'.repeat(41))).toBe(false);
    expect(accepted(shortest)).toBe(false);
  });
});
