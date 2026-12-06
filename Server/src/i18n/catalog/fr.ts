import type { Catalog } from './es.js';
import { auditFr, auditActorsFr } from './audit/fr.js';

export const fr: Catalog = {
  zoneUtc: 'heure UTC',
  zonePlace: (place: string) => `heure de ${place}`,
  zonePlaces: {
    'America/Bogota': 'Colombie',
    'America/Lima': 'Pérou',
    'America/Guayaquil': 'Équateur',
    'America/Caracas': 'Venezuela',
    'America/La_Paz': 'Bolivie',
    'America/Santiago': 'Chili',
    'America/Sao_Paulo': 'Brésil',
    'America/Argentina/Buenos_Aires': 'Argentine',
    'America/Mexico_City': 'Mexico',
    'America/New_York': 'New York',
    'America/Chicago': 'Chicago',
    'America/Denver': 'Denver',
    'America/Los_Angeles': 'Los Angeles',
    'Europe/Madrid': 'Espagne',
    'Europe/London': 'Londres',
  },

  place: {
    meetingLinkPending: 'Nous vous enverrons le lien sous peu',
    toBeConfirmed: 'À confirmer',
  },

  email: {
    defaultSubject: 'Rappel',
    footer: 'Message envoyé par Patient Nova',
    buttons: {
      confirm: 'Confirmer mon rendez-vous',
      download: 'Télécharger le document',
      appointments: 'Voir mes rendez-vous',
      slots: 'Voir les disponibilités',
      open: 'Ouvrir le lien',
    },
    detail: (label, value) => `${label} : ${value}`,
    hello: 'Bonjour,',
    labels: {
      when: 'Date et heure',
      newWhen: 'Nouvelle date et heure',
      previousWhen: 'Date précédente',
      place: 'Lieu',
      address: 'Adresse',
      meetingLink: 'Lien de la vidéoconférence',
    },
    meetingPendingLine: 'Nous vous enverrons le lien de la vidéoconférence dans un courriel séparé.',
    whatsappContact: (number) => `WhatsApp ${number}`,
    contactProvider: (provider, contacts) =>
      `Pour annuler ou modifier votre rendez-vous, communiquez directement avec ${provider} : ${contacts.join(' ou ')}`,
    appointmentsLink: 'Vous pouvez consulter, annuler ou déplacer vos rendez-vous ici :',
    anotherTime: 'Si vous le souhaitez, vous pouvez demander une autre plage horaire ici :',
    confirmation: {
      subject: (provider) => `Rendez-vous confirmé avec ${provider}`,
      lead: (provider) => `Votre rendez-vous avec ${provider} est confirmé.`,
    },
    meetingLink: {
      subject: (provider) => `Lien de votre vidéoconférence avec ${provider}`,
      lead: (provider) => `Le lien de votre rendez-vous virtuel avec ${provider} est prêt.`,
    },
    cancellation: {
      subject: (provider) => `Rendez-vous annulé avec ${provider}`,
      lead: (provider, when) => `Votre rendez-vous avec ${provider} du ${when} a été annulé.`,
      bookNew: 'Si vous le souhaitez, vous pouvez prendre un nouveau rendez-vous ici :',
    },
    reschedule: {
      subject: (provider) => `Rendez-vous déplacé avec ${provider}`,
      lead: (provider) => `Votre rendez-vous avec ${provider} a été déplacé.`,
    },
    requestRejected: {
      subject: (provider) => `Votre demande de rendez-vous avec ${provider} n'a pas été confirmée`,
      lead: (provider, when) => `Votre demande de rendez-vous avec ${provider} pour le ${when} n'a pas été confirmée.`,
    },
    requestExpired: {
      subject: (provider) => `Votre demande de rendez-vous avec ${provider} a expiré`,
      lead: (provider, when) => `Votre demande de rendez-vous avec ${provider} pour le ${when} a expiré sans être confirmée.`,
    },
    confirmLink: {
      subject: (provider, approval) =>
        approval ? `Confirmez votre demande de rendez-vous avec ${provider}` : `Confirmez votre rendez-vous avec ${provider}`,
      lead: (when, minutes, approval) => approval
        ? `Votre demande de rendez-vous du ${when} n'a pas encore été envoyée. Confirmez-la dans les ${minutes} prochaines minutes avec ce lien; sinon, la plage horaire sera libérée.`
        : `Votre rendez-vous du ${when} n'est pas encore confirmé. Confirmez-le dans les ${minutes} prochaines minutes avec ce lien; sinon, la plage horaire sera libérée.`,
      notYou: "Si vous n'avez pas fait cette réservation, ignorez ce message.",
    },
    unconfirmedExpired: {
      subject: (provider) => `Votre réservation avec ${provider} n'a pas été confirmée`,
      lead: (when) => `Vous n'avez pas confirmé votre rendez-vous du ${when}; la plage horaire a donc été libérée.`,
      bookAgain: 'Vous pouvez réserver de nouveau ici :',
    },
  },

  sms: {
    confirmation: (provider, when, place) => `Votre rendez-vous avec ${provider} est confirmé : ${when} - Lieu : ${place}`,
    cancellation: (provider, when) => `Votre rendez-vous avec ${provider} du ${when} a été annulé.`,
    reschedule: (provider, previous, when, place) =>
      `Votre rendez-vous avec ${provider} est passé du ${previous} au ${when} - Lieu : ${place}`,
    meetingLink: (provider, when, url) => `Lien de votre rendez-vous avec ${provider} du ${when} : ${url}`,
    requestRejected: (provider, when) => `Votre demande de rendez-vous avec ${provider} pour le ${when} n'a pas été confirmée.`,
    requestExpired: (provider, when) => `Votre demande de rendez-vous avec ${provider} pour le ${when} a expiré sans être confirmée.`,
    confirmLink: (provider, when, url, approval) => approval
      ? `Votre demande de rendez-vous avec ${provider} du ${when} n'a pas encore été envoyée. Confirmez-la dans les 15 prochaines minutes : ${url}`
      : `Votre rendez-vous avec ${provider} du ${when} n'est pas encore confirmé. Confirmez-le dans les 15 prochaines minutes : ${url}`,
    unconfirmedExpired: (provider, when, url) =>
      `Vous n'avez pas confirmé votre rendez-vous avec ${provider} du ${when}; la plage horaire a été libérée. Vous pouvez réserver de nouveau : ${url}`,
    portalReminder: (provider, date, time, place) =>
      `Rappel : votre rendez-vous avec ${provider} est le ${date}, ${time} - Lieu : ${place}`,
  },

  reminder: {
    providerFallback: 'votre professionnel de la santé',
    noAddress: 'Aucune adresse enregistrée',
    noInstructions: 'Aucune consigne enregistrée',
    presential: `Objet : Rappel de rendez-vous

Bonjour {{1}}, nous espérons que vous allez bien.

Nous vous rappelons votre prochain rendez-vous en personne avec {{2}} :

Date : {{3}}

Heure : {{4}}

Adresse : {{5}}

Consignes : {{6}}

Nous vous rappelons que le paiement de la séance doit être effectué et confirmé avant son début.

N'hésitez pas à nous écrire pour toute question. Bonne journée!`,
    virtual: `Objet : Rappel de rendez-vous

Bonjour {{1}}, nous espérons que vous allez bien.

Nous vous rappelons votre prochain rendez-vous virtuel avec {{2}} :

Date : {{3}}

Heure : {{4}}

Lien de la rencontre : {{5}}

Nous vous rappelons que le paiement de la séance doit être effectué et confirmé avant son début.

N'hésitez pas à nous écrire pour toute question. Bonne journée!`,
  },

  defaultPatientTypeName: 'Général',

  welcome: {
    subject: 'Bienvenue : information pour votre premier rendez-vous',
    text: [
      'Bonjour {{1}}!',
      '',
      'Bienvenue sur Patient Nova, la plateforme de rappels de rendez-vous de {{2}}. Par ce canal, vous pourrez confirmer ou annuler rapidement vos prochains rendez-vous.',
      '',
      'Nous vous rappelons que le paiement de la séance se fait avant votre rendez-vous.',
      '',
      'Banque : {{3}}',
      'Numéro de compte : {{4}}',
      'Au nom de : {{5}}',
      "Numéro d'identité : {{6}}",
      'Clé de virement : {{7}}',
      '',
      'Veuillez télécharger et remplir le document de consentement avant votre première séance :',
      '{{9}}',
      '',
      'Merci beaucoup!',
    ].join('\n'),
  },

  daily: {
    noLocation: 'Aucun lieu enregistré',
    subject: (date) => `Rendez-vous de demain — ${date}`,
    text: (provider, date, lines) => [
      `Bonjour ${provider},`,
      `\nVoici votre horaire de rendez-vous pour demain, le ${date} :\n`,
      lines.join('\n'),
      '\nBonne journée!',
    ].join('\n'),
  },

  failureAlert: {
    subject: (patient) => `Rappel échoué — ${patient}`,
    body: (provider, patient) =>
      `Bonjour ${provider},\n\nLe rappel du patient ${patient} a échoué. Veuillez vérifier ses informations dans le système.\n\nBonne journée`,
  },

  statusUpdate: {
    userFallback: 'Utilisateur',
    confirmed: 'confirmé',
    cancelled: 'annulé',
    subject: (status, patient) => `Rendez-vous ${status} — ${patient}`,
    body: (provider, patient, status, date, time) =>
      `Bonjour ${provider}, le patient ${patient} a ${status} son rendez-vous prévu le ${date} à ${time}. Bonne journée`,
  },

  replies: {
    confirmed: '✅ Votre rendez-vous est confirmé! Au plaisir de vous voir.',
    cancelledBookAgain: (provider, url) =>
      `❌ Votre rendez-vous avec ${provider} a été annulé. Si vous le souhaitez, vous pouvez en prendre un nouveau ici : ${url}`,
    cancelledContact: (provider, contact) =>
      `❌ Votre rendez-vous avec ${provider} a été annulé. Pour en prendre un nouveau, communiquez avec ${provider} : ${contact}`,
    cancelledGeneric: '❌ Votre rendez-vous a été annulé. Pour en prendre un nouveau, veuillez communiquer avec votre professionnel de la santé.',
    notModifiable: "Ce rendez-vous ne peut plus être modifié d'ici. Veuillez communiquer avec votre professionnel de la santé.",
    notUnderstood: 'Désolé, je ne peux pas traiter votre message. Veuillez communiquer avec votre professionnel de la santé.',
  },

  providerNotice: {
    hello: (provider) => `Bonjour ${provider},`,
    review: (url) => `Consultez-la dans PatientNova : ${url}`,
    booked: {
      subject: 'Nouveau rendez-vous réservé en ligne',
      lines: (when) => [ `Vous avez un nouveau rendez-vous réservé en ligne : ${when}` ],
    },
    cancelled: {
      subject: 'Rendez-vous annulé en ligne',
      lines: (when) => [ `Un patient a annulé en ligne son rendez-vous du ${when}; cette plage est maintenant libre dans votre agenda.` ],
    },
    rescheduled: {
      subject: 'Rendez-vous déplacé en ligne',
      lines: (previous, when) => [ 'Un patient a déplacé un rendez-vous en ligne.', `Avant : ${previous}`, `Maintenant : ${when}` ],
    },
    request: {
      subject: 'Nouvelle demande de rendez-vous en ligne',
      lines: (when) => [ `Vous avez une nouvelle demande de rendez-vous en ligne pour le ${when}`, "Confirmez-la ou refusez-la avant qu'elle expire." ],
    },
    nudge: {
      subject: 'Demande de rendez-vous en attente de révision',
      lines: (when, release) => [
        `Une demande de rendez-vous en ligne pour le ${when} est toujours en attente de révision.`,
        `Si vous ne la révisez pas, la plage sera libérée le ${release}`,
      ],
    },
  },

  audit: auditFr,
  auditActors: auditActorsFr,
};
