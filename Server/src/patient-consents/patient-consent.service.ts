import { ActionType, ConsentKind, EntityType } from '../../generated/prisma/enums.js';
import type { TransactionClient } from '../utils/prisma/prisma-client.js';
import { logAudit } from '../audit-log/audit-log.utils.js';
import type { Language } from '../i18n/languages.js';
import { patientConsentRepository } from './patient-consent.repository.js';

export interface ConsentRequestMeta {
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
}

/** What the patient was shown: the language picks which of the version's texts they accepted. */
export interface ConsentEvidence extends ConsentRequestMeta {
  language: Language;
}

export async function ensureCurrentConsent(
  tx: TransactionClient,
  patient: { patientId: string; userId: string },
  policyVersion: string,
  evidence: ConsentEvidence,
  /** When the patient accepted; defaults to now. Approval passes the time stored on the booking request. */
  acceptedAt: Date = new Date(),
) {
  const kind = ConsentKind.DATA_PROCESSING;
  const created = await patientConsentRepository.insertIfAbsent(tx, {
    patientId: patient.patientId,
    userId: patient.userId,
    kind,
    policyVersion,
    acceptedAt,
    ipAddress: evidence.ipAddress?.slice(0, 64) ?? null,
    userAgent: evidence.userAgent?.slice(0, 512) ?? null,
    language: evidence.language,
  });
  const consent = await patientConsentRepository.findActive(patient.patientId, kind, policyVersion, tx);
  if (!consent) throw new Error('Active patient consent missing after insert');

  if (created) {
    await logAudit({
      entityType: EntityType.PATIENT_CONSENT,
      entityId: consent.id,
      userId: patient.userId,
      actionType: ActionType.CREATE,
      message: { key: 'consentAccepted', params: { policy: policyVersion } },
      affectedFields: [ 'kind', 'policyVersion', 'language', 'acceptedAt', 'patientId' ],
      fieldsAfter: {
        kind: consent.kind,
        policyVersion: consent.policyVersion,
        language: consent.language,
        acceptedAt: consent.acceptedAt,
        patientId: consent.patientId,
      },
      tx,
      required: true,
    });
  }
  return { consent, created };
}

export async function hasCurrentConsent(patientId: string, policyVersion: string, tx?: TransactionClient): Promise<boolean> {
  return (await patientConsentRepository.findActive(patientId, ConsentKind.DATA_PROCESSING, policyVersion, tx)) !== null;
}
