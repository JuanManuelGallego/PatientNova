type Patient = { patient: string };
type Name = { name: string };
type Email = { email: string };
type Status = 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
type LinkedVia = 'create' | 'update' | 'reschedule';
type DeliverySource = 'twilio' | 'brevo';

const STATUS: Record<string, string> = {
  SCHEDULED: 'programada',
  CONFIRMED: 'confirmada',
  COMPLETED: 'completada',
  CANCELLED: 'cancelada',
  NO_SHOW: 'no asistió',
};

const LINKED_VIA: Record<string, string> = {
  create: 'creación de cita',
  update: 'actualización de cita',
  reschedule: 'reprogramación de cita',
};

const DELIVERY_SOURCE: Record<string, string> = {
  twilio: 'callback de Twilio',
  brevo: 'webhook de Brevo',
};

export const auditEs = {
  erased: '[Contenido suprimido]',

  appointmentTypeCreated: ({ name }: Name) => `Tipo de cita creado ${name}`,
  appointmentTypeUpdated: ({ name }: Name) => `Tipo de cita actualizado ${name}`,
  appointmentTypeDeleted: ({ name }: Name) => `Tipo de cita eliminado ${name}`,
  appointmentTypeRestored: ({ name }: Name) => `Tipo de cita restaurado ${name}`,

  appointmentCreated: ({ patient }: Patient) => `Cita creada para el paciente ${patient}`,
  appointmentUpdated: ({ patient }: Patient) => `Cita actualizada para el paciente ${patient}`,
  appointmentStatusChanged: ({ patient, from, to }: Patient & { from: Status; to: Status }) =>
    `Estado de la cita cambiado de ${STATUS[ from ] ?? from} a ${STATUS[ to ] ?? to} para el paciente ${patient}`,
  appointmentPaid: ({ patient }: Patient) => `Cita del paciente ${patient} marcada como pagada`,
  appointmentDeleted: ({ patient }: Patient) => `Cita eliminada para el paciente ${patient}`,
  appointmentRestored: ({ patient }: Patient) => `Cita restaurada para el paciente ${patient}`,
  appointmentAutoCompleted: ({ patient }: Patient) => `Cita completada automáticamente para paciente ${patient}`,
  appointmentConfirmedWhatsApp: 'Cita confirmada vía respuesta rápida de WhatsApp',
  appointmentCancelledWhatsApp: 'Cita cancelada vía respuesta rápida de WhatsApp',
  appointmentCancelledByPatient: 'Cita cancelada por el paciente desde el portal',
  meetingLinkNeeded: 'Enlace de videollamada pendiente: el profesional debe agregarlo',

  reminderCreated: ({ patient }: Patient) => `Recordatorio creado para el paciente ${patient}`,
  reminderCreatedWith: ({ patient, via }: Patient & { via: LinkedVia }) =>
    `Recordatorio creado para el paciente ${patient} vía ${LINKED_VIA[ via ] ?? via}`,
  reminderLinked: ({ patient }: Patient) => `Recordatorio vinculado a la cita del paciente ${patient}`,
  reminderUnlinkedRescheduled: 'Recordatorio desvinculado de la cita reprogramada (se vincula uno nuevo)',
  reminderUnlinked: 'Recordatorio desvinculado de la cita',
  reminderUnlinkedReplaced: 'Recordatorio desvinculado de la cita (se vincula otro recordatorio)',
  reminderUpdated: ({ patient }: Patient) => `Recordatorio actualizado para el paciente ${patient}`,
  reminderUpdatedWithAppointment: ({ patient }: Patient) =>
    `Recordatorio actualizado para el paciente ${patient} vía actualización de cita`,
  reminderCancelled: ({ patient }: Patient) => `Recordatorio cancelado para el paciente ${patient}`,
  reminderCancelledWithAppointment: ({ patient }: Patient) =>
    `Recordatorio cancelado para el paciente ${patient} vía actualización de cita`,
  reminderCancelledAppointmentCancelled: 'Recordatorio cancelado porque la cita fue cancelada',
  reminderCancelledAppointmentInactive: 'Recordatorio cancelado porque la cita ya no está activa',
  reminderCancelledProviderInactive: 'Recordatorio cancelado porque el profesional ya no está activo',
  reminderCancelledMessagesStopped: 'Recordatorio cancelado porque el paciente detuvo los mensajes',
  reminderCancelledConsentRevoked: 'Recordatorio cancelado por revocación del consentimiento',
  reminderDeleted: ({ patient }: Patient) => `Recordatorio eliminado para el paciente ${patient}`,
  reminderRestored: ({ patient }: Patient) => `Recordatorio restaurado para el paciente ${patient}`,
  reminderRetried: ({ attempt }: { attempt: number }) => `Recordatorio reintentado (intento ${attempt})`,
  reminderValidationFailed: ({ error }: { error: string }) => `Recordatorio falló validación: ${error}`,
  reminderFailedPermanently: 'Recordatorio falló permanentemente después del máximo de reintentos',
  reminderDispatched: 'Recordatorio despachado',
  reminderTimedOut: ({ patient }: Patient) => `Recordatorio marcado como fallido (tiempo de espera agotado) para paciente ${patient}`,
  deliveryStatusUpdated: ({ patient }: Patient) => `Estado de entrega actualizado para paciente ${patient}`,
  deliveryStatusUpdatedVia: ({ patient, via }: Patient & { via: DeliverySource }) =>
    `Estado de entrega actualizado vía ${DELIVERY_SOURCE[ via ] ?? via} para paciente ${patient}`,
  bulkReminderCreated: ({ patient }: Patient) => `Envío masivo: recordatorio creado para ${patient}`,
  bulkSendValidationFailed: ({ error }: { error: string }) => `Envío masivo falló validación: ${error}`,
  bulkSendFailedPermanently: 'Envío masivo falló permanentemente después del máximo de reintentos',
  bulkSendDispatched: 'Envío masivo despachado',
  dailySummarySent: ({ count }: { count: number }) =>
    `Recordatorio diario enviado para ${count} ${count === 1 ? 'cita' : 'citas'}`,
  failureAlertSent: ({ channel }: { channel: string }) => `Alerta de fallo del recordatorio enviada por ${channel}`,
  failureAlertFailed: ({ channel }: { channel: string }) => `Alerta de fallo del recordatorio falló por ${channel}`,
  failureAlertSkipped: ({ reason }: { reason: string }) => `Alerta de fallo del recordatorio omitida: ${reason}`,

  locationCreated: ({ name }: Name) => `Ubicación creada ${name}`,
  locationUpdated: ({ name }: Name) => `Ubicación actualizada ${name}`,
  locationDeleted: ({ name }: Name) => `Ubicación eliminada ${name}`,
  locationRestored: ({ name }: Name) => `Ubicación restaurada ${name}`,

  blockedTimeCreated: 'Bloqueo de tiempo creado',
  blockedTimeUpdated: 'Bloqueo de tiempo actualizado',
  blockedTimeDeleted: 'Bloqueo de tiempo eliminado',
  blockedTimeRestored: 'Bloqueo de tiempo restaurado',

  userLoggedIn: ({ email }: Email) => `Usuario ${email} inició sesión`,
  userLoggedOut: 'Sesión cerrada',
  passwordChanged: 'Contraseña cambiada',
  userCreated: ({ email }: Email) => `Usuario creado ${email}`,
  userUpdated: ({ email }: Email) => `Usuario actualizado ${email}`,
  userDeleted: ({ email }: Email) => `Usuario eliminado ${email}`,
  userRestored: ({ email }: Email) => `Usuario restaurado ${email}`,

  bookingSettingsUpdated: 'Configuración de reserva en línea actualizada',
  availabilityUpdated: 'Disponibilidad semanal actualizada',
  bookingRequestApproved: 'Solicitud de reserva aprobada',
  bookingRequestRejected: 'Solicitud de reserva rechazada',
  bookingRequestExpired: 'Solicitud de reserva vencida',
  bookingRequestConfirmedByPatient: 'Solicitud de reserva confirmada por el paciente',
  bookingRequestCancelledByPatient: 'Solicitud de reserva cancelada por el paciente desde el portal',
  bookingRequestCancelledConsentRevoked: 'Solicitud de reserva cancelada por revocación del consentimiento',
  unconfirmedBookingCreated: 'Reserva sin confirmar creada desde el portal',
  bookingConfirmedByPatient: 'Reserva confirmada por el paciente',
  unconfirmedReleasedNotConfirmable: 'Reserva sin confirmar liberada: la reserva no se pudo confirmar',
  unconfirmedReleasedLinkNotSent: 'Reserva sin confirmar liberada: no se pudo enviar el enlace de confirmación',
  unconfirmedReleasedByPatient: 'Reserva sin confirmar liberada por el paciente',
  patientRestoredOnApproval: 'Paciente restaurado al aprobar una solicitud de reserva',
  patientReactivatedOnApproval: 'Paciente reactivado al aprobar una solicitud de reserva',
  whatsappVerifiedOnApproval: 'Número de WhatsApp verificado al aprobar una solicitud de reserva',

  googleConnectionCreated: 'Conexión con Google creada',
  googleConnectionUpdated: 'Conexión con Google actualizada',
  googleConnectionDisconnected: 'Conexión con Google desconectada',
  googleConnectionExpired: 'Autorización de la conexión con Google vencida',
  googleConnectionExpiredOnCheck: 'Autorización de la conexión con Google vencida (verificación de la conexión)',
  meetSpaceCreated: 'Espacio de Google Meet creado',
  meetSpaceFailed: 'No se pudo crear el espacio de Google Meet',

  medicalRecordCreated: ({ patient }: Patient) => `Historia clínica creada para el paciente ${patient}`,
  medicalRecordUpdated: ({ patient }: Patient) => `Historia clínica de ${patient} actualizada`,
  medicalRecordDeleted: ({ patient }: Patient) => `Historia clínica de ${patient} eliminada`,
  medicalRecordRestored: ({ patient }: Patient) => `Historia clínica de ${patient} restaurada`,
  documentAdded: ({ patient }: Patient) => `Documento agregado en la historia clínica de ${patient}`,
  documentRenamed: ({ patient }: Patient) => `Documento renombrado en la historia clínica de ${patient}`,
  documentReplaced: ({ patient }: Patient) => `Documento reemplazado en la historia clínica de ${patient}`,
  documentDeleted: ({ patient }: Patient) => `Documento eliminado en la historia clínica de ${patient}`,

  consentAccepted: ({ policy }: { policy: string }) => `Consentimiento de tratamiento de datos aceptado (política ${policy})`,
  consentRevoked: ({ policy }: { policy: string }) => `Consentimiento de tratamiento de datos revocado (política ${policy})`,
  portalAccessRestored: 'Acceso al portal reactivado por el operador de privacidad',
  portalAccessRevoked: 'Acceso al portal desactivado por revocación del consentimiento',
  messagesStopped: 'Mensajes automáticos detenidos por revocación del consentimiento',
  messagesResumed: 'Mensajes automáticos reactivados por el operador de privacidad',

  patientTypeCreated: ({ name }: Name) => `Tipo de paciente creado: ${name}`,
  patientTypeRenamed: ({ from, to }: { from: string; to: string }) => `Tipo de paciente renombrado: ${from} → ${to}`,
  recordTemplateUpdated: ({ name }: Name) => `Plantilla de historia clínica actualizada: ${name}`,
  recordTablesUpdated: ({ name }: Name) => `Tablas de la historia clínica actualizadas: ${name}`,
  patientTypeDefault: ({ name }: Name) => `Tipo de paciente predeterminado: ${name}`,
  patientTypeDeleted: ({ name }: Name) => `Tipo de paciente eliminado: ${name}`,
  consentFormUploaded: ({ version, name }: Name & { version: number }) =>
    `Formulario de consentimiento v${version} cargado para el tipo de paciente ${name}`,
  consentFormSent: ({ version }: { version: number }) => `Formulario de consentimiento v${version} enviado en el mensaje de bienvenida`,

  patientCreated: ({ patient }: Patient) => `Paciente creado ${patient}`,
  patientUpdated: ({ patient }: Patient) => `Paciente actualizado ${patient}`,
  patientTypeChanged: ({ patient, from, to }: Patient & { from: string; to: string }) =>
    `Tipo de paciente de ${patient} cambiado: ${from} → ${to}`,
  patientDeleted: ({ patient }: Patient) => `Paciente eliminado ${patient}`,
  patientRestored: ({ patient }: Patient) => `Paciente restaurado ${patient}`,
  patientErased: 'Paciente suprimido por solicitud de datos personales',
};

export type AuditCatalog = typeof auditEs;

export const auditActorsEs = {
  system: 'Sistema',
  scheduler: 'Tareas programadas',
  privacyOperator: 'Operador de privacidad',
  bookingRequestExpiry: 'Sistema (vencimiento de solicitudes)',
  brevoWebhook: 'Webhook de Brevo',
  twilioStatus: 'Callback de Twilio',
  bulkSend: 'Envío masivo',
  reminderFailureAlert: 'Alerta de fallo del recordatorio',
  portalPatient: (contact: string) => `Paciente (portal) ${contact}`,
  portalAnonymous: 'Paciente (portal, sin verificar)',
  erased: '[Contenido suprimido]',
};

export type AuditActorCatalog = typeof auditActorsEs;
