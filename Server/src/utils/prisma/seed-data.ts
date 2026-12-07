import { DateTime } from 'luxon';
import { prisma } from './prisma-client.js';
import { withProviderLock } from './provider-lock.js';
import { activeKeys } from '../../patient-types/record-template.js';
import { DEFAULT_LANGUAGE, isLanguage, LANGUAGES, type Language } from '../../i18n/languages.js';
import { messages } from '../../i18n/messages.js';
import { exampleEmail, SEED_CONTENT } from './seed-data-content.js';
import { config } from '../config/config.js';
import { maskEmail } from '../api/logger.js';
import { PRIVACY_POLICY_VERSION } from '../../portal/privacy-policy.js';
import {
  Prisma,
  AppointmentStatus,
  BookingRequestKind,
  BookingRequestStatus,
  CancelledBy,
  Channel,
  ConsentKind,
  MeetingStatus,
  PatientStatus,
  RecordSource,
  Relationship,
  RelationshipStatus,
  ReminderMode,
  ReminderStatus,
  Sex,
  SubsystemType,
} from '../../../generated/prisma/client.ts';

const TARGET_EMAIL = 'admin@patientnova.net';
const DAY_MS = 24 * 60 * 60 * 1000;

/** `--language=en` (or `SEED_LANGUAGE`): the practice is written in that language, for that language's screenshots. */
function seedLanguage(): Language {
  const arg = process.argv.find((a) => a.startsWith('--language='))?.split('=')[ 1 ] ?? process.env.SEED_LANGUAGE ?? DEFAULT_LANGUAGE;
  if (!isLanguage(arg)) throw new Error(`Unknown language "${arg}"; use one of ${LANGUAGES.join(', ')}.`);
  return arg;
}

const LANGUAGE = seedLanguage();
const C = SEED_CONTENT[ LANGUAGE ];
const TZ = C.timezone;

const PROFILE = {
  displayName: C.profile.displayName,
  jobTitle: C.profile.jobTitle,
  specialty: C.profile.specialty,
  bio: C.profile.bio,
  publicPhone: C.phone(100),
  publicWhatsapp: C.phone(100),
  bankName: C.profile.bankName,
  accountNumber: '0000000000',
  nationalId: '1000000000',
  bankingKey: 'demo-banking-key',
  language: LANGUAGE,
  timezone: TZ,
};

const G = {
  patient: '0a7a0001',
  record: '0a7a0002',
  appointment: '0a7a0003',
  request: '0a7a0004',
  type: '0a7a0005',
  location: '0a7a0006',
  blocked: '0a7a0007',
  reminder: '0a7a0008',
  family: '0a7a0009',
  note: '0a7a000a',
  subsystem: '0a7a000b',
  patientType: '0a7a000c',
} as const;

const uuid = (group: string, n: number) => `${group}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const patientId = (i: number) => uuid(G.patient, i + 1);

function at<T>(list: readonly T[], index: number): T {
  const value = list[index];
  if (value === undefined) throw new Error(`Seed index ${index} is out of range`);
  return value;
}

const TYPES = {
  initial: { id: uuid(G.type, 1), name: C.types.initial, defaultDuration: 60, defaultPrice: C.prices.initial },
  followUp: { id: uuid(G.type, 2), name: C.types.followUp, defaultDuration: 50, defaultPrice: C.prices.followUp },
  virtual: { id: uuid(G.type, 3), name: C.types.virtual, defaultDuration: 50, defaultPrice: C.prices.virtual },
} as const;

const LOCATIONS = {
  office: { id: uuid(G.location, 1), name: C.locations.office, address: C.locations.officeAddress, isVirtual: false },
  virtual: { id: uuid(G.location, 2), name: C.locations.virtual, address: null, isVirtual: true },
} as const;

interface PatientSeed {
  first: string;
  last: string;
  sex: Sex;
  birth: [number, number, number];
  birthPlace: string;
  nationalId: string;
  email: string;
  whatsapp?: string;
  sms?: string;
  reminder: Channel;
  source: RecordSource;
  whatsappUnverified?: boolean;
  inactive?: boolean;
  deleted?: boolean;
  notes: string;
}

type PatientShape = Omit<PatientSeed, 'first' | 'last' | 'birthPlace' | 'notes' | 'email' | 'whatsapp' | 'sms' | 'nationalId'> & { whatsapp?: number; sms?: number };

const PATIENT_SHAPES: PatientShape[] = [
  { sex: Sex.FEMALE, birth: [1986, 3, 14], whatsapp: 1, reminder: Channel.WHATSAPP, source: RecordSource.PROVIDER },
  { sex: Sex.MALE, birth: [1991, 7, 2], whatsapp: 2, reminder: Channel.EMAIL, source: RecordSource.PROVIDER },
  { sex: Sex.FEMALE, birth: [1998, 11, 22], whatsapp: 3, reminder: Channel.WHATSAPP, source: RecordSource.PORTAL },
  { sex: Sex.MALE, birth: [1979, 5, 30], whatsapp: 4, reminder: Channel.WHATSAPP, source: RecordSource.PROVIDER },
  { sex: Sex.FEMALE, birth: [1984, 9, 9], whatsapp: 5, reminder: Channel.EMAIL, source: RecordSource.PROVIDER },
  { sex: Sex.MALE, birth: [2012, 2, 18], whatsapp: 6, reminder: Channel.WHATSAPP, source: RecordSource.PROVIDER },
  { sex: Sex.FEMALE, birth: [1995, 4, 27], whatsapp: 7, sms: 8, reminder: Channel.SMS, source: RecordSource.PROVIDER },
  { sex: Sex.FEMALE, birth: [1990, 12, 1], whatsapp: 9, whatsappUnverified: true, reminder: Channel.EMAIL, source: RecordSource.PORTAL },
  { sex: Sex.MALE, birth: [1982, 8, 15], whatsapp: 10, reminder: Channel.WHATSAPP, source: RecordSource.PROVIDER },
  { sex: Sex.FEMALE, birth: [1993, 6, 5], whatsapp: 11, reminder: Channel.EMAIL, source: RecordSource.PROVIDER, inactive: true },
  { sex: Sex.MALE, birth: [1975, 1, 19], whatsapp: 12, reminder: Channel.WHATSAPP, source: RecordSource.PROVIDER, deleted: true },
  { sex: Sex.FEMALE, birth: [2001, 10, 10], whatsapp: 13, reminder: Channel.WHATSAPP, source: RecordSource.PORTAL },
];

const PATIENTS: PatientSeed[] = PATIENT_SHAPES.map(({ whatsapp, sms, ...shape }, i) => {
  const text = at(C.patients, i);
  return {
    ...shape,
    ...text,
    nationalId: `10203010${String(i + 1).padStart(2, '0')}`,
    email: exampleEmail(text.first, text.last),
    ...(whatsapp !== undefined && { whatsapp: C.phone(whatsapp) }),
    ...(sms !== undefined && { sms: C.phone(sms) }),
  };
});

const contactOf = (p: PatientSeed): string => {
  if (p.reminder === Channel.EMAIL) return p.email;
  if (p.reminder === Channel.SMS) return p.sms ?? p.email;
  return p.whatsapp ?? p.email;
};

const RECORDS = C.records.map(({ family, ...rest }) => ({ ...rest, ...family, family: !!family }));

const FAMILY_MEMBER_SHAPES: { record: number; sex: Sex; age: string; relationship: Relationship }[] = [
  { record: 4, sex: Sex.MALE, age: '45', relationship: Relationship.SPOUSE },
  { record: 4, sex: Sex.FEMALE, age: '16', relationship: Relationship.DAUGHTER },
  { record: 4, sex: Sex.MALE, age: '13', relationship: Relationship.SON },
  { record: 5, sex: Sex.FEMALE, age: '41', relationship: Relationship.MOTHER },
  { record: 5, sex: Sex.MALE, age: '44', relationship: Relationship.FATHER },
];
const FAMILY_MEMBERS = FAMILY_MEMBER_SHAPES.map((m, i) => ({ ...m, ...at(C.familyMembers, i) }));

const SUBSYSTEM_SHAPES: { record: number; subsystem: SubsystemType; status: RelationshipStatus }[] = [
  { record: 4, subsystem: SubsystemType.CONJUGAL, status: RelationshipStatus.FUNCIONAL },
  { record: 4, subsystem: SubsystemType.PARENTAL, status: RelationshipStatus.DISFUNCIONAL_LIMITES },
  { record: 4, subsystem: SubsystemType.FILIAL, status: RelationshipStatus.DISFUNCIONAL_COMUNICACION },
  { record: 5, subsystem: SubsystemType.PARENTAL, status: RelationshipStatus.DISFUNCIONAL_JERARQUIA },
  { record: 5, subsystem: SubsystemType.FRATERNAL, status: RelationshipStatus.FUNCIONAL },
];
const SUBSYSTEMS = SUBSYSTEM_SHAPES.map((s, i) => ({ ...s, observation: at(C.subsystemObservations, i) }));

const NOTES = C.notes;

/** Patient type names any language of the seed writes, so switching language leaves none of the previous one behind. */
const SEEDED_TYPE_NAMES = [
  ...LANGUAGES.flatMap((l) => [ SEED_CONTENT[ l ].patientTypes.individual, SEED_CONTENT[ l ].patientTypes.family ]),
  ...LANGUAGES.map((l) => messages(l).defaultPatientTypeName),
];

const DURATION_OF = (type: { defaultDuration: number }) => type.defaultDuration;

async function seedData() {
  if (config.env === 'production') {
    throw new Error('Refusing to seed mock data: NODE_ENV resolves to production. Set NODE_ENV=development for a local database.');
  }

  const now = DateTime.now();
  const nowDate = now.toJSDate();
  const today = now.setZone(TZ).startOf('day');

  const dayOf = (offset: number): DateTime => {
    let day = today.plus({ days: offset });
    const step = offset < 0 ? -1 : 1;
    while (day.weekday > 5) day = day.plus({ days: step });
    return day;
  };
  const atHour = (day: DateTime, hour: number, minute = 0): Date =>
    day.set({ hour, minute, second: 0, millisecond: 0 }).toJSDate();
  const calendarDay = (dt: DateTime): Date => new Date(Date.UTC(dt.year, dt.month - 1, dt.day));
  const daysAgo = (n: number): Date => new Date(nowDate.getTime() - n * DAY_MS);

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { email: TARGET_EMAIL }, select: { id: true } });
    if (!user) {
      throw new Error(`No user with email ${TARGET_EMAIL}. Create it first (db:seed-admin).`);
    }
    const userId = user.id;
    await withProviderLock(tx, userId);

    const patientIds = PATIENTS.map((_, i) => patientId(i));
    const requestIds = Array.from({ length: 8 }, (_, i) => uuid(G.request, i + 1));
    const blockedIds = Array.from({ length: 6 }, (_, i) => uuid(G.blocked, i + 1));
    const typeIds = Object.values(TYPES).map((t) => t.id);
    const locationIds = Object.values(LOCATIONS).map((l) => l.id);

    await tx.patientConsent.deleteMany({ where: { patientId: { in: patientIds } } });
    await tx.bookingRequest.deleteMany({ where: { userId, id: { in: requestIds } } });
    await tx.blockedTime.deleteMany({ where: { userId, id: { in: blockedIds } } });
    await tx.patient.deleteMany({ where: { userId, id: { in: patientIds } } });
    await tx.appointmentType.deleteMany({ where: { userId, id: { in: typeIds } } });
    await tx.appointmentLocation.deleteMany({ where: { userId, id: { in: locationIds } } });
    await tx.availabilityRule.deleteMany({ where: { userId } });

    await tx.user.update({
      where: { id: userId },
      data: PROFILE,
    });

    await tx.availabilityRule.createMany({
      data: [1, 2, 3, 4, 5].map((weekday) => ({ userId, weekday, startMinute: 8 * 60, endMinute: 18 * 60 }))
        .concat([{ userId, weekday: 6, startMinute: 8 * 60, endMinute: 12 * 60 }]),
    });

    await tx.appointmentType.createMany({
      data: [
        { id: TYPES.initial.id, userId, name: TYPES.initial.name, defaultDuration: 60, defaultPrice: TYPES.initial.defaultPrice, color: '#2563eb' },
        { id: TYPES.followUp.id, userId, name: TYPES.followUp.name, defaultDuration: 50, defaultPrice: TYPES.followUp.defaultPrice, color: '#059669' },
        { id: TYPES.virtual.id, userId, name: TYPES.virtual.name, defaultDuration: 50, defaultPrice: TYPES.virtual.defaultPrice, color: '#7c3aed' },
      ],
    });
    await tx.appointmentLocation.createMany({
      data: [
        { id: LOCATIONS.office.id, userId, name: LOCATIONS.office.name, address: LOCATIONS.office.address, isVirtual: false, color: '#0ea5e9' },
        { id: LOCATIONS.virtual.id, userId, name: LOCATIONS.virtual.name, address: null, isVirtual: true, color: '#a855f7' },
      ],
    });

    // By name, in any language of the seed: a migrated database has both types under other ids, and a run in another
    // language left them under its names. Renaming keeps the consent documents uploaded to them.
    const upsertType = async (n: number, kind: 'individual' | 'family', template: typeof C.templates.individual) => {
      const name = C.patientTypes[ kind ];
      const fields = {
        name,
        template: template as unknown as Prisma.InputJsonValue,
        familyMembersEnabled: true,
        subsystemRelationsEnabled: kind === 'family',
      };
      const candidates = await tx.patientType.findMany({
        where: { userId, name: { in: LANGUAGES.map((l) => SEED_CONTENT[ l ].patientTypes[ kind ]) } },
        select: { id: true, name: true },
      });
      const existing = candidates.find((t) => t.name === name) ?? candidates[ 0 ];
      if (existing) return (await tx.patientType.update({ where: { id: existing.id }, data: fields })).id;
      return (await tx.patientType.create({ data: { id: uuid(G.patientType, n), userId, ...fields } })).id;
    };
    const individualTypeId = await upsertType(1, 'individual', C.templates.individual);
    const familyTypeId = await upsertType(2, 'family', C.templates.family);
    await tx.user.update({ where: { id: userId }, data: { defaultPatientTypeId: individualTypeId } });
    await tx.patientType.deleteMany({
      where: { userId, id: { notIn: [ individualTypeId, familyTypeId ] }, name: { in: SEEDED_TYPE_NAMES }, patients: { none: {} }, consentVersions: { none: {} } },
    });
    const isFamilyPatient = (i: number) => { const r = RECORDS[ i ]; return !!r && 'family' in r && r.family; };
    // Only the fields the patient's type shows, so the screenshots carry no "Campos anteriores".
    const payloadOf = (r: (typeof RECORDS)[ number ], family: boolean) => {
      const shown = activeKeys(family ? C.templates.family : C.templates.individual);
      return Object.fromEntries(Object.entries(r).filter(([ k, v ]) => shown.has(k) && typeof v === 'string' && v !== ''));
    };

    await tx.patient.createMany({
      data: PATIENTS.map((p, i) => ({
        id: patientId(i),
        userId,
        patientTypeId: isFamilyPatient(i) ? familyTypeId : individualTypeId,
        name: p.first,
        lastName: p.last,
        email: p.email,
        whatsappNumber: p.whatsapp ?? null,
        smsNumber: p.sms ?? null,
        whatsappUnverified: p.whatsappUnverified ?? false,
        reminderChannel: p.reminder,
        source: p.source,
        status: p.inactive ? PatientStatus.INACTIVE : PatientStatus.ACTIVE,
        isDeleted: p.deleted ?? false,
        deletedAt: p.deleted ? daysAgo(20) : null,
        notes: p.notes || null,
        appointmentTypeId: p.deleted ? null : TYPES.initial.id,
      })),
    });

    await tx.patientConsent.createMany({
      data: PATIENTS.flatMap((p, i) =>
        p.source === RecordSource.PORTAL
          ? [{
            patientId: patientId(i),
            userId,
            kind: ConsentKind.DATA_PROCESSING,
            policyVersion: PRIVACY_POLICY_VERSION,
            acceptedAt: daysAgo(20),
          }]
          : [],
      ),
    });

    await tx.medicalRecord.createMany({
      data: RECORDS.map((r, i) => {
        const p = at(PATIENTS, i);
        return {
          id: uuid(G.record, i + 1),
          patientId: patientId(i),
          name: `${p.first} ${p.last}`,
          nationalId: p.nationalId,
          sex: p.sex,
          birthDate: calendarDay(DateTime.fromObject({ year: p.birth[0], month: p.birth[1], day: p.birth[2] })),
          birthPlace: p.birthPlace,
          data: JSON.stringify(payloadOf(r, isFamilyPatient(i))),
        };
      }),
    });

    await tx.familyMember.createMany({
      data: FAMILY_MEMBERS.map((m, n) => ({
        id: uuid(G.family, n + 1),
        medicalRecordId: uuid(G.record, m.record + 1),
        name: m.name,
        sex: m.sex,
        age: m.age,
        relationship: m.relationship,
        relation: m.relation,
      })),
    });
    await tx.subsystemRelation.createMany({
      data: SUBSYSTEMS.map((s, n) => ({
        id: uuid(G.subsystem, n + 1),
        medicalRecordId: uuid(G.record, s.record + 1),
        subsystem: s.subsystem,
        status: s.status,
        observation: s.observation,
      })),
    });

    const appointmentRows: Prisma.AppointmentCreateManyInput[] = [];
    const reminderRows: Prisma.ReminderCreateManyInput[] = [];
    const completedByPatient = new Map<number, Date[]>();
    const activePatients = PATIENTS.map((_, i) => i).filter((i) => !at(PATIENTS, i).deleted);
    let k = 0;
    let rr = 0;

    for (let off = -84; off <= 35; off++) {
      const day = today.plus({ days: off });
      if (day.weekday > 5 || (off + 100) % 4 === 0) continue;

      for (const hour of [9, 15]) {
        k += 1;
        const isVirtual = hour === 15 && k % 5 === 0;
        const type = hour === 9 ? TYPES.initial : isVirtual ? TYPES.virtual : TYPES.followUp;
        const location = isVirtual ? LOCATIONS.virtual : LOCATIONS.office;
        const pIdx = at(activePatients, rr % activePatients.length);
        rr += 1;
        const p = at(PATIENTS, pIdx);

        const start = atHour(day, hour);
        const end = new Date(start.getTime() + DURATION_OF(type) * 60_000);
        const isPast = start.getTime() < nowDate.getTime();
        const id = uuid(G.appointment, k);

        let status: AppointmentStatus;
        let cancelledAt: Date | null = null;
        let cancelledBy: CancelledBy | null = null;
        let completedAt: Date | null = null;
        let confirmedAt: Date | null = null;

        if (isPast) {
          if (k % 11 === 5) {
            status = AppointmentStatus.CANCELLED;
            cancelledBy = k % 2 ? CancelledBy.PATIENT : CancelledBy.PROVIDER;
            cancelledAt = new Date(start.getTime() - DAY_MS);
          } else if (k % 17 === 8) {
            status = AppointmentStatus.NO_SHOW;
            confirmedAt = new Date(start.getTime() - 2 * DAY_MS);
          } else {
            status = AppointmentStatus.COMPLETED;
            completedAt = end;
            confirmedAt = new Date(start.getTime() - 2 * DAY_MS);
            const list = completedByPatient.get(pIdx) ?? [];
            list.push(start);
            completedByPatient.set(pIdx, list);
          }
        } else if (k % 5 === 0) {
          status = AppointmentStatus.SCHEDULED;
        } else {
          status = AppointmentStatus.CONFIRMED;
          confirmedAt = daysAgo(2);
        }

        appointmentRows.push({
          id,
          userId,
          patientId: patientId(pIdx),
          typeId: type.id,
          locationId: location.id,
          startAt: start,
          endAt: end,
          price: type.defaultPrice,
          paid: status === AppointmentStatus.COMPLETED && k % 3 !== 0,
          status,
          confirmedAt,
          cancelledAt,
          cancelledBy,
          completedAt,
          source: p.source,
          meetingUrl: isVirtual ? `https://example.com/meet/demo-${k}` : null,
          meetingStatus: isVirtual ? MeetingStatus.READY : MeetingStatus.NOT_REQUIRED,
          notes: k % 6 === 0 ? C.appointmentNotes.activities : k % 9 === 0 ? C.appointmentNotes.breathing : null,
        });

        if (status === AppointmentStatus.COMPLETED && k % 2 === 0) {
          reminderRows.push({
            id: uuid(G.reminder, k),
            userId,
            patientId: patientId(pIdx),
            appointmentId: id,
            channel: p.reminder,
            to: contactOf(p),
            status: ReminderStatus.SENT,
            sendMode: ReminderMode.SCHEDULED,
            sendAt: new Date(start.getTime() - DAY_MS),
            sentAt: new Date(start.getTime() - DAY_MS),
          });
        }
        if (status === AppointmentStatus.CANCELLED && k % 4 === 0) {
          reminderRows.push({
            id: uuid(G.reminder, k),
            userId,
            patientId: patientId(pIdx),
            appointmentId: id,
            channel: p.reminder,
            to: contactOf(p),
            status: ReminderStatus.CANCELLED,
            sendMode: ReminderMode.SCHEDULED,
            sendAt: new Date(start.getTime() - DAY_MS),
          });
        }
      }
    }

    const holdFor = (start: Date) => new Date(Math.min(nowDate.getTime() + 48 * 60 * 60 * 1000, start.getTime()));
    const approvedAppointments: Prisma.AppointmentCreateManyInput[] = [];

    type RequestSpec = {
      n: number;
      day: number;
      hour: number;
      type: { id: string; defaultDuration: number; defaultPrice: number };
      channel: Channel;
      first: string;
      last: string;
      email?: string;
      phone?: string;
      status: BookingRequestStatus;
      kind: BookingRequestKind;
      patientIdx?: number;
      resolvedAt?: Date;
      resolvedBy?: string;
      holdExpiresAt?: Date;
      confirmedAt?: Date;
      approvedAppointmentN?: number;
    };

    const emailRequester = (i: number) => { const r = at(C.requesters, i); return { ...r, email: exampleEmail(r.first, r.last) }; };
    const patientRequester = (i: number) => { const p = at(PATIENTS, i); return { first: p.first, last: p.last, email: p.email }; };
    const specs: RequestSpec[] = [
      { n: 1, day: 3, hour: 11, type: TYPES.initial, channel: Channel.EMAIL, ...emailRequester(0), status: BookingRequestStatus.PENDING, kind: BookingRequestKind.NEW },
      { n: 2, day: 6, hour: 16, type: TYPES.followUp, channel: Channel.WHATSAPP, ...at(C.requesters, 1), phone: C.phone(21), status: BookingRequestStatus.PENDING, kind: BookingRequestKind.NEW },
      { n: 3, day: 9, hour: 11, type: TYPES.initial, channel: Channel.EMAIL, ...emailRequester(2), status: BookingRequestStatus.PENDING, kind: BookingRequestKind.REVIEW },
      { n: 4, day: 12, hour: 11, type: TYPES.initial, channel: Channel.EMAIL, ...patientRequester(2), status: BookingRequestStatus.APPROVED, kind: BookingRequestKind.NEW, patientIdx: 2, resolvedAt: daysAgo(1), resolvedBy: userId, approvedAppointmentN: 1 },
      { n: 5, day: 19, hour: 10, type: TYPES.followUp, channel: Channel.EMAIL, ...patientRequester(11), status: BookingRequestStatus.APPROVED, kind: BookingRequestKind.NEW, patientIdx: 11, resolvedAt: daysAgo(2), resolvedBy: userId, approvedAppointmentN: 2 },
      { n: 6, day: -6, hour: 11, type: TYPES.initial, channel: Channel.EMAIL, ...emailRequester(3), status: BookingRequestStatus.REJECTED, kind: BookingRequestKind.NEW, resolvedAt: daysAgo(6), resolvedBy: userId },
      { n: 7, day: -10, hour: 16, type: TYPES.virtual, channel: Channel.WHATSAPP, ...at(C.requesters, 4), phone: C.phone(22), status: BookingRequestStatus.EXPIRED, kind: BookingRequestKind.NEW, resolvedBy: 'system' },
      { n: 8, day: 26, hour: 16, type: TYPES.followUp, channel: Channel.EMAIL, ...emailRequester(5), status: BookingRequestStatus.CANCELLED, kind: BookingRequestKind.NEW, resolvedAt: daysAgo(2), resolvedBy: 'patient' },
    ];

    const requestRows: Prisma.BookingRequestCreateManyInput[] = specs.map((s) => {
      const start = atHour(dayOf(s.day), s.hour);
      const end = new Date(start.getTime() + DURATION_OF(s.type) * 60_000);
      const isPending = s.status === BookingRequestStatus.PENDING;
      const confirmedAt = isPending ? daysAgo(0.05) : (s.confirmedAt ?? daysAgo(3));
      const approvedAppointmentId = s.approvedAppointmentN ? uuid(G.appointment, 900 + s.approvedAppointmentN) : null;

      if (approvedAppointmentId && s.patientIdx !== undefined) {
        approvedAppointments.push({
          id: approvedAppointmentId,
          userId,
          patientId: patientId(s.patientIdx),
          typeId: s.type.id,
          locationId: LOCATIONS.office.id,
          startAt: start,
          endAt: end,
          price: s.type.defaultPrice,
          paid: false,
          status: AppointmentStatus.CONFIRMED,
          confirmedAt: s.resolvedAt ?? null,
          source: RecordSource.PORTAL,
          meetingStatus: MeetingStatus.NOT_REQUIRED,
          notes: C.appointmentNotes.fromRequest,
        });
      }

      return {
        id: uuid(G.request, s.n),
        userId,
        typeId: s.type.id,
        locationId: LOCATIONS.office.id,
        kind: s.kind,
        status: s.status,
        contactChannel: s.channel,
        email: s.channel === Channel.EMAIL ? s.email! : null,
        verifiedPhone: s.channel === Channel.WHATSAPP ? s.phone! : null,
        name: s.first,
        lastName: s.last,
        startAt: start,
        endAt: end,
        patientTimezone: TZ,
        holdExpiresAt: isPending ? holdFor(start) : (s.holdExpiresAt ?? (s.status === BookingRequestStatus.EXPIRED ? new Date(start.getTime() - 60 * 60 * 1000) : start)),
        nudgedAt: isPending ? nowDate : null,
        confirmedAt,
        confirmationSentAt: new Date(confirmedAt.getTime() - 5 * 60 * 1000),
        policyVersion: PRIVACY_POLICY_VERSION,
        consentAcceptedAt: confirmedAt,
        resolvedAt: s.resolvedAt ?? (s.status === BookingRequestStatus.EXPIRED ? new Date(start.getTime() - 60 * 60 * 1000) : null),
        resolvedBy: s.resolvedBy ?? null,
        patientId: s.patientIdx !== undefined ? patientId(s.patientIdx) : null,
        appointmentId: approvedAppointmentId,
      };
    });

    await tx.appointment.createMany({ data: [ ...appointmentRows, ...approvedAppointments ] });
    await tx.reminder.createMany({ data: reminderRows });

    const noteRows: Prisma.EvolutionNoteCreateManyInput[] = [];
    let noteN = 0;
    RECORDS.forEach((_, i) => {
      const visits = (completedByPatient.get(i) ?? []).slice(0, 3);
      for (const visit of visits) {
        noteN += 1;
        noteRows.push({
          id: uuid(G.note, noteN),
          medicalRecordId: uuid(G.record, i + 1),
          date: calendarDay(DateTime.fromJSDate(visit).setZone(TZ)),
          text: at(NOTES, (noteN - 1) % NOTES.length),
        });
      }
    });
    await tx.evolutionNote.createMany({ data: noteRows });

    await tx.blockedTime.createMany({
      data: [
        { day: 1, from: 12, to: 13, description: C.blocked.lunch },
        { day: 2, from: 12, to: 13, description: C.blocked.lunch },
        { day: 4, from: 12, to: 13, description: C.blocked.lunch },
        { day: 7, from: 12, to: 13, description: C.blocked.lunch },
        { day: -3, from: 17, to: 18, description: C.blocked.supervision },
        { day: 10, from: 17, to: 18, description: C.blocked.supervision },
      ].map((b, n) => ({
        id: uuid(G.blocked, n + 1),
        userId,
        description: b.description,
        startTimeUtc: atHour(dayOf(b.day), b.from),
        endTimeUtc: atHour(dayOf(b.day), b.to),
      })),
    });

    await tx.bookingRequest.createMany({ data: requestRows });

    console.log(
      `Mock data (${LANGUAGE}) ready for ${maskEmail(TARGET_EMAIL)}: ${PATIENTS.length} patients, ${RECORDS.length} medical records, `
      + `${FAMILY_MEMBERS.length} family members, ${SUBSYSTEMS.length} subsystem relations, `
      + `${noteRows.length} evolution notes, ${appointmentRows.length + approvedAppointments.length} appointments, `
      + `${reminderRows.length} reminders, ${requestRows.length} booking requests, 6 blocked times.`,
    );
  }, { timeout: 120_000, maxWait: 20_000 });
}

seedData()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => {
    prisma.$disconnect().then(() => process.exit(process.exitCode ?? 0));
  });
