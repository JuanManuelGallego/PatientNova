import type { Channel } from '../../generated/prisma/enums.js';
import { prisma } from '../utils/prisma/prisma-client.js';
import { portalSecret } from '../auth/tokens.js';
import { createCsrfToken } from '../utils/security/csrf.js';
import { runInAuditContext } from '../audit-log/audit-log-context.js';
import { portalPatientAuditContext } from '../audit-log/audit-actors.js';
import { bookingSettingsRepository } from '../booking-settings/booking-settings.repository.js';
import { bookingSettingsService } from '../booking-settings/booking-settings.service.js';
import { ensureCurrentConsent, hasCurrentConsent, type ConsentRequestMeta } from '../patient-consents/patient-consent.service.js';
import { resolvePortalPatient, type PortalPatientResolution } from './patient-resolution.js';
import { PRIVACY_POLICY_VERSION } from './privacy-policy.js';
import { loadUserLanguage } from '../users/user-language.js';
import { sessionContactView } from './portal-contact.js';
import type { PortalSessionContext } from './portal-session.middleware.js';

export interface PortalSessionView {
  contact: string;
  contactChannel: Channel;
  expiresAt: string;
  csrfToken: string;
  providerSlug: string;
  consentRequired: boolean;
  bookingOpen: boolean;
}

export async function isConsentRequired(resolution: PortalPatientResolution): Promise<boolean> {
  return resolution.kind !== 'patient'
    || !(await hasCurrentConsent(resolution.patientId, PRIVACY_POLICY_VERSION));
}

export const portalSessionService = {
  async getSession(session: PortalSessionContext): Promise<PortalSessionView> {
    const [ state, resolution, bookingOpen ] = await Promise.all([
      bookingSettingsRepository.getBookingState(session.userId),
      resolvePortalPatient(session),
      bookingSettingsService.isBookingLive(session.userId),
    ]);
    const consentRequired = await isConsentRequired(resolution);
    return {
      ...sessionContactView(session.contact),
      expiresAt: session.expiresAt.toISOString(),
      csrfToken: createCsrfToken(session.sid, portalSecret()),
      providerSlug: state?.bookingSlug ?? '',
      consentRequired,
      bookingOpen,
    };
  },

  async acceptConsent(session: PortalSessionContext, meta: ConsentRequestMeta): Promise<void> {
    const auditContext = portalPatientAuditContext({
      userId: session.userId,
      contact: session.contact,
      ipAddress: meta.ipAddress,
    });
    await runInAuditContext(auditContext, () => prisma.$transaction(async (tx) => {
      const resolution = await resolvePortalPatient(session, tx);
      if (resolution.kind !== 'patient') return;
      const language = await loadUserLanguage(session.userId, tx);
      await ensureCurrentConsent(tx, { patientId: resolution.patientId, userId: session.userId }, PRIVACY_POLICY_VERSION, { ...meta, language });
    }));
  },
};
