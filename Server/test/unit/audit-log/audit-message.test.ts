import { describe, it, expect } from 'vitest';
import type { AuditLog } from '../../../generated/prisma/client.ts';
import { localizeAuditLog, renderAuditActor, renderAuditMessage } from '../../../src/audit-log/audit-message.js';

const row = (extra: Partial<AuditLog>): AuditLog => ({
  id: 'log-1',
  userId: 'user-1',
  actorId: 'scheduler',
  actorDisplayName: 'Scheduler Worker',
  actorKey: null,
  eventTimeUtc: new Date('2026-12-06T12:00:00Z'),
  entityType: 'APPOINTMENT',
  entityId: 'a-1',
  actionType: 'UPDATE',
  source: 'JOB',
  description: null,
  messageKey: null,
  messageParams: null,
  affectedFields: [],
  fieldsBefore: null,
  fieldsAfter: null,
  ipAddress: null,
  portalPatientId: null,
  fieldLabels: null,
  ...extra,
});

describe('audit messages', () => {
  it('keeps the Spanish wording rows had before keys', () => {
    expect(renderAuditMessage('es', 'appointmentCreated', { patient: 'Ana Ruiz' }, null)).toBe('Cita creada para el paciente Ana Ruiz');
    expect(renderAuditMessage('es', 'reminderDispatched', null, null)).toBe('Recordatorio despachado');
  });

  it('reads a key in the viewer language, with enum values worded', () => {
    const params = { patient: 'Ana Ruiz', from: 'SCHEDULED', to: 'NO_SHOW' };
    expect(renderAuditMessage('en', 'appointmentStatusChanged', params, null))
      .toBe('Appointment status changed from scheduled to no-show for patient Ana Ruiz');
    expect(renderAuditMessage('fr', 'appointmentStatusChanged', params, null))
      .toBe('Statut du rendez-vous changé de planifié à absence pour le patient Ana Ruiz');
    expect(renderAuditMessage('es', 'dailySummarySent', { count: 1 }, null)).toBe('Recordatorio diario enviado para 1 cita');
  });

  it('falls back to the stored text for rows without a key or with an unknown one', () => {
    expect(renderAuditMessage('en', null, null, 'Paciente creado Ana Ruiz')).toBe('Paciente creado Ana Ruiz');
    expect(renderAuditMessage('en', 'removedKey', { patient: 'Ana' }, 'texto')).toBe('texto');
    expect(renderAuditMessage('en', 'toString', null, 'texto')).toBe('texto');
  });

  it('shows an unknown key itself when there is no stored text, never a blank row', () => {
    expect(renderAuditMessage('en', 'removedKey', { patient: 'Ana' }, null)).toBe('removedKey');
    expect(renderAuditMessage('en', null, null, null)).toBe('');
  });

  it('words catalog actors and keeps people as stored', () => {
    expect(renderAuditActor('en', 'portalPatient', '***2233')).toBe('Patient (portal) ***2233');
    expect(renderAuditActor('fr', 'scheduler', 'Scheduler Worker')).toBe('Tâches planifiées');
    expect(renderAuditActor('fr', null, 'ana@example.com')).toBe('ana@example.com');
  });

  it('localizes a stored row, erased rows included', () => {
    const shown = localizeAuditLog(row({ actorKey: 'scheduler', messageKey: 'reminderDispatched' }), 'en');
    expect(shown).toMatchObject({ description: 'Reminder dispatched', actorDisplayName: 'Scheduled tasks' });
    const erased = localizeAuditLog(row({ actorKey: 'erased', messageKey: 'erased', description: '[Contenido suprimido]' }), 'en');
    expect(erased).toMatchObject({ description: '[Content erased]', actorDisplayName: '[Content erased]' });
  });
});
