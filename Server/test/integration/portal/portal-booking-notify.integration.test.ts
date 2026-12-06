import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ dispatch: vi.fn() }));
vi.mock('../../../src/scheduler/dispatch.js', () => ({ dispatchMessage: mocks.dispatch }));

import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { config } from '../../../src/utils/config/config.js';
import { WHATSAPP_TEMPLATES } from '../../../src/twilio/whatsapp-templates.js';
import { deliverBookingNotification } from '../../../src/portal/portal-booking-notifications.js';
import { portalBookingNotifyWorker } from '../../../src/scheduler/workers/portal-booking-notify.js';
import { AdminStatus, AppointmentStatus, Channel, MeetingStatus, RecordSource } from '../../../generated/prisma/enums.js';
import { createTestLocation, createTestPatient, createTestUser } from '../helpers.js';

const MADRID = 'Europe/Madrid';

beforeEach(() => {
  mocks.dispatch.mockReset().mockResolvedValue({ success: true, messageSid: 'msg-1' });
});

async function bookedAppointment(opts: {
  startAt: string;
  patientTimezone?: string | null;
  provider?: Partial<{ reminderActive: boolean; reminderChannel: Channel; whatsappNumber: string; phoneNumber: string }>;
} ) {
  const user = await createTestUser();
  await prisma.user.update({
    where: { id: user.id },
    data: { displayName: 'Dra. Ana Pública', bookingSlug: `dra-notify-${user.id.slice(-8)}`, timezone: 'America/Bogota', ...opts.provider },
  });
  const patient = await createTestPatient(user.id, { name: 'Lucia', lastName: 'Rojas' });
  const location = await createTestLocation(user.id, { name: 'Consultorio Centro' });
  await prisma.appointmentLocation.update({ where: { id: location.id }, data: { address: 'Calle 10 # 5-20' } });
  const startAt = new Date(opts.startAt);
  const appt = await prisma.appointment.create({
    data: {
      userId: user.id, patientId: patient.id, locationId: location.id, startAt,
      endAt: new Date(startAt.getTime() + 3600_000), price: 0, status: AppointmentStatus.CONFIRMED,
      source: RecordSource.PORTAL, patientTimezone: opts.patientTimezone === undefined ? MADRID : opts.patientTimezone,
    },
  });
  return { user: await prisma.user.findUniqueOrThrow({ where: { id: user.id } }), patient, appt };
}

describe('patient confirmation', () => {
  it('renders in the patient zone, following its DST rules rather than the provider\'s', async () => {
    const winter = await bookedAppointment({ startAt: '2027-01-20T15:00:00Z' });
    const summer = await bookedAppointment({ startAt: '2027-04-05T15:00:00Z' });

    await deliverBookingNotification({ appointmentId: winter.appt.id, kind: 'patient-confirmation' });
    await deliverBookingNotification({ appointmentId: summer.appt.id, kind: 'patient-confirmation' });

    const [ channel, w ] = mocks.dispatch.mock.calls[0]!;
    const [ , s ] = mocks.dispatch.mock.calls[1]!;
    expect(channel).toBe(Channel.EMAIL);
    expect(w.to).toBe(winter.patient.email);
    expect(w.subject).toBe('Cita confirmada con Dra. Ana Pública');
    expect(w.body).toContain('20 de enero de 2027, 04:00 p. m.');
    expect(s.body).toContain('5 de abril de 2027, 05:00 p. m.');
    expect(w.body).toContain('Lugar: Consultorio Centro');
    expect(w.body).toContain('Dirección: Calle 10 # 5-20');
  });

  it('falls back to the provider zone when no patient zone was stored', async () => {
    const { appt } = await bookedAppointment({ startAt: '2027-01-20T15:00:00Z', patientTimezone: null });
    await deliverBookingNotification({ appointmentId: appt.id, kind: 'patient-confirmation' });
    expect(mocks.dispatch.mock.calls[0]![1].body).toContain('10:00 a. m. (hora de Colombia)');
  });
});

describe('provider notice', () => {
  const START = '2027-01-20T15:00:00Z';

  it('goes out on WHATSAPP with the provider name, date and time in the provider zone', async () => {
    const { appt } = await bookedAppointment({
      startAt: START, provider: { reminderActive: true, reminderChannel: Channel.WHATSAPP, whatsappNumber: '+573001112233' },
    });

    await deliverBookingNotification({ appointmentId: appt.id, kind: 'provider-notice' });

    expect(mocks.dispatch).toHaveBeenCalledWith(Channel.WHATSAPP, {
      to: '+573001112233',
      contentSid: WHATSAPP_TEMPLATES.es.portalBookingSid,
      contentVariables: { '1': 'Dra. Ana Pública', '2': 'miércoles, 20 de enero de 2027', '3': '10:00 a. m.' },
    });
  });

  it('goes out on SMS in the provider zone without patient details', async () => {
    const { appt } = await bookedAppointment({
      startAt: START, provider: { reminderActive: true, reminderChannel: Channel.SMS, phoneNumber: '+573004445566' },
    });

    await deliverBookingNotification({ appointmentId: appt.id, kind: 'provider-notice' });

    const [ channel, opts ] = mocks.dispatch.mock.calls[0]!;
    expect(channel).toBe(Channel.SMS);
    expect(opts.to).toBe('+573004445566');
    expect(opts.body).toContain('Hola, Dra. Ana Pública.');
    expect(opts.body).toContain('20 de enero de 2027, 10:00 a. m.');
    expect(opts.body).not.toMatch(/Lucia|Rojas|Madrid/);
  });

  it('goes to the provider email with a subject on EMAIL', async () => {
    const { appt, user } = await bookedAppointment({ startAt: START, provider: { reminderActive: true, reminderChannel: Channel.EMAIL } });

    await deliverBookingNotification({ appointmentId: appt.id, kind: 'provider-notice' });

    expect(mocks.dispatch).toHaveBeenCalledWith(Channel.EMAIL, expect.objectContaining({
      to: user.email,
      subject: 'Nueva cita reservada en línea',
      body: expect.stringContaining(`${config.portal.url}/calendar`),
    }));
  });

  it('is skipped when the provider turned notices off or has no contact for the channel', async () => {
    const off = await bookedAppointment({ startAt: START, provider: { reminderActive: false } });
    const noNumber = await bookedAppointment({ startAt: START, provider: { reminderActive: true, reminderChannel: Channel.WHATSAPP } });
    await deliverBookingNotification({ appointmentId: off.appt.id, kind: 'provider-notice' });
    await deliverBookingNotification({ appointmentId: noNumber.appt.id, kind: 'provider-notice' });
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });
});

describe('cancellation notices', () => {
  const START = '2027-01-20T15:00:00Z';
  const cancel = (id: string) => prisma.appointment.update({ where: { id }, data: { status: AppointmentStatus.CANCELLED } });

  it('tells the patient in their zone, with a link to book again', async () => {
    const { appt, patient, user } = await bookedAppointment({ startAt: START });
    await cancel(appt.id);

    await deliverBookingNotification({ appointmentId: appt.id, kind: 'patient-cancellation' });

    const [ channel, opts ] = mocks.dispatch.mock.calls[0]!;
    expect(channel).toBe(Channel.EMAIL);
    expect(opts.to).toBe(patient.email);
    expect(opts.subject).toBe('Cita cancelada con Dra. Ana Pública');
    expect(opts.body).toContain('del miércoles, 20 de enero de 2027, 04:00 p. m. quedó cancelada');
    expect(opts.body).toContain(`${config.portal.url}/book/${user.bookingSlug}`);
    expect(opts.body).not.toContain('/appointments');
  });

  it('tells the provider on WHATSAPP with the cancel template and no patient details', async () => {
    const { appt } = await bookedAppointment({
      startAt: START, provider: { reminderActive: true, reminderChannel: Channel.WHATSAPP, whatsappNumber: '+573001112233' },
    });
    await cancel(appt.id);

    await deliverBookingNotification({ appointmentId: appt.id, kind: 'provider-cancel-notice' });

    expect(mocks.dispatch).toHaveBeenCalledWith(Channel.WHATSAPP, {
      to: '+573001112233',
      contentSid: WHATSAPP_TEMPLATES.es.portalCancelSid,
      contentVariables: { '1': 'Dra. Ana Pública', '2': 'miércoles, 20 de enero de 2027', '3': '10:00 a. m.' },
    });
  });

  it('tells the provider on SMS in the provider zone', async () => {
    const { appt } = await bookedAppointment({
      startAt: START, provider: { reminderActive: true, reminderChannel: Channel.SMS, phoneNumber: '+573004445566' },
    });
    await cancel(appt.id);

    await deliverBookingNotification({ appointmentId: appt.id, kind: 'provider-cancel-notice' });

    const [ , opts ] = mocks.dispatch.mock.calls[0]!;
    expect(opts.body).toContain('Un paciente canceló en línea su cita del miércoles, 20 de enero de 2027, 10:00 a. m.; ese horario');
    expect(opts.body).not.toMatch(/Lucia|Rojas|Madrid/);
  });

  it('is skipped while the appointment is still active (the cancel rolled back)', async () => {
    const { appt } = await bookedAppointment({ startAt: START, provider: { reminderActive: true, reminderChannel: Channel.EMAIL } });
    await deliverBookingNotification({ appointmentId: appt.id, kind: 'patient-cancellation' });
    await deliverBookingNotification({ appointmentId: appt.id, kind: 'provider-cancel-notice' });
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });
});

describe('reschedule notices', () => {
  const START = '2027-01-22T20:00:00Z';
  const PREVIOUS = '2027-01-20T15:00:00Z';

  it('tells the patient the new and previous times in their zone', async () => {
    const { appt, user } = await bookedAppointment({ startAt: START });

    await deliverBookingNotification({ appointmentId: appt.id, kind: 'patient-reschedule', previousStartAt: PREVIOUS });

    const [ , opts ] = mocks.dispatch.mock.calls[0]!;
    expect(opts.subject).toBe('Cita reprogramada con Dra. Ana Pública');
    expect(opts.body).toContain('Nueva fecha y hora: viernes, 22 de enero de 2027, 09:00 p. m.');
    expect(opts.body).toContain('Fecha anterior: miércoles, 20 de enero de 2027, 04:00 p. m.');
    expect(opts.body).not.toContain(`${user.bookingSlug}/appointments`);
  });

  it('tells the provider on WHATSAPP with the reschedule template', async () => {
    const { appt } = await bookedAppointment({
      startAt: START, provider: { reminderActive: true, reminderChannel: Channel.WHATSAPP, whatsappNumber: '+573001112233' },
    });

    await deliverBookingNotification({ appointmentId: appt.id, kind: 'provider-reschedule-notice', previousStartAt: PREVIOUS });

    expect(mocks.dispatch).toHaveBeenCalledWith(Channel.WHATSAPP, {
      to: '+573001112233',
      contentSid: WHATSAPP_TEMPLATES.es.portalRescheduleSid,
      contentVariables: {
        '1': 'Dra. Ana Pública',
        '2': 'miércoles, 20 de enero de 2027, 10:00 a. m.',
        '3': 'viernes, 22 de enero de 2027',
        '4': '03:00 p. m.',
      },
    });
  });

  it('goes to the provider email with a subject and both times', async () => {
    const { appt, user } = await bookedAppointment({ startAt: START, provider: { reminderActive: true, reminderChannel: Channel.EMAIL } });

    await deliverBookingNotification({ appointmentId: appt.id, kind: 'provider-reschedule-notice', previousStartAt: PREVIOUS });

    expect(mocks.dispatch).toHaveBeenCalledWith(Channel.EMAIL, expect.objectContaining({
      to: user.email,
      subject: 'Cita reprogramada en línea',
      body: expect.stringContaining('Antes: miércoles, 20 de enero de 2027, 10:00 a. m.\nAhora: viernes, 22 de enero de 2027, 03:00 p. m.\n'),
    }));
  });

  it('is skipped once a later move superseded it (that move sends its own)', async () => {
    const { appt } = await bookedAppointment({ startAt: START });
    const superseded = '2027-01-21T15:00:00Z';
    for (const kind of [ 'patient-reschedule', 'provider-reschedule-notice' ] as const) {
      await deliverBookingNotification({ appointmentId: appt.id, kind, previousStartAt: PREVIOUS, startAt: superseded });
    }
    expect(mocks.dispatch).not.toHaveBeenCalled();

    await deliverBookingNotification({ appointmentId: appt.id, kind: 'patient-reschedule', previousStartAt: superseded, startAt: START });
    expect(mocks.dispatch).toHaveBeenCalledTimes(1);
  });

  it('is skipped once the appointment was cancelled', async () => {
    const { appt } = await bookedAppointment({ startAt: START });
    await prisma.appointment.update({ where: { id: appt.id }, data: { status: AppointmentStatus.CANCELLED } });
    await deliverBookingNotification({ appointmentId: appt.id, kind: 'patient-reschedule', previousStartAt: PREVIOUS });
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });
});

describe('the Mis citas link in patient emails', () => {
  const START = '2027-01-22T20:00:00Z';
  const portal = config.portal as { selfServe: boolean };
  const selfServeWas = portal.selfServe;
  afterEach(() => { portal.selfServe = selfServeWas; });

  async function patientEmails() {
    const { appt, user } = await bookedAppointment({ startAt: START });
    await deliverBookingNotification({ appointmentId: appt.id, kind: 'patient-confirmation' });
    await deliverBookingNotification({ appointmentId: appt.id, kind: 'patient-reschedule', previousStartAt: '2027-01-20T15:00:00Z' });
    await prisma.appointment.update({
      where: { id: appt.id }, data: { meetingUrl: 'https://meet.google.com/abc-defg-hij', meetingStatus: 'READY' },
    });
    await deliverBookingNotification({ appointmentId: appt.id, kind: 'patient-meeting-link' });
    const bodies = mocks.dispatch.mock.calls.map(([ , opts ]) => opts.body as string);
    expect(bodies).toHaveLength(3);
    return { bodies, url: `${config.portal.url}/book/${user.bookingSlug}/appointments` };
  }

  it('is left out while self-serve is off: there is no Mis citas to point to', async () => {
    portal.selfServe = false;
    const { bodies } = await patientEmails();
    for (const body of bodies) {
      expect(body).not.toContain('/appointments');
      expect(body).not.toContain('Puedes ver, cancelar o reprogramar');
    }
  });

  it('ends each email with the link while self-serve is on, without promising a code', async () => {
    portal.selfServe = true;
    const { bodies, url } = await patientEmails();
    for (const body of bodies) {
      expect(body).toContain(`Puedes ver, cancelar o reprogramar tus citas aquí:\n${url}`);
      expect(body).not.toContain('verificar tu correo');
    }
  });
});

describe('delivery rules', () => {
  it.each([ { isDeleted: true }, { status: AdminStatus.INACTIVE } ])('suppresses patient and provider notices for a disabled provider: %j', async (disabled) => {
    const { user, appt } = await bookedAppointment({
      startAt: '2027-01-20T15:00:00Z', provider: { reminderActive: true, reminderChannel: Channel.EMAIL },
    });
    await prisma.user.update({ where: { id: user.id }, data: disabled });
    await prisma.appointment.update({ where: { id: appt.id }, data: { meetingStatus: MeetingStatus.READY, meetingUrl: 'https://meet.google.com/abc-defg-hij' } });

    for (const kind of [ 'patient-confirmation', 'provider-notice', 'patient-reschedule', 'provider-reschedule-notice', 'patient-meeting-link' ] as const) {
      await deliverBookingNotification({ appointmentId: appt.id, kind, previousStartAt: '2027-01-19T15:00:00Z' });
    }
    await prisma.appointment.update({ where: { id: appt.id }, data: { status: AppointmentStatus.CANCELLED } });
    for (const kind of [ 'patient-cancellation', 'provider-cancel-notice' ] as const) {
      await deliverBookingNotification({ appointmentId: appt.id, kind });
    }

    expect(mocks.dispatch).not.toHaveBeenCalled();
  });

  it('skips cancelled and deleted appointments', async () => {
    const cancelled = await bookedAppointment({ startAt: '2027-01-20T15:00:00Z' });
    await prisma.appointment.update({ where: { id: cancelled.appt.id }, data: { status: AppointmentStatus.CANCELLED } });
    const deleted = await bookedAppointment({ startAt: '2027-01-20T15:00:00Z' });
    await prisma.appointment.update({ where: { id: deleted.appt.id }, data: { isDeleted: true, deletedAt: new Date() } });

    await deliverBookingNotification({ appointmentId: cancelled.appt.id, kind: 'patient-confirmation' });
    await deliverBookingNotification({ appointmentId: deleted.appt.id, kind: 'patient-confirmation' });

    expect(mocks.dispatch).not.toHaveBeenCalled();
  });

  it('throws on a failed send so the worker retries', async () => {
    const { appt } = await bookedAppointment({ startAt: '2027-01-20T15:00:00Z' });
    mocks.dispatch.mockResolvedValue({ success: false, error: 'Brevo down' });

    await expect(portalBookingNotifyWorker([ { data: { appointmentId: appt.id, kind: 'patient-confirmation' } } ]))
      .rejects.toThrow('Booking notification patient-confirmation failed: Brevo down');
  });
});
