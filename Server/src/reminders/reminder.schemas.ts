import { z } from 'zod';
import { Channel, ReminderMode, ReminderStatus } from '../../generated/prisma/client.ts';
import { includeDeletedQuery } from '../utils/validation/schemas.js';
import { e164Regex, emailRegex } from '../utils/validation/middleware.ts';

const futureDate = z.coerce.date().min(new Date(), {
  message: "Event datetime must be in the future",
})

const contentVariablesSchema = z
  .record(z.string(), z.string())
  .optional();

export const createReminderSchema = z
  .object({
    channel: z.enum(Channel),
    to: z.string().min(1).max(255),
    sendMode: z.enum(ReminderMode),
    contentSid: z.string().optional(),
    contentVariables: contentVariablesSchema,
    sendAt: futureDate,
    patientId: z.uuid(),
    appointmentId: z.uuid().optional(),
    body: z.string().max(1000).optional(),
    subject: z.string().max(255).optional(),
  })
  .refine(
    (d) => d.sendMode === ReminderMode.IMMEDIATE || !!d.sendAt,
    { message: 'sendAt is required when sendMode is SCHEDULED', path: [ 'sendAt' ] }
  )
  .superRefine((d, ctx) => {
    // Recipient format depends on the channel: email address for EMAIL, E.164 phone otherwise.
    if (d.channel === Channel.EMAIL) {
      if (!emailRegex.test(d.to)) {
        ctx.addIssue({ code: 'custom', message: 'Must be a valid email address', path: [ 'to' ] });
      }
    } else if (!e164Regex.test(d.to)) {
      ctx.addIssue({ code: 'custom', message: 'Must be E.164 format, e.g. +15551234567', path: [ 'to' ] });
    }
  });

export const updateReminderSchema = z
  .object({
    channel: z.enum(Channel).optional(),
    contentVariables: contentVariablesSchema,
    contentSid: z.string().nullish().optional(),
    status: z.enum([ ReminderStatus.PENDING, ReminderStatus.CANCELLED ]).optional(),
    sendMode: z.enum(ReminderMode).optional(),
    sendAt: futureDate.optional(),
    body: z.string().max(1000).optional(),
    subject: z.string().max(255).optional(),
  })
  .refine(
    (d) => Object.keys(d).length > 0,
    { message: 'At least one field must be provided' }
  );

export const listRemindersSchema = z.object({
  status: z.union([
    z.enum(ReminderStatus),
    z.array(z.enum(ReminderStatus))
  ]).optional(),
  search: z.string().optional(),
  patientId: z.uuid().optional(),
  dateFrom: z.iso.datetime().optional(),
  dateTo: z.iso.datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  orderBy: z.enum([ 'sendAt', 'createdAt', 'status', 'updatedAt' ]).default('sendAt'),
  order: z.enum([ 'asc', 'desc' ]).default('desc'),
}).extend(includeDeletedQuery.shape);

export const reminderStatsSchema = z.object({
  patientId: z.uuid().optional(),
  dateFrom: z.iso.datetime().optional(),
  dateTo: z.iso.datetime().optional(),
}).extend(includeDeletedQuery.shape);

// Delivery state (status past PENDING, messageId, error) comes only from the send path, never from the
// provider API: a WhatsApp reply is bound to a reminder by its messageId.
type DeliveryState = {
  status?: ReminderStatus | undefined;
  messageId?: string | undefined;
  error?: string | undefined;
  errorCode?: string | null | undefined;
};
export type CreateReminderDto = z.infer<typeof createReminderSchema> & Omit<DeliveryState, 'error' | 'errorCode'>;
export type UpdateReminderDto = Omit<z.infer<typeof updateReminderSchema>, 'status'> & DeliveryState;
export type ListRemindersQuery = z.infer<typeof listRemindersSchema>;
export type ReminderStatsQuery = z.infer<typeof reminderStatsSchema>;
