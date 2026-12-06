import { Channel } from "../../generated/prisma/client.ts";
import { sendSms, sendWhatsApp } from "../twilio/client.js";
import { sendEmail } from "../brevo/email-client.js";
import type { EmailAttachment, NotificationResult } from "../twilio/types.ts";
import { logger } from "../utils/api/logger.ts";
import type { Language } from "../i18n/languages.ts";

export interface DispatchOpts {
  to: string;
  body?: string | null;
  subject?: string | null;
  /** EMAIL only, see `SendEmailRequest.providerName`. */
  providerName?: string;
  /** EMAIL only. */
  attachments?: EmailAttachment[];
  /** EMAIL only, see `SendEmailRequest.language`. */
  language?: Language;
  contentSid?: string | null;
  contentVariables?: Record<string, string> | undefined
};

export async function dispatchMessage(channel: Channel, opts: DispatchOpts): Promise<NotificationResult> {
  switch (channel) {
    case Channel.WHATSAPP:
      return sendWhatsApp({
        to: opts.to,
        contentSid: opts.contentSid!,
        ...(opts.contentVariables && { contentVariables: opts.contentVariables }),
      });

    case Channel.SMS:
      return sendSms({ to: opts.to, body: opts.body! });

    case Channel.EMAIL:
      return sendEmail({
        to: opts.to, body: opts.body!, subject: opts.subject ?? null, providerName: opts.providerName, attachments: opts.attachments, language: opts.language,
      });

    default:
      logger.warn({ channel }, 'Unsupported dispatch channel');
      return { success: false, error: `Unsupported channel: ${channel}`, messageSid: "N/A", channel: channel, to: opts.to, sentAt: new Date().toISOString() };
  }
}
