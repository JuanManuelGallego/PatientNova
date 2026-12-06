import { auditEs, auditActorsEs } from './audit/es.js';

export const es = {
  zoneUtc: 'hora UTC',
  zonePlace: (place: string) => `hora de ${place}`,
  zonePlaces: {
    'America/Bogota': 'Colombia',
    'America/Lima': 'Perú',
    'America/Guayaquil': 'Ecuador',
    'America/Caracas': 'Venezuela',
    'America/La_Paz': 'Bolivia',
    'America/Santiago': 'Chile',
    'America/Sao_Paulo': 'Brasil',
    'America/Argentina/Buenos_Aires': 'Argentina',
    'America/Mexico_City': 'Ciudad de México',
    'America/New_York': 'Nueva York',
    'America/Chicago': 'Chicago',
    'America/Denver': 'Denver',
    'America/Los_Angeles': 'Los Ángeles',
    'Europe/Madrid': 'España',
    'Europe/London': 'Londres',
  } as Record<string, string>,

  place: {
    meetingLinkPending: 'Te enviaremos el enlace pronto',
    toBeConfirmed: 'Por confirmar',
  },

  email: {
    defaultSubject: 'Recordatorio',
    footer: 'Mensaje enviado a través de Patient Nova',
    buttons: {
      confirm: 'Confirmar mi cita',
      download: 'Descargar documento',
      appointments: 'Ver mis citas',
      slots: 'Ver horarios',
      open: 'Abrir enlace',
    },
    detail: (label: string, value: string) => `${label}: ${value}`,
    hello: 'Hola,',
    labels: {
      when: 'Fecha y hora',
      newWhen: 'Nueva fecha y hora',
      previousWhen: 'Fecha anterior',
      place: 'Lugar',
      address: 'Dirección',
      meetingLink: 'Enlace de la videollamada',
    },
    meetingPendingLine: 'Te enviaremos el enlace de la videollamada en un correo aparte.',
    whatsappContact: (number: string) => `WhatsApp ${number}`,
    contactProvider: (provider: string, contacts: string[]) =>
      `Para cancelar o cambiar tu cita, comunícate directamente con ${provider}: ${contacts.join(' o ')}`,
    appointmentsLink: 'Puedes ver, cancelar o reprogramar tus citas aquí:',
    anotherTime: 'Si quieres, puedes solicitar otro horario aquí:',
    confirmation: {
      subject: (provider: string) => `Cita confirmada con ${provider}`,
      lead: (provider: string) => `Tu cita con ${provider} quedó confirmada.`,
    },
    meetingLink: {
      subject: (provider: string) => `Enlace de tu videollamada con ${provider}`,
      lead: (provider: string) => `Ya está listo el enlace de tu cita virtual con ${provider}.`,
    },
    cancellation: {
      subject: (provider: string) => `Cita cancelada con ${provider}`,
      lead: (provider: string, when: string) => `Tu cita con ${provider} del ${when} quedó cancelada.`,
      bookNew: 'Si quieres, puedes reservar una nueva cita aquí:',
    },
    reschedule: {
      subject: (provider: string) => `Cita reprogramada con ${provider}`,
      lead: (provider: string) => `Tu cita con ${provider} quedó reprogramada.`,
    },
    requestRejected: {
      subject: (provider: string) => `Tu solicitud de cita con ${provider} no fue confirmada`,
      lead: (provider: string, when: string) => `Tu solicitud de cita con ${provider} del ${when} no fue confirmada.`,
    },
    requestExpired: {
      subject: (provider: string) => `Tu solicitud de cita con ${provider} venció`,
      lead: (provider: string, when: string) => `Tu solicitud de cita con ${provider} del ${when} venció sin ser confirmada.`,
    },
    confirmLink: {
      subject: (provider: string, approval: boolean) =>
        approval ? `Confirma tu solicitud de cita con ${provider}` : `Confirma tu cita con ${provider}`,
      lead: (when: string, minutes: number, approval: boolean) => approval
        ? `Tu solicitud de cita del ${when} todavía no se ha enviado. Confírmala en los próximos ${minutes} minutos con este enlace; si no, el horario quedará libre.`
        : `Tu cita del ${when} todavía no está confirmada. Confírmala en los próximos ${minutes} minutos con este enlace; si no, el horario quedará libre.`,
      notYou: 'Si no hiciste esta reserva, ignora este mensaje.',
    },
    unconfirmedExpired: {
      subject: (provider: string) => `Tu reserva con ${provider} no se confirmó`,
      lead: (when: string) => `No confirmaste tu cita del ${when}, así que el horario quedó libre.`,
      bookAgain: 'Puedes reservar de nuevo aquí:',
    },
  },

  sms: {
    confirmation: (provider: string, when: string, place: string) => `Tu cita con ${provider} quedó confirmada: ${when} - Lugar: ${place}`,
    cancellation: (provider: string, when: string) => `Tu cita con ${provider} del ${when} quedó cancelada.`,
    reschedule: (provider: string, previous: string, when: string, place: string) =>
      `Tu cita con ${provider} pasó del ${previous} al ${when} - Lugar: ${place}`,
    meetingLink: (provider: string, when: string, url: string) => `Enlace de tu cita con ${provider} del ${when}: ${url}`,
    requestRejected: (provider: string, when: string) => `Tu solicitud de cita con ${provider} para el ${when} no fue confirmada.`,
    requestExpired: (provider: string, when: string) => `Tu solicitud de cita con ${provider} para el ${when} venció sin ser confirmada.`,
    confirmLink: (provider: string, when: string, url: string, approval: boolean) => approval
      ? `Tu solicitud de cita con ${provider} del ${when} todavía no se ha enviado. Confírmala en los próximos 15 minutos: ${url}`
      : `Tu cita con ${provider} del ${when} todavía no está confirmada. Confírmala en los próximos 15 minutos: ${url}`,
    unconfirmedExpired: (provider: string, when: string, url: string) =>
      `No confirmaste tu cita con ${provider} del ${when}, así que el horario quedó libre. Puedes reservar de nuevo: ${url}`,
    portalReminder: (provider: string, date: string, time: string, place: string) =>
      `Recordatorio: tu cita con ${provider} es el ${date}, ${time} - Lugar: ${place}`,
  },

  reminder: {
    providerFallback: 'su profesional de salud',
    noAddress: 'No hay dirección registrada',
    noInstructions: 'No hay instrucciones registradas',
    presential: `Asunto: Recordatorio de cita

Buen día {{1}}, espero que se encuentre muy bien.

Le escribimos para recordarle su próxima cita presencial con {{2}}:

Fecha: {{3}}

Hora: {{4}}

Dirección: {{5}}

Instrucciones: {{6}}

Le recordamos cordialmente que el pago de la consulta debe estar gestionado y confirmado antes del inicio de la sesión.

Quedamos a su disposición para cualquier duda. ¡Feliz día!`,
    virtual: `Asunto: Recordatorio de cita

Buen día {{1}}, espero que se encuentre muy bien.

Le escribimos para recordarle su próxima cita virtual con {{2}}:

Fecha: {{3}}

Hora: {{4}}

Enlace de la reunión: {{5}}

Le recordamos cordialmente que el pago de la consulta debe estar gestionado y confirmado antes del inicio de la sesión.

Quedamos a su disposición para cualquier duda. ¡Feliz día!`,
  },

  defaultPatientTypeName: 'General',

  welcome: {
    subject: 'Bienvenida: información para tu primera cita',
    text: [
      '¡Hola {{1}}!',
      '',
      'Te damos la bienvenida a Patient Nova, la plataforma de recordatorios de citas de {{2}}. A través de este canal, podrás confirmar o cancelar tus próximas citas de forma rápida.',
      '',
      'Te recordamos que el pago de la consulta se realiza antes de asistir a tu cita.',
      '',
      'Banco: {{3}}',
      'Número de cuenta: {{4}}',
      'A nombre de: {{5}}',
      'Cédula: {{6}}',
      'Llave: {{7}}',
      '',
      'Por favor, descarga y completa el documento de consentimiento antes de tu primera consulta:',
      '{{9}}',
      '',
      '¡Muchas gracias!',
    ].join('\n'),
  },

  daily: {
    noLocation: 'Sin lugar registrado',
    subject: (date: string) => `Citas de mañana — ${date}`,
    text: (provider: string, date: string, lines: string[]) => [
      `Buenas tardes, ${provider}:`,
      `\nLe informamos que a continuación encontrará su horario de citas para mañana el ${date}:\n`,
      lines.join('\n'),
      '\nQue tenga un excelente día!',
    ].join('\n'),
  },

  failureAlert: {
    subject: (patient: string) => `Recordatorio fallido — ${patient}`,
    body: (provider: string, patient: string) =>
      `Hola, ${provider}.\n\nLe informamos que el recordatorio del paciente ${patient} falló. Por favor, verifique la información en el sistema.\n\nFeliz día`,
  },

  statusUpdate: {
    userFallback: 'Usuario',
    confirmed: 'confirmado',
    cancelled: 'cancelado',
    subject: (status: string, patient: string) => `Cita ${status} — ${patient}`,
    body: (provider: string, patient: string, status: string, date: string, time: string) =>
      `Hola, ${provider}. Le informamos que el/la paciente ${patient} ha ${status} su cita de las ${time} del día ${date}. Feliz día`,
  },

  replies: {
    confirmed: '✅ ¡Tu cita ha sido confirmada! Te esperamos.',
    cancelledBookAgain: (provider: string, url: string) =>
      `❌ Tu cita con ${provider} quedó cancelada. Si quieres, puedes agendar una nueva aquí: ${url}`,
    cancelledContact: (provider: string, contact: string) =>
      `❌ Tu cita con ${provider} quedó cancelada. Para agendar una nueva, comunícate con ${provider}: ${contact}`,
    cancelledGeneric: '❌ Tu cita ha sido cancelada. Para agendar una nueva, por favor comunícate con tu profesional de la salud.',
    notModifiable: 'Esta cita ya no se puede modificar desde aquí. Por favor, comunícate con tu profesional de la salud.',
    notUnderstood: 'Disculpa, no puedo procesar tu mensaje. Por favor, comunícate con tu profesional de la salud.',
  },

  providerNotice: {
    hello: (provider: string) => `Hola, ${provider}.`,
    review: (url: string) => `Revísala en PatientNova: ${url}`,
    booked: {
      subject: 'Nueva cita reservada en línea',
      lines: (when: string) => [ `Tienes una nueva cita reservada en línea: ${when}` ],
    },
    cancelled: {
      subject: 'Cita cancelada en línea',
      lines: (when: string) => [ `Un paciente canceló en línea su cita del ${when}; ese horario quedó libre en tu agenda.` ],
    },
    rescheduled: {
      subject: 'Cita reprogramada en línea',
      lines: (previous: string, when: string) => [ 'Un paciente reprogramó en línea una cita.', `Antes: ${previous}`, `Ahora: ${when}` ],
    },
    request: {
      subject: 'Nueva solicitud de cita en línea',
      lines: (when: string) => [ `Tienes una nueva solicitud de cita en línea para el ${when}`, 'Confírmala o recházala antes de que venza.' ],
    },
    nudge: {
      subject: 'Solicitud de cita pendiente de revisión',
      lines: (when: string, release: string) => [
        `Una solicitud de cita en línea para el ${when} sigue pendiente de revisión.`,
        `Si no la revisas, el horario se liberará el ${release}`,
      ],
    },
  },

  audit: auditEs,
  auditActors: auditActorsEs,
};

export type Catalog = typeof es;
