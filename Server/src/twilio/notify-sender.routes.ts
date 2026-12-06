import { Router, type Request, type Response } from 'express';

import { ok } from '../utils/api/api-utils.js';
import { sendSmsSchema, sendWhatsAppSchema, sendEmailSchema, bulkSendSchema } from '../utils/validation/middleware.js';
import { sendNow } from './send-now.js';
import { Channel, ReminderMode, ReminderStatus } from '../../generated/prisma/client.ts';
import { validateBody } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/api/async-handler.js';
import { patientService } from '../patients/patient.service.js';
import { logger } from '../utils/api/logger.js';
import { getBoss } from '../scheduler/pg-boss.js';
import { BULK_TEMPLATE_CONFIG } from './bulk-template-config.js';
import { loadUserLanguage } from '../users/user-language.js';
import { BULK_SEND_STAGGER_MS, BULK_SEND_CHUNK_SIZE } from '../utils/config/constants.js';
import { apiError } from '../utils/api/api-utils.js';
import { prisma } from '../utils/prisma/prisma-client.js';
import { logAudit } from '../audit-log/audit-log.utils.js';
import { EntityType, ActionType } from '../../generated/prisma/enums.ts';
import { sendReminderFailureAlert } from '../reminders/reminder-failure-alert.js';
import { NOT_ENQUEUED_CODE } from '../reminders/reminder-error-code.js';

export const notifyRouter = Router();

/**
 * Replaces {{N}} placeholders in an SMS/email body with per-patient values.
 * Unresolved placeholders are left as-is (surfaces as an obvious gap in the
 * final message instead of silently dropping content).
 */
function renderBody(body: string, contentVariables: Record<string, string>): string {
  return body.replace(/\{\{(\d+)\}\}/g, (match, key: string) => contentVariables[key] ?? match);
}

/**
 * POST /notify/whatsapp
 * Send an immediate WhatsApp message.
 */
notifyRouter.post(
  '/whatsapp',
  validateBody(sendWhatsAppSchema),
  asyncHandler(async (req: Request, res: Response) => {
    if (req.body.patientId) {
      await patientService.verifyOwnership(req.body.patientId, req.user!.id);
    }
    const { result } = await sendNow({ channel: Channel.WHATSAPP, ...req.body }, req.user!.id);
    ok(res, result, 201);
  })
);

/**
 * POST /notify/sms
 * Send an immediate SMS.
 */
notifyRouter.post(
  '/sms',
  validateBody(sendSmsSchema),
  asyncHandler(async (req: Request, res: Response) => {
    if (req.body.patientId) {
      await patientService.verifyOwnership(req.body.patientId, req.user!.id);
    }
    const { result } = await sendNow({ channel: Channel.SMS, ...req.body }, req.user!.id);
    ok(res, result, 201);
  })
);

/**
 * POST /notify/email
 * Send an immediate email (Brevo).
 */
notifyRouter.post(
  '/email',
  validateBody(sendEmailSchema),
  asyncHandler(async (req: Request, res: Response) => {
    if (req.body.patientId) {
      await patientService.verifyOwnership(req.body.patientId, req.user!.id);
    }
    const { result } = await sendNow({ channel: Channel.EMAIL, ...req.body }, req.user!.id);
    ok(res, result, 201);
  })
);

/**
 * POST /notify/bulk
 * Send bulk messages to multiple patients via pg-boss queue with throttling.
 */
notifyRouter.post(
  '/bulk',
  validateBody(bulkSendSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { templateKey, patientIds, sendMode, sendAt, sharedVariables, body, subject } = req.body;
    const userId = req.user!.id;

    const templateConfig = BULK_TEMPLATE_CONFIG[templateKey];
    if (!templateConfig) {
      apiError(res, `Template "${templateKey}" not found`, 400, { code: 'TEMPLATE_NOT_FOUND', params: { templateKey } });
      return;
    }
    if (!templateConfig.canBulkSend) {
      apiError(res, `Template "${templateKey}" is not enabled for bulk send`, 403, { code: 'TEMPLATE_NOT_BULK_SENDABLE', params: { templateKey } });
      return;
    }

    // Fail fast (503) before any writes when the scheduler is not running, so
    // we never leave reminders behind that can't be enqueued.
    let boss;
    try {
      boss = getBoss();
    } catch {
      logger.warn({ userId }, 'Bulk send refused — pg-boss not initialized');
      apiError(res, 'Scheduler is not enabled — bulk send cannot be enqueued', 503, { code: 'SCHEDULER_DISABLED' });
      return;
    }

    const contentSid = templateConfig.contentSid[ await loadUserLanguage(userId) ];

    // Resolve patients and build reminder DTOs before any writes
    type ReminderDto = {
      channel: Channel;
      contentSid: string | null;
      contentVariables: Record<string, string>;
      body?: string;
      subject?: string;
      sendMode: ReminderMode;
      patientId: string;
      sendAt: Date;
      status: ReminderStatus;
      to: string;
      patientName: string;
    };
    const reminderDtos: ReminderDto[] = [];
    const skippedPatientIds: string[] = [];

    // De-duplicate patient IDs (order-preserving) so a single request can
    // never create duplicate reminders for the same patient.
    const uniquePatientIds = [...new Set<string>(patientIds)];

    for (const patientId of uniquePatientIds) {
      let patient;
      try {
        patient = await patientService.findById(patientId, userId);
      } catch (e) {
        logger.warn({ patientId, error: e instanceof Error ? e.message : e }, 'Bulk send skipped — patient not found or not owned by user');
        skippedPatientIds.push(patientId);
        continue;
      }

      // Each patient is messaged on their own preferred channel.
      const channel = patient.reminderChannel;
      // SMS and EMAIL send a rendered body; WhatsApp sends a Content template.
      const usesBody = channel === Channel.SMS || channel === Channel.EMAIL;
      const isEmail = channel === Channel.EMAIL;

      const to = channel === Channel.SMS
        ? patient.smsNumber
        : channel === Channel.WHATSAPP
          ? patient.whatsappNumber
          : isEmail
            ? patient.email
            : null;

      if (!to) {
        logger.warn({ patientId, channel }, 'Bulk send skipped — patient has no contact for channel');
        skippedPatientIds.push(patientId);
        continue;
      }

      const patientName = `${patient.name} ${patient.lastName}`;
      // patient-specific variables win over shared variables
      const contentVariables: Record<string, string> = {
        ...(sharedVariables || {}),
        '1': patientName,
      };

      reminderDtos.push({
        channel,
        contentSid: usesBody ? null : contentSid,
        contentVariables,
        ...(usesBody ? { body: renderBody(body, contentVariables) } : {}),
        ...(isEmail && subject ? { subject: renderBody(subject, contentVariables) } : {}),
        sendMode,
        patientId,
        sendAt: sendMode === ReminderMode.SCHEDULED ? new Date(sendAt) : new Date(),
        status: ReminderStatus.PENDING,
        to,
        patientName,
      });
    }

    // Create all reminders in a single transaction, with a CREATE audit entry
    // per reminder (mirrors reminderService.create).
    const createdReminders = await prisma.$transaction(async (tx) => {
      const results: { id: string; sendAt: Date }[] = [];
      for (const dto of reminderDtos) {
        const reminder = await tx.reminder.create({
          data: {
            channel: dto.channel,
            contentSid: dto.contentSid,
            contentVariables: dto.contentVariables,
            body: dto.body ?? null,
            subject: dto.subject ?? null,
            sendMode: dto.sendMode,
            patientId: dto.patientId,
            userId,
            sendAt: dto.sendAt,
            status: dto.status,
            to: dto.to,
          },
          select: { id: true, sendAt: true },
        });
        await logAudit({
          entityType: EntityType.REMINDER,
          entityId: reminder.id,
          userId,
          actionType: ActionType.CREATE,
          message: { key: 'bulkReminderCreated', params: { patient: dto.patientName } },
          affectedFields: ['channel', 'contentSid', 'contentVariables', 'body', 'subject', 'sendMode', 'sendAt', 'to'],
          fieldsAfter: {
            channel: dto.channel,
            contentSid: dto.contentSid,
            contentVariables: dto.contentVariables,
            body: dto.body ?? null,
            subject: dto.subject ?? null,
            sendMode: dto.sendMode,
            sendAt: dto.sendAt.toISOString(),
            to: dto.to,
          },
          tx,
          required: true,
        });
        results.push({ id: reminder.id, sendAt: reminder.sendAt });
      }
      return results;
    });

    // Enqueue jobs in chunks, staggered from each reminder's own sendAt so
    // SCHEDULED sends fire at the requested time (not immediately).
    try {
      const chunks = Array.from(
        { length: Math.ceil(createdReminders.length / BULK_SEND_CHUNK_SIZE) },
        (_, i) => createdReminders.slice(i * BULK_SEND_CHUNK_SIZE, (i + 1) * BULK_SEND_CHUNK_SIZE),
      );
      for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
        const chunk = chunks[chunkIndex]!;
        const chunkStart = chunkIndex * BULK_SEND_CHUNK_SIZE;
        await Promise.all(
          chunk.map((r, i) => {
            const globalIndex = chunkStart + i;
            const startAfter = new Date(r.sendAt.getTime() + globalIndex * BULK_SEND_STAGGER_MS);
            return boss.send('bulk-send-message', { reminderId: r.id }, { startAfter });
          }),
        );
      }
    } catch (err) {
      // Never leave PENDING reminders without a queued job: mark them FAILED
      // so they surface in the UI instead of silently never sending.
      logger.error({
        userId,
        count: createdReminders.length,
        error: err instanceof Error ? err.message : err,
      }, 'Bulk send enqueue failed — marking created reminders FAILED');
      await prisma.reminder.updateMany({
        where: { id: { in: createdReminders.map((r) => r.id) } },
        data: { status: ReminderStatus.FAILED, error: 'Enqueue failed — message was not sent', errorCode: NOT_ENQUEUED_CODE },
      });
      await Promise.allSettled(createdReminders.map((reminder) => sendReminderFailureAlert(reminder.id)));
      throw err;
    }

    logger.info({ userId, templateKey, count: createdReminders.length, skipped: skippedPatientIds.length }, 'Bulk send job enqueued');

    ok(res, {
      totalCount: uniquePatientIds.length,
      queuedCount: createdReminders.length,
      skippedCount: skippedPatientIds.length,
      skippedPatientIds,
      templateKey,
    }, 201);
  })
);
