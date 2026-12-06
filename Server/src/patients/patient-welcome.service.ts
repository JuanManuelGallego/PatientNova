import { ActionType, Channel, EntityType } from '../../generated/prisma/enums.ts';
import { logAudit } from '../audit-log/audit-log.utils.js';
import { consentDocumentUrl } from '../consent-documents/consent-document-url.js';
import { patientTypeRepository } from '../patient-types/patient-type.repository.js';
import { patientRouteSelect, resolvePatientRoute } from '../portal/patient-route.js';
import { sendNow, type ImmediateMessage } from '../twilio/send-now.js';
import { whatsappTemplates } from '../twilio/whatsapp-templates.js';
import { messages } from '../i18n/messages.js';
import { logger } from '../utils/api/logger.js';
import { PatientNotFoundError } from '../utils/errors/errors.js';
import { prisma } from '../utils/prisma/prisma-client.js';
import { WelcomeConsentMissingError, WelcomeNoContactError, WelcomeProviderDataMissingError } from './patient.errors.js';

function render(text: string, variables: Record<string, string>): string {
  return text.replace(/\{\{(\d+)\}\}/g, (match, key: string) => variables[ key ] ?? match);
}

export interface WelcomeResult {
  reminderId: string;
  channel: Channel;
  consentVersionId: string;
}

export async function sendPatientWelcome(userId: string, patientId: string): Promise<WelcomeResult> {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, userId, isDeleted: false },
    select: { ...patientRouteSelect, name: true, patientTypeId: true },
  });
  if (!patient) throw new PatientNotFoundError(patientId);

  const provider = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { displayName: true, firstName: true, lastName: true, language: true, bankName: true, accountNumber: true, nationalId: true, bankingKey: true },
  });
  const { displayName, bankName, accountNumber, nationalId, bankingKey } = provider;
  if (!displayName || !bankName || !accountNumber || !nationalId || !bankingKey) throw new WelcomeProviderDataMissingError();

  const version = await patientTypeRepository.currentVersion(patient.patientTypeId);
  if (!version) throw new WelcomeConsentMissingError();

  const route = resolvePatientRoute(patient);
  if (!route) throw new WelcomeNoContactError();

  const holder = [ provider.firstName, provider.lastName ].filter(Boolean).join(' ') || displayName;
  const variables: Record<string, string> = {
    '1': patient.name,
    '2': displayName,
    '3': bankName,
    '4': accountNumber,
    '5': holder,
    '6': nationalId,
    '7': bankingKey,
    '8': version.id,
  };
  const welcome = messages(provider.language).welcome;
  const text = () => render(welcome.text, { ...variables, '9': consentDocumentUrl(version) });
  const message: ImmediateMessage = route.channel === Channel.WHATSAPP
    ? { channel: Channel.WHATSAPP, to: route.to, contentSid: whatsappTemplates(provider.language).patientWelcomeSid, contentVariables: variables, patientId }
    : route.channel === Channel.EMAIL
      ? { channel: Channel.EMAIL, to: route.to, subject: welcome.subject, body: text(), patientId }
      : { channel: Channel.SMS, to: route.to, body: text(), patientId };

  const { reminderId } = await sendNow(message, userId);

  await logAudit({
    entityType: EntityType.CONSENT_DOCUMENT,
    entityId: version.id,
    userId,
    actionType: ActionType.SEND,
    description: `Formulario de consentimiento v${version.version} enviado en el mensaje de bienvenida`,
    affectedFields: [],
    fieldsAfter: { patientId, reminderId, patientTypeId: patient.patientTypeId, version: version.version, channel: route.channel },
  });
  logger.info({ userId, patientId, reminderId, consentVersion: version.version }, 'Welcome message sent');
  return { reminderId, channel: route.channel, consentVersionId: version.id };
}
