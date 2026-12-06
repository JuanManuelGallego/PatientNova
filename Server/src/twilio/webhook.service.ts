import { AppointmentStatus, CancelledBy, Channel, ReminderStatus, type Reminder } from '../../generated/prisma/client.ts';
import { sendSms, sendWhatsApp, sendWhatsAppFreeForm } from './client.js';
import { sendEmail } from '../brevo/email-client.js';
import { prisma, type TransactionClient } from '../utils/prisma/prisma-client.js';
import { withProviderLock } from '../utils/prisma/provider-lock.js';
import { logger, maskPhone } from '../utils/api/logger.js';
import type { SendWhatsAppRequest } from './types';
import { whatsappTemplates } from './whatsapp-templates.js';
import { formatDayMonth, formatTime } from '../i18n/format.js';
import { DEFAULT_LANGUAGE, type Language } from '../i18n/languages.js';
import { messages } from '../i18n/messages.js';
import { loadUserLanguage } from '../users/user-language.js';
import type { SendSmsRequest } from './types';
import { logAudit } from '../audit-log/audit-log.utils.js';
import { EntityType, ActionType, ActionSource } from '../../generated/prisma/enums.ts';
import { contactHash } from '../utils/encryption/blind-index.js';
import { bookingSettingsService, bookingUrl } from '../booking-settings/booking-settings.service.js';
import { providerDisplayName } from '../public-booking/public-booking.service.js';

interface WebhookPayload {
    from?: string;
    buttonPayload?: string;
    body?: string;
    repliedToSid?: string | undefined;
}

const PATIENT_MODIFIABLE_STATUSES: ReadonlySet<AppointmentStatus> = new Set([
    AppointmentStatus.SCHEDULED,
    AppointmentStatus.CONFIRMED,
]);

/** Replies go out in the provider's language; before the reminder is known, in the default one. */
async function replyLanguage(userId: string): Promise<Language> {
    try {
        return await loadUserLanguage(userId);
    } catch (err) {
        logger.error({ err, userId }, 'Could not read the provider language for a WhatsApp reply');
        return DEFAULT_LANGUAGE;
    }
}

interface ProcessResult {
    success: boolean;
    message?: string | undefined;
}

interface AppointmentNotificationVars {
    userDisplayName: string;
    patientName: string;
    statusText: string;
    appointmentDate: string;
    appointmentTime: string;
}

export class TwilioWebhookService {
    /**
     * Normalize WhatsApp number by stripping "whatsapp:" prefix
     */
    normalizePhoneNumber(from: string): string {
        return from.replace(/^whatsapp:/i, '').trim();
    }

    /**
     * Validate and normalize webhook payload
     */
    validateWebhookPayload(payload: WebhookPayload): { isValid: boolean; phoneNumber?: string; buttonPayload?: string; error?: string } {
        const from = payload.from ?? '';

        if (!from) {
            logger.warn('Received Twilio webhook with missing "From" field');
            return { isValid: false, error: 'Missing "From" field' };
        }

        const phoneNumber = this.normalizePhoneNumber(from);
        const buttonPayload = (payload.buttonPayload ?? '').toString().toLowerCase().trim();

        if (!phoneNumber || !buttonPayload) {
            logger.warn({ phoneLast4: maskPhone(from), buttonPayload }, 'Received Twilio webhook with missing phone number or button payload');
            return { isValid: false, error: 'Missing phone number or button payload' };
        }

        return { isValid: true, phoneNumber, buttonPayload };
    }

    /**
     * Determine user intent from button payload
     */
    determineUserIntent(buttonPayload: string): { intent: 'confirm' | 'cancel' | null } {
        const isConfirm = buttonPayload.includes('confirm');
        const isCancel = buttonPayload.includes('cancel');

        if (!isConfirm && !isCancel) {
            logger.warn({ buttonPayload }, 'Unrecognised ButtonPayload — ignoring webhook');
            return { intent: null };
        }

        return { intent: isConfirm ? 'confirm' : 'cancel' };
    }

    /**
     * Find the sent reminder whose WhatsApp message the patient answered.
     * Every provider sends from one platform number, so the phone alone cannot tell which
     * reminder a reply is for: only the replied-to message SID binds it, and without one nothing matches.
     */
    async findActiveReminder(phoneNumber: string, repliedToSid: string | undefined): Promise<(Reminder) | null> {
        // A null hash would match reminders not yet backfilled (`toHash IS NULL`).
        const toHash = contactHash(phoneNumber);
        const reminder = toHash && repliedToSid ? await prisma.reminder.findFirst({
            where: {
                messageId: repliedToSid,
                toHash,
                channel: Channel.WHATSAPP,
                status: { in: [ ReminderStatus.QUEUED, ReminderStatus.SENT ] },
                isDeleted: false,
                appointmentId: { not: null },
            },
            include: { appointment: true },
        }) : null;

        if (!reminder) {
            logger.warn(
                { phoneLast4: maskPhone(phoneNumber), hasRepliedToSid: Boolean(repliedToSid) },
                'No sent appointment reminder matches the replied-to message — ignoring webhook',
            );
        }

        return reminder;
    }

    private async applyPatientReply(reminder: Reminder, intent: 'confirm' | 'cancel'): Promise<boolean> {
        return prisma.$transaction(async (tx: TransactionClient) => {
            await withProviderLock(tx, reminder.userId);
            const appt = await tx.appointment.findFirst({
                where: { id: reminder.appointmentId!, userId: reminder.userId, isDeleted: false },
                select: { status: true, startAt: true },
            });
            if (!appt || !PATIENT_MODIFIABLE_STATUSES.has(appt.status) || appt.startAt.getTime() <= Date.now()) {
                logger.info(
                    { appointmentId: reminder.appointmentId, status: appt?.status ?? null, intent },
                    'WhatsApp quick-reply ignored: appointment no longer modifiable',
                );
                return false;
            }

            const now = new Date();
            const data = intent === 'confirm'
                ? { status: AppointmentStatus.CONFIRMED, confirmedAt: now }
                : { status: AppointmentStatus.CANCELLED, cancelledAt: now, cancelledBy: CancelledBy.PATIENT, paid: false };
            await tx.appointment.update({ where: { id: reminder.appointmentId! }, data });

            await logAudit({
                entityType: EntityType.APPOINTMENT,
                entityId: reminder.appointmentId!,
                userId: reminder.userId,
                actionType: ActionType.UPDATE,
                source: ActionSource.JOB,
                description: intent === 'confirm'
                    ? 'Cita confirmada via respuesta rápida de WhatsApp'
                    : 'Cita cancelada via respuesta rápida de WhatsApp',
                affectedFields: intent === 'confirm' ? [ 'status' ] : [ 'status', 'paid', 'cancelledBy' ],
                fieldsBefore: { status: appt.status },
                fieldsAfter: intent === 'confirm'
                    ? { status: AppointmentStatus.CONFIRMED }
                    : { status: AppointmentStatus.CANCELLED, paid: false, cancelledBy: CancelledBy.PATIENT },
                tx,
                required: true,
            });
            return true;
        }, { timeout: 10000 });
    }

    async confirmAppointment(reminder: Reminder, phoneNumber: string): Promise<boolean> {
        if (!(await this.applyPatientReply(reminder, 'confirm'))) return false;

        logger.info(
            { appointmentId: reminder.appointmentId, reminderId: reminder.id },
            'Appointment confirmed via WhatsApp quick-reply',
        );

        try {
            await sendWhatsAppFreeForm(phoneNumber, messages(await replyLanguage(reminder.userId)).replies.confirmed);
        } catch (err) {
            logger.error({ err, appointmentId: reminder.appointmentId }, 'Failed to send confirmation reply to patient');
        }
        return true;
    }

    private async buildCancellationReply(userId: string): Promise<string> {
        let replies = messages(DEFAULT_LANGUAGE).replies;
        try {
            const user = await prisma.user.findUnique({
                where: { id: userId },
                select: {
                    displayName: true, firstName: true, lastName: true, language: true,
                    bookingSlug: true, publicWhatsapp: true, publicPhone: true,
                },
            });
            if (!user) return replies.cancelledGeneric;
            replies = messages(user.language).replies;

            const provider = providerDisplayName(user);
            if (!provider) return replies.cancelledGeneric;

            const url = bookingUrl(user.bookingSlug);
            if (url && await bookingSettingsService.isBookingLive(userId)) {
                return replies.cancelledBookAgain(provider, url);
            }

            const whatsappDigits = user.publicWhatsapp?.replace(/\D/g, '');
            const contact = whatsappDigits ? `https://wa.me/${whatsappDigits}` : user.publicPhone?.trim();
            if (contact) {
                return replies.cancelledContact(provider, contact);
            }
        } catch (err) {
            logger.error({ err, userId }, 'Failed to build rebooking reply after WhatsApp cancellation');
        }
        return replies.cancelledGeneric;
    }

    /**
     * Cancel an upcoming appointment. Returns false when it can no longer be modified.
     */
    async cancelAppointment(reminder: Reminder, phoneNumber: string): Promise<boolean> {
        if (!(await this.applyPatientReply(reminder, 'cancel'))) return false;

        logger.info(
            { appointmentId: reminder.appointmentId, reminderId: reminder.id },
            'Appointment cancelled via WhatsApp quick-reply',
        );

        try {
            await sendWhatsAppFreeForm(phoneNumber, await this.buildCancellationReply(reminder.userId));
        } catch (err) {
            logger.error({ err, appointmentId: reminder.appointmentId }, 'Failed to send cancellation reply to patient');
        }
        return true;
    }

    /**
     * Notify user of appointment status update (confirmation or cancellation)
     */
    async notifyUserOfStatusUpdate(appointmentId: string, newStatus: AppointmentStatus): Promise<void> {
        try {
            // Fetch appointment with related patient and user in a single query
            const appointment = await prisma.appointment.findUnique({
                where: { id: appointmentId },
                include: {patient: true, user: true}
            });

            // Validate data exists and has required fields
            if (!appointment) {
                logger.warn({ appointmentId }, 'Could not find appointment with related patient and user');
                return;
            }

            const { patient, user } = appointment;

            if (!patient || !user) {
                logger.warn({ appointmentId }, 'Appointment missing required patient or user relation');
                return;
            }

            if (!user.reminderActive) {
                logger.info({ userId: user.id }, 'User does not have a notifications enabled');
                return;
            }

            // Format appointment date and time
            const { language } = user;
            const notificationVars = this.buildNotificationVariables(
                language,
                appointment.startAt,
                user.timezone,
                user.displayName,
                patient.name,
                patient.lastName,
                newStatus,
            );

            if (user.reminderChannel === Channel.WHATSAPP) {
                if (!user.whatsappNumber) {
                    logger.warn({ userId: user.id }, 'User does not have a WhatsApp number on file');
                    return;
                }

                // Send notification
                const sendWhatsAppRequest: SendWhatsAppRequest = {
                    to: user.whatsappNumber,
                    contentSid: whatsappTemplates(language).appointmentStatusUpdateSid,
                    contentVariables: {
                        "1": notificationVars.userDisplayName,
                        "2": notificationVars.patientName,
                        "3": notificationVars.statusText,
                        "4": notificationVars.appointmentDate,
                        "5": notificationVars.appointmentTime,
                    },
                };
                await sendWhatsApp(sendWhatsAppRequest);
            }
            else if (user.reminderChannel === Channel.SMS) {
                if (!user.phoneNumber) {
                    logger.warn({ userId: user.id }, 'User does not have a phone number on file');
                    return;
                }

                const sendSmsRequest: SendSmsRequest = {
                    to: user.phoneNumber,
                    body: this.buildStatusUpdateText(language, notificationVars),
                }

                await sendSms(sendSmsRequest);
            }
            else if (user.reminderChannel === Channel.EMAIL) {
                await sendEmail({
                    to: user.email,
                    subject: messages(language).statusUpdate.subject(notificationVars.statusText, notificationVars.patientName),
                    language,
                    body: this.buildStatusUpdateText(language, notificationVars),
                });
            }

            logger.info(
                { appointmentId, userId: user.id, status: newStatus },
                'Appointment status update notification sent',
            );
        } catch (err) {
            logger.error({ err, appointmentId }, 'Failed to send appointment status update notification');
            throw err;
        }
    }

    private buildStatusUpdateText(language: Language, vars: AppointmentNotificationVars): string {
        return messages(language).statusUpdate.body(
            vars.userDisplayName, vars.patientName, vars.statusText, vars.appointmentDate, vars.appointmentTime,
        );
    }

    /**
     * Build notification variables with formatted date and status text
     */
    private buildNotificationVariables(
        language: Language,
        startAt: Date,
        timezone: string,
        userDisplayName: string | null,
        patientName: string,
        patientLastName: string | null,
        newStatus: AppointmentStatus,
    ): AppointmentNotificationVars {
        const appointmentDate = new Date(startAt);

        const m = messages(language).statusUpdate;
        const fecha = formatDayMonth(language, appointmentDate, timezone);
        const hora = formatTime(language, appointmentDate, timezone);

        const statusText = newStatus === AppointmentStatus.CONFIRMED ? m.confirmed : m.cancelled;

        return {
            userDisplayName: userDisplayName || m.userFallback,
            patientName: `${patientName} ${patientLastName || ''}`.trim(),
            statusText,
            appointmentDate: fecha,
            appointmentTime: hora,
        };
    }

    async sendErrorMessage(phoneNumber: string, language: Language = DEFAULT_LANGUAGE): Promise<void> {
        try {
            await sendWhatsAppFreeForm(phoneNumber, messages(language).replies.notUnderstood);
        } catch (err) {
            logger.error({ err, phoneLast4: maskPhone(phoneNumber) }, 'Failed to send error reply to patient');
        }
    }

    /**
     * Process a WhatsApp quick-reply webhook
     */
    async processWhatsAppReply(payload: WebhookPayload): Promise<ProcessResult> {
        // Validate payload
        const validation = this.validateWebhookPayload(payload);
        const phoneNumber = validation.phoneNumber;
        if (!validation.isValid) {
            if (phoneNumber) {
                await this.sendErrorMessage(phoneNumber);
            }
            return { success: false, message: validation.error };
        }

        // Determine intent
        const { intent } = this.determineUserIntent(validation.buttonPayload!);
        if (!intent) {
            await this.sendErrorMessage(phoneNumber!);

            return { success: false, message: 'Unknown intent' };
        }

        // Find active reminder
        const reminder = await this.findActiveReminder(phoneNumber!, payload.repliedToSid);
        if (!reminder) {
            await this.sendErrorMessage(phoneNumber!);
            return { success: false, message: 'No active reminder found' };
        }

        const language = await replyLanguage(reminder.userId);

        // Process based on intent
        let applied: boolean;
        try {
            applied = intent === 'confirm'
                ? await this.confirmAppointment(reminder, phoneNumber!)
                : await this.cancelAppointment(reminder, phoneNumber!);
        } catch (err) {
            logger.error({ err }, 'Error processing WhatsApp quick-reply');
            await this.sendErrorMessage(phoneNumber!, language);
            return { success: false, message: 'Internal error' };
        }

        if (!applied) {
            try {
                await sendWhatsAppFreeForm(phoneNumber!, messages(language).replies.notModifiable);
            } catch (err) {
                logger.error({ err, appointmentId: reminder.appointmentId }, 'Failed to send not-modifiable reply to patient');
            }
            return { success: false, message: 'Appointment not modifiable' };
        }

        // Notify user of status update — failure here should not error-message the patient
        // since the appointment action already succeeded
        try {
            const status = intent === 'confirm' ? AppointmentStatus.CONFIRMED : AppointmentStatus.CANCELLED;
            await this.notifyUserOfStatusUpdate(reminder.appointmentId!, status);
        } catch (err) {
            logger.error({ err, appointmentId: reminder.appointmentId }, 'Failed to notify user of appointment status update');
        }

        return { success: true };
    }
}

export const twilioWebhookService = new TwilioWebhookService();
