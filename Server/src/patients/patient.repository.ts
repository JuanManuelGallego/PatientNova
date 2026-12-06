import { Channel, type Patient, type Prisma, type RecordSource } from '../../generated/prisma/client.ts';
import { prisma, type TransactionClient } from '../utils/prisma/prisma-client.js';
import { PatientNotFoundError } from '../utils/errors/errors.js';
import { PatientEmailConflictError } from './patient.errors.js';
import { AppointmentTypeNotFoundError } from '../appointment-types/appointment-type.errors.js';
import { buildPaginatedResult, paginate, type Paginated } from '../utils/api/pagination.js';
import { emailHash } from '../utils/encryption/blind-index.js';
import { MATCH_NOTHING, patientSearchWhere } from '../utils/encryption/pii-search.js';
import { isPrismaUniqueConstraintError } from '../utils/errors/prisma-errors.js';
import { logger, maskEmail } from '../utils/api/logger.js';
import { normalizeEmail } from '../utils/validation/normalize-email.js';
import { buildUpdateData } from '../utils/prisma/build-update-data.js';
import { softDelete, restore } from '../utils/prisma/softDelete.js';
import { FORMAT_LOCALE, type Language } from '../i18n/languages.js';
import { loadUserLanguage } from '../users/user-language.js';
import type { CreatePatientDto, UpdatePatientDto, ListPatientsQuery, PatientStatsQuery } from './patient.schemas.js';

type PatientWithRelations = Patient & {
  appointments: { id: string; startAt: Date }[];
  reminders: { id: string; sendAt: Date }[];
  medicalRecord: { id: string } | null;
  appointmentType: { id: string; name: string; defaultPrice: number | null } | null;
  patientType: { id: string; name: string };
};

async function requireOwnAppointmentType(db: TransactionClient, id: string, userId: string): Promise<void> {
  const type = await db.appointmentType.findFirst({ where: { id, userId, isDeleted: false }, select: { id: true } });
  if (!type) throw new AppointmentTypeNotFoundError(id);
}

const ENCRYPTED_SORT_FIELDS = new Set([ 'name', 'lastName', 'email' ]);
type EncryptedSortField = 'name' | 'lastName' | 'email';
export const MAX_PATIENTS_PER_PROVIDER = 5000;
export const IN_MEMORY_SORT_CAP = MAX_PATIENTS_PER_PROVIDER;
const COLLATORS = new Map<Language, Intl.Collator>();

function collatorFor(language: Language): Intl.Collator {
  let collator = COLLATORS.get(language);
  if (!collator) {
    collator = new Intl.Collator(FORMAT_LOCALE[ language ], { sensitivity: 'base', numeric: true });
    COLLATORS.set(language, collator);
  }
  return collator;
}

async function sortByDecryptedField(
  where: Prisma.PatientWhereInput,
  field: EncryptedSortField,
  order: 'asc' | 'desc',
  skip: number,
  take: number,
  language: Language,
): Promise<{ data: Patient[]; total: number } | null> {
  const collator = collatorFor(language);
  const keys = await prisma.patient.findMany({
    where,
    select: { id: true, name: true, lastName: true, email: true },
    take: IN_MEMORY_SORT_CAP + 1,
  });
  if (keys.length > IN_MEMORY_SORT_CAP) {
    logger.warn({ count: keys.length, field }, 'Too many patients to sort by an encrypted field; using createdAt');
    return null;
  }

  const sortKey = (p: { name: string; lastName: string; email: string | null }): string[] =>
    field === 'name' ? [ p.name, p.lastName ] : field === 'lastName' ? [ p.lastName, p.name ] : [ p.email ?? '' ];
  const direction = order === 'asc' ? 1 : -1;
  keys.sort((a, b) => {
    const ka = sortKey(a);
    const kb = sortKey(b);

    if (field === 'email' && !a.email !== !b.email) return a.email ? -1 : 1;
    for (let i = 0; i < ka.length; i++) {
      const c = collator.compare(ka[ i ]!, kb[ i ]!);
      if (c !== 0) return c * direction;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const pageIds = keys.slice(skip, skip + take).map((k) => k.id);
  const rows = await prisma.patient.findMany({ where: { id: { in: pageIds } } });
  const byId = new Map(rows.map((r) => [ r.id, r ]));
  return { data: pageIds.map((id) => byId.get(id)).filter((r): r is Patient => !!r), total: keys.length };
}

export interface CreatePatientOptions {
  source?: RecordSource;
}

export const patientRepository = {
  async create(dto: CreatePatientDto, userId: string, tx?: TransactionClient, opts: CreatePatientOptions = {}): Promise<Patient> {
    if (dto.appointmentTypeId) await requireOwnAppointmentType(tx ?? prisma, dto.appointmentTypeId, userId);
    try {
      return await (tx ?? prisma).patient.create({
        data: {
          ...(opts.source && { source: opts.source }),
          name: dto.name,
          lastName: dto.lastName,
          whatsappNumber: dto.whatsappNumber ?? null,
          smsNumber: dto.smsNumber ?? null,
          email: dto.email ? normalizeEmail(dto.email) : null,
          reminderChannel: dto.reminderChannel ?? Channel.WHATSAPP,
          notes: dto.notes ?? null,
          status: dto.status,
          appointmentTypeId: dto.appointmentTypeId ?? null,
          patientTypeId: dto.patientTypeId,
          userId,
        },
      });
    } catch (err) {
      if (isPrismaUniqueConstraintError(err) && dto.email) {
        logger.warn({ maskedEmail: maskEmail(dto.email), operation: 'create' }, 'Patient email conflict');
        throw new PatientEmailConflictError();
      }
      throw err;
    }
  },

  async countActive(userId: string, tx?: TransactionClient): Promise<number> {
    return (tx ?? prisma).patient.count({ where: { userId, isDeleted: false } });
  },

  async getStats(userId: string, query?: PatientStatsQuery): Promise<{ total: number; byStatus: Record<string, number> }> {
    const includeDeleted = query?.includeDeleted ?? false;
    const counts = await prisma.patient.groupBy({
      by: [ 'status' ],
      _count: { _all: true },
      where: { userId, ...(includeDeleted ? {} : { isDeleted: false }) },
    });

    const byStatus: Record<string, number> = {};
    let total = 0;
    for (const row of counts) {
      if (!row.status) continue;
      byStatus[ row.status ] = row._count._all;
      total += row._count._all;
    }

    return { total, byStatus };
  },

  async findByEmail(email: string, userId: string): Promise<Patient | null> {
    const hash = emailHash(email);
    if (!hash) return null;
    return prisma.patient.findFirst({
      where: { userId, isDeleted: false, emailHash: hash },
    });
  },

  async findPortalMatch(userId: string, hash: string, tx?: TransactionClient) {
    const rows = await (tx ?? prisma).patient.findMany({
      where: { userId, emailHash: hash },
      select: { id: true, status: true, portalAccessEnabled: true, isDeleted: true },
    });
    return {
      active: rows.find((r) => !r.isDeleted) ?? null,
      hasDeleted: rows.some((r) => r.isDeleted),
      /** A deleted record whose portal access was revoked first: the email stays blocked, never reviewable. */
      deletedRevoked: rows.some((r) => r.isDeleted && !r.portalAccessEnabled),
    };
  },

  async findPhoneMatches(userId: string, hash: string, tx?: TransactionClient) {
    return (tx ?? prisma).patient.findMany({
      where: { userId, OR: [ { whatsappHash: hash }, { smsHash: hash } ] },
      select: {
        id: true, status: true, portalAccessEnabled: true, isDeleted: true, whatsappHash: true, smsHash: true, whatsappUnverified: true,
      },
    });
  },

  async findById(id: string, userId: string, tx?: TransactionClient): Promise<Patient> {
    const patient = await (tx ?? prisma).patient.findFirst({ where: { id, userId } });
    if (!patient) throw new PatientNotFoundError(id);
    return patient;
  },

  async findByIdWithRelations(
    id: string,
    userId: string,
    opts?: { take?: number },
  ): Promise<PatientWithRelations> {
    const take = opts?.take ?? 10;
    const patient = await prisma.patient.findFirst({
      where: { id, userId },
      include: {
        appointments: { take, orderBy: { startAt: 'desc' } },
        reminders: { take, orderBy: { sendAt: 'desc' } },
        medicalRecord: { select: { id: true } },
        appointmentType: { select: { id: true, name: true, defaultPrice: true, userId: true } },
        patientType: { select: { id: true, name: true } },
      },
    });
    if (!patient) throw new PatientNotFoundError(id);
    // Rows written before the ownership check may reference another provider's type.
    const { appointmentType, ...rest } = patient;
    const ownType = appointmentType?.userId === userId
      ? { id: appointmentType.id, name: appointmentType.name, defaultPrice: appointmentType.defaultPrice }
      : null;
    return { ...rest, appointmentType: ownType };
  },

  async findMany(query: ListPatientsQuery, userId: string): Promise<Paginated<Patient>> {
    const { status, search, page, pageSize, orderBy, order, includeDeleted } = query;
    const skip = (page - 1) * pageSize;
    const searchWhere = search ? patientSearchWhere(search) ?? MATCH_NOTHING : undefined;

    const where: Prisma.PatientWhereInput = {
      userId,
      ...(includeDeleted ? {} : { isDeleted: false }),
      ...(status && {
        status: Array.isArray(status) ? { in: status } : status
      }),
      ...(searchWhere && { AND: [ searchWhere ] }),
    };

    if (ENCRYPTED_SORT_FIELDS.has(orderBy)) {
      const sorted = await sortByDecryptedField(where, orderBy as EncryptedSortField, order, skip, pageSize, await loadUserLanguage(userId));
      if (sorted) return buildPaginatedResult(sorted.data, sorted.total, page, pageSize);
    }

    return paginate(
      prisma.patient.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: ENCRYPTED_SORT_FIELDS.has(orderBy) ? { createdAt: 'desc' } : { [ orderBy ]: order },
      }),
      prisma.patient.count({ where }),
      page,
      pageSize,
    );
  },

  async update(
    id: string,
    dto: UpdatePatientDto,
    userId: string,
    tx?: TransactionClient,
    extra: Pick<Prisma.PatientUpdateInput, 'whatsappUnverified'> = {},
  ): Promise<Patient> {
    const existing = await patientRepository.findById(id, userId, tx);
    // Only a new value is checked: a type the provider deleted later stays on the patient through other edits.
    if (dto.appointmentTypeId && dto.appointmentTypeId !== existing.appointmentTypeId) {
      await requireOwnAppointmentType(tx ?? prisma, dto.appointmentTypeId, userId);
    }

    try {
      const data = buildUpdateData(
        dto,
        [ 'name', 'lastName', 'whatsappNumber', 'smsNumber', 'email', 'reminderChannel', 'notes', 'status', 'appointmentTypeId', 'patientTypeId' ],
        {
          whatsappNumber: (v: string | null) => v || null,
          smsNumber: (v: string | null) => v || null,
          email: (v: string | null) => (v ? normalizeEmail(v) : null) || null,
          notes: (v: string | null) => v || null,
          appointmentTypeId: (v: string | null) => v || null,
        },
      );

      return await (tx ?? prisma).patient.update({
        where: { id },
        data: { ...data, ...extra },
      });
    } catch (err) {
      if (isPrismaUniqueConstraintError(err)) {
        logger.warn({ maskedEmail: dto.email ? maskEmail(dto.email) : undefined, operation: 'update', patientId: id }, 'Patient email conflict');
        throw new PatientEmailConflictError();
      }
      throw err;
    }
  },

  async delete(id: string, userId: string, tx?: TransactionClient): Promise<Patient> {
    await patientRepository.findById(id, userId, tx);
    return softDelete((tx ?? prisma).patient, id, userId) as Promise<Patient>;
  },

  async restore(id: string, userId: string, tx?: TransactionClient): Promise<Patient> {
    await patientRepository.findById(id, userId, tx);
    try {
      return await restore((tx ?? prisma).patient, id, userId) as Patient;
    } catch (err) {
      if (isPrismaUniqueConstraintError(err)) {
        logger.warn({ operation: 'restore', patientId: id }, 'Patient email conflict');
        throw new PatientEmailConflictError();
      }
      throw err;
    }
  },
};
