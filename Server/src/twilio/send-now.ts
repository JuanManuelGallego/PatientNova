import { Channel, ReminderMode, ReminderStatus } from '../../generated/prisma/client.ts';
import { sendEmail } from '../brevo/email-client.js';
import { reminderService } from '../reminders/reminder.service.js';
import type { CreateReminderDto } from '../reminders/reminder.schemas.js';
import { sendReminderFailureAlert } from '../reminders/reminder-failure-alert.js';
import { logger, maskEmail, maskPhone } from '../utils/api/logger.js';
import { prisma } from '../utils/prisma/prisma-client.js';
import { providerDisplayName } from '../public-booking/public-booking.service.js';
import { consentAttachments } from '../consent-documents/consent-attachment.js';
import { sendSms, sendWhatsApp } from './client.js';
import { twilioErrorCode } from './twilio-errors.js';
import type { NotificationResult } from './types.js';

export type ImmediateMessage =
  | { channel: typeof Channel.WHATSAPP; to: string; contentSid: string; contentVariables?: Record<string, string>; patientId: string }
  | { channel: typeof Channel.SMS; to: string; body: string; patientId: string }
  | { channel: typeof Channel.EMAIL; to: string; body: string; subject?: string; patientId: string };

const CHANNELS: Record<Channel, { label: string; mask: (to: string) => string; viaTwilio: boolean }> = {
  [ Channel.WHATSAPP ]: { label: 'WhatsApp', mask: maskPhone, viaTwilio: true },
  [ Channel.SMS ]: { label: 'SMS', mask: maskPhone, viaTwilio: true },
  [ Channel.EMAIL ]: { label: 'Email', mask: maskEmail, viaTwilio: false },
};

class DeliveryError extends Error {
  constructor(message: string, readonly code: number | null | undefined) {
    super(message);
  }
}

function twilioCodeOf(err: unknown): number | undefined {
  return typeof err === 'object' && err !== null && 'code' in err ? (err as { code: number }).code : undefined;
}

async function deliver(message: ImmediateMessage, userId: string): Promise<NotificationResult> {
  switch (message.channel) {
    case Channel.WHATSAPP: return sendWhatsApp(message);
    case Channel.SMS: return sendSms(message);
    case Channel.EMAIL: {
      const provider = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { displayName: true, firstName: true, lastName: true, language: true } });
      const attachments = await consentAttachments(message.body, userId);
      return sendEmail({ ...message, providerName: providerDisplayName(provider), attachments, language: provider.language });
    }
  }
}

function reminderOf(message: ImmediateMessage): CreateReminderDto {
  const base = {
    sendMode: ReminderMode.IMMEDIATE,
    sendAt: new Date(),
    status: ReminderStatus.PENDING,
    to: message.to,
    patientId: message.patientId,
  };
  switch (message.channel) {
    case Channel.WHATSAPP:
      return { ...base, channel: message.channel, contentSid: message.contentSid, contentVariables: message.contentVariables };
    case Channel.SMS:
      return { ...base, channel: message.channel, body: message.body };
    case Channel.EMAIL:
      return { ...base, channel: message.channel, body: message.body, subject: message.subject };
  }
}

export async function sendNow(message: ImmediateMessage, userId: string): Promise<{ reminderId: string; result: NotificationResult }> {
  const channel = CHANNELS[ message.channel ];
  const reminder = await reminderService.create(reminderOf(message), userId, false);

  try {
    const result = await deliver(message, userId);
    if (!result.success) throw new DeliveryError(result.error ?? `${channel.label} send failed`, result.errorCode);
    await reminderService.update(reminder.id, { status: ReminderStatus.QUEUED, messageId: result.messageSid ?? undefined }, userId);
    return { reminderId: reminder.id, result };
  } catch (err) {
    logger.error(
      { reminderId: reminder.id, channel: message.channel, maskedTo: channel.mask(message.to), error: err instanceof Error ? err.message : err },
      `${channel.label} send failed`,
    );
    const error = err instanceof Error ? err.message : 'Unknown send error';
    const errorCode = channel.viaTwilio ? twilioErrorCode(twilioCodeOf(err)) : null;
    await reminderService.update(reminder.id, { status: ReminderStatus.FAILED, error, errorCode }, userId);
    await sendReminderFailureAlert(reminder.id);
    throw err;
  }
}
