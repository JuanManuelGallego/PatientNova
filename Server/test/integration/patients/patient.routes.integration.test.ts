import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { patientRouter } from '../../../src/patients/patient.routes.js';
import { createTestUser, createTestPatient, createTestAppointmentType, invokeRoute } from '../helpers.js';
import { patientTypeService } from '../../../src/patient-types/patient-type.service.js';
import { Channel, PatientStatus } from '../../../generated/prisma/client.ts';

let userId: string;
let defaultTypeId: string;

beforeEach(async () => {
  ({ id: userId, defaultPatientTypeId: defaultTypeId } = await createTestUser());
});

function baseReq(extra: Record<string, unknown> = {}) {
  return {
    user: { id: userId, timezone: 'America/Bogota' },
    ip: '127.0.0.1',
    ...extra,
  };
}

function createBody(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Ana',
    lastName: 'Lopez',
    email: `ana-${Date.now()}@test.local`,
    whatsappNumber: '+57300123456',
    status: PatientStatus.ACTIVE,
    patientTypeId: defaultTypeId,
    ...overrides,
  };
}

describe('patient routes (integration)', () => {
  it('POST / creates a patient and returns 201', async () => {
    const res = await invokeRoute(patientRouter, 'post', '/', baseReq({ body: createBody() }));
    expect(res.statusCode).toBe(201);
    const id = (res.body as any).data.id;
    expect(id).toBeTruthy();

    const stored = await prisma.patient.findUnique({ where: { id } });
    expect(stored!.userId).toBe(userId);
    expect(stored!.name).toBe('Ana');
  });

  it('POST / returns 400 when name is missing', async () => {
    const { name, ...rest } = createBody();
    const res = await invokeRoute(patientRouter, 'post', '/', baseReq({ body: rest }));
    expect(res.statusCode).toBe(400);
  });

  it('POST / requires a patient type, and stores the one chosen', async () => {
    const { patientTypeId, ...untyped } = createBody();
    expect((await invokeRoute(patientRouter, 'post', '/', baseReq({ body: untyped }))).statusCode).toBe(400);

    const family = await patientTypeService.create(userId, { name: 'Familia' });
    const res = await invokeRoute(patientRouter, 'post', '/', baseReq({ body: createBody({ patientTypeId: family.id }) }));
    expect(res.statusCode).toBe(201);
    const stored = await prisma.patient.findUniqueOrThrow({ where: { id: (res.body as any).data.id } });
    expect(stored.patientTypeId).toBe(family.id);
    expect(patientTypeId).toBe(defaultTypeId);
  });

  it("POST / refuses another provider's patient type (404) and creates nothing", async () => {
    const other = await createTestUser();
    const res = await invokeRoute(patientRouter, 'post', '/', baseReq({ body: createBody({ patientTypeId: other.defaultPatientTypeId }) }));
    expect(res.statusCode).toBe(404);
    expect(await prisma.patient.count({ where: { userId } })).toBe(0);
  });

  it("POST / and PATCH /:id refuse another provider's appointment type (404)", async () => {
    const foreignType = await createTestAppointmentType((await createTestUser()).id);
    const create = await invokeRoute(patientRouter, 'post', '/', baseReq({ body: createBody({ appointmentTypeId: foreignType.id }) }));
    expect(create.statusCode).toBe(404);
    expect(await prisma.patient.count({ where: { userId } })).toBe(0);

    const patient = await createTestPatient(userId);
    const patch = await invokeRoute(patientRouter, 'patch', `/${patient.id}`, baseReq({ params: { id: patient.id }, body: { appointmentTypeId: foreignType.id } }));
    expect(patch.statusCode).toBe(404);
    expect((await prisma.patient.findUniqueOrThrow({ where: { id: patient.id } })).appointmentTypeId).toBeNull();
  });

  it('keeps an own appointment type deleted later through other edits, but refuses choosing a deleted one', async () => {
    const own = await createTestAppointmentType(userId);
    const created = await invokeRoute(patientRouter, 'post', '/', baseReq({ body: createBody({ appointmentTypeId: own.id }) }));
    expect(created.statusCode).toBe(201);
    const id = (created.body as any).data.id;
    await prisma.appointmentType.update({ where: { id: own.id }, data: { isDeleted: true } });

    const sameType = await invokeRoute(patientRouter, 'patch', `/${id}`, baseReq({ params: { id }, body: { lastName: 'Ruiz', appointmentTypeId: own.id } }));
    expect(sameType.statusCode).toBe(200);

    const other = await createTestPatient(userId);
    const chooseDeleted = await invokeRoute(patientRouter, 'patch', `/${other.id}`, baseReq({ params: { id: other.id }, body: { appointmentTypeId: own.id } }));
    expect(chooseDeleted.statusCode).toBe(404);
  });

  it("GET /:id hides another provider's appointment type stored before the check", async () => {
    const foreignType = await createTestAppointmentType((await createTestUser()).id);
    const patient = await createTestPatient(userId);
    await prisma.patient.update({ where: { id: patient.id }, data: { appointmentTypeId: foreignType.id } });

    const res = await invokeRoute(patientRouter, 'get', `/${patient.id}`, baseReq({ params: { id: patient.id } }));
    expect(res.statusCode).toBe(200);
    expect((res.body as any).data.appointmentType).toBeNull();
  });

  it('GET /:id returns the patient with relations', async () => {
    const created = await invokeRoute(patientRouter, 'post', '/', baseReq({ body: createBody() }));
    const id = (created.body as any).data.id;

    const res = await invokeRoute(patientRouter, 'get', `/${id}`, baseReq({ params: { id } }));
    expect(res.statusCode).toBe(200);
    expect((res.body as any).data.id).toBe(id);
    expect((res.body as any).data.appointments).toBeDefined();
    expect((res.body as any).data.patientType).toEqual({ id: defaultTypeId, name: 'General' });
  });

  it('GET /:id returns 404 for a non-owned patient', async () => {
    const otherPatient = await createTestPatient((await createTestUser()).id);
    const res = await invokeRoute(
      patientRouter,
      'get',
      `/${otherPatient.id}`,
      baseReq({ params: { id: otherPatient.id } }),
    );
    expect(res.statusCode).toBe(404);
  });

  it('POST / defaults reminderChannel to WHATSAPP', async () => {
    const res = await invokeRoute(patientRouter, 'post', '/', baseReq({ body: createBody() }));
    expect(res.statusCode).toBe(201);
    expect((res.body as any).data.reminderChannel).toBe(Channel.WHATSAPP);
  });

  it('POST / accepts an explicit reminderChannel and PATCH changes it', async () => {
    const created = await invokeRoute(
      patientRouter, 'post', '/', baseReq({ body: createBody({ reminderChannel: Channel.SMS }) }),
    );
    expect(created.statusCode).toBe(201);
    const id = (created.body as any).data.id;
    expect((await prisma.patient.findUnique({ where: { id } }))!.reminderChannel).toBe(Channel.SMS);

    const res = await invokeRoute(
      patientRouter, 'patch', `/${id}`, baseReq({ params: { id }, body: { reminderChannel: Channel.EMAIL } }),
    );
    expect(res.statusCode).toBe(200);
    expect((await prisma.patient.findUnique({ where: { id } }))!.reminderChannel).toBe(Channel.EMAIL);
  });

  it('POST / returns 400 for an invalid reminderChannel', async () => {
    const res = await invokeRoute(
      patientRouter, 'post', '/', baseReq({ body: createBody({ reminderChannel: 'PIGEON' }) }),
    );
    expect(res.statusCode).toBe(400);
  });

  it('PATCH /:id updates the patient', async () => {
    const created = await invokeRoute(patientRouter, 'post', '/', baseReq({ body: createBody() }));
    const id = (created.body as any).data.id;

    const res = await invokeRoute(
      patientRouter,
      'patch',
      `/${id}`,
      baseReq({ params: { id }, body: { lastName: 'Martinez' } }),
    );
    expect(res.statusCode).toBe(200);
    expect((res.body as any).data.lastName).toBe('Martinez');
  });

  it('GET / lists only the owning user patients', async () => {
    await invokeRoute(patientRouter, 'post', '/', baseReq({ body: createBody() }));
    const res = await invokeRoute(patientRouter, 'get', '/', baseReq({ query: {} }));
    expect(res.statusCode).toBe(200);
    const data = (res.body as any).data;
    expect(data.total).toBe(1);
    expect(data.data[0].name).toBe('Ana');
  });

  it('GET /stats aggregates by status', async () => {
    await invokeRoute(patientRouter, 'post', '/', baseReq({ body: createBody() }));
    const res = await invokeRoute(patientRouter, 'get', '/stats', baseReq({ query: {} }));
    expect(res.statusCode).toBe(200);
    const stats = (res.body as any).data;
    expect(stats.total).toBe(1);
    expect(stats.byStatus[PatientStatus.ACTIVE]).toBe(1);
  });

  it('DELETE /:id soft-deletes and POST /:id/restore recovers it', async () => {
    const created = await invokeRoute(patientRouter, 'post', '/', baseReq({ body: createBody() }));
    const id = (created.body as any).data.id;

    const del = await invokeRoute(patientRouter, 'delete', `/${id}`, baseReq({ params: { id } }));
    expect(del.statusCode).toBe(200);
    expect((del.body as any).data.deleted).toBe(true);

    const raw = await prisma.patient.findUnique({ where: { id } });
    expect(raw!.isDeleted).toBe(true);

    const restored = await invokeRoute(
      patientRouter,
      'post',
      `/${id}/restore`,
      baseReq({ params: { id }, user: { id: userId, role: 'SUPER_ADMIN', timezone: 'America/Bogota' } }),
    );
    expect(restored.statusCode).toBe(200);
    expect((restored.body as any).data.isDeleted).toBe(false);
  });
});
