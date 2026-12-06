import { describe, expect, it } from 'vitest';
import { renderEmailHtml } from '../../../src/brevo/email-layout.js';
import { renderBookingConfirmationEmail } from '../../../src/brevo/email-templates.js';
import { AVAILABLE_LANGUAGES } from '../../../src/i18n/available-languages.js';
import { LANGUAGES } from '../../../src/i18n/languages.js';
import { renderPatientNotice } from '../../../src/portal/patient-notices.js';
import { splitSubjectLine } from '../../../src/twilio/email-subject.js';
import { WHATSAPP_TEMPLATES, whatsappTemplatesApproved } from '../../../src/twilio/whatsapp-templates.js';
import { updateUserSchema } from '../../../src/users/user.schemas.js';

const timed = { providerName: 'Dr. Lee', at: new Date('2027-01-20T15:00:00Z'), timezone: 'America/Toronto' };
const place = { locationName: 'Downtown office', address: '10 King St' };

describe('WhatsApp templates by language', () => {
  it('has approved Spanish SIDs, so Spanish is always selectable', () => {
    expect(whatsappTemplatesApproved('es')).toBe(true);
    expect(AVAILABLE_LANGUAGES).toContain('es');
  });

  it('keeps a language with placeholder SIDs unselectable', () => {
    for (const lang of LANGUAGES) {
      if (!whatsappTemplatesApproved(lang)) expect(AVAILABLE_LANGUAGES).not.toContain(lang);
    }
    const pending = LANGUAGES.filter((lang) => !AVAILABLE_LANGUAGES.includes(lang));
    for (const lang of pending) {
      expect(updateUserSchema.safeParse({ language: lang }).success).toBe(false);
    }
    expect(updateUserSchema.safeParse({ language: 'es' }).success).toBe(true);
  });

  it('picks the template set of the notice language', () => {
    const opts = renderPatientNotice('cancellation', { ...timed, language: 'fr', bookingUrl: 'https://app.test/book/lee' },
      { channel: 'WHATSAPP', to: '+15145550100' });
    expect(opts.contentSid).toBe(WHATSAPP_TEMPLATES.fr.patientPortal.cancelSid);
    expect(opts.contentVariables).toMatchObject({ '3': '10 h 00' });
  });
});

describe('patient notices by language', () => {
  it('writes English SMS and email with US formats', () => {
    const route = { channel: 'SMS', to: '+14165550100' } as const;
    const sms = renderPatientNotice('confirmation', { ...timed, ...place, language: 'en' }, route);
    expect(sms.body).toBe('Your appointment with Dr. Lee is confirmed: Wednesday, January 20, 2027, 10:00 AM - Location: Downtown office, 10 King St');

    const email = renderPatientNotice('confirmation', { ...timed, ...place, language: 'en' }, { channel: 'EMAIL', to: 'p@example.com' });
    expect(email.subject).toBe('Appointment confirmed with Dr. Lee');
    expect(email.body).toContain('Date and time: Wednesday, January 20, 2027, 10:00 AM');
    expect(email.language).toBe('en');
  });

  it('writes French labels with a space before the colon', () => {
    const { body } = renderBookingConfirmationEmail('fr', { providerName: 'Dre Roy', whenLocal: 'mercredi 20 janvier 2027, 10 h', ...place });
    expect(body).toContain('Date et heure : mercredi 20 janvier 2027, 10 h');
    expect(body).toContain('Lieu : Downtown office');
  });
});

describe('email layout by language', () => {
  it('puts French label lines in the details box and labels the button in French', () => {
    const html = renderEmailHtml({
      subject: 'Rendez-vous confirmé',
      body: 'Bonjour,\n\nDate et heure : mercredi 20 janvier\nLieu : Cabinet\n\nhttps://app.test/book/dre-roy',
      language: 'fr',
    });
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('data-block="details"');
    expect(html).toContain('>Date et heure</div>');
    expect(html).toContain('Voir les disponibilités');
    expect(html).toContain('Message envoyé par Patient Nova');
  });

  it('stays Spanish by default', () => {
    const html = renderEmailHtml({ subject: 'x', body: 'Hola' });
    expect(html).toContain('<html lang="es">');
    expect(html).toContain('Mensaje enviado a través de Patient Nova');
  });
});

describe('splitSubjectLine', () => {
  it.each([
    [ 'Asunto: Recordatorio de cita\n\nHola', 'Recordatorio de cita' ],
    [ 'Subject: Appointment reminder\n\nHello', 'Appointment reminder' ],
    [ 'Objet : Rappel de rendez-vous\n\nBonjour', 'Rappel de rendez-vous' ],
  ])('reads the header of %j', (text, subject) => {
    expect(splitSubjectLine(text).subject).toBe(subject);
  });
});
