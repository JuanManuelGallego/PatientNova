/**
 * Maps API failures to user-facing Spanish. The server's `code` decides the message; its text is English
 * (or mixed) and sometimes technical, so it stays on the error object (`details`) for logging only.
 * `PATTERNS`/`PASSTHROUGH` read that text for responses from a server that predates codes.
 */

export type ErrorParams = Record<string, string | number>;

const pluralPatients = (count: number) => count === 1
    ? "Este tipo de paciente lo usa 1 paciente (incluidos los eliminados). Cámbialo de tipo antes de eliminarlo."
    : `Este tipo de paciente lo usan ${count} pacientes (incluidos los eliminados). Cámbialos de tipo antes de eliminarlo.`;

const TEMPLATE_PROBLEMS: Record<string, (max: number) => string> = {
    SECTION_TITLE_TOO_LONG: (max) => `cada sección necesita un título de hasta ${max} caracteres`,
    FIELD_LABEL_TOO_LONG: (max) => `cada campo necesita un nombre de hasta ${max} caracteres`,
    TOO_MANY_FIELDS: (max) => `admite hasta ${max} campos, contando los eliminados`,
    NEW_FIELD_REMOVED: () => "un campo nuevo no puede llegar eliminado",
    UNKNOWN_FIELD: () => "un campo no existe en la plantilla",
    DUPLICATE_FIELD: () => "un campo aparece dos veces",
    KIND_CHANGED: () => "no se puede cambiar el tipo de un campo",
    REMOVED_FIELD_RESTORED: () => "no se puede restaurar un campo eliminado",
    TEMPLATE_CHANGED: () => "cambió mientras la editabas. Recarga la página para ver la versión actual",
};

const num = (params: ErrorParams | undefined, key: string) => Number(params?.[ key ] ?? 0);

const SAME_TIME = "Ya existe una cita en ese horario.";
const SAME_NAME = "Ya existe un registro con ese nombre. Usa un nombre diferente.";
const END_AFTER_START = "La hora de fin debe ser posterior a la hora de inicio.";
const OPTION_GONE = "Esa opción ya no está disponible. Recarga la página e inténtalo de nuevo.";

/** Codes the server sends (`errorCodeOf` of each error class, or set on the response); any other falls back to the status. */
const CODES: Record<string, (params?: ErrorParams) => string> = {
    APPOINTMENT_OVERLAP: () => SAME_TIME,
    APPOINTMENT_CONFLICT: () => SAME_TIME,
    APPOINTMENT_HOLD_CONFLICT: () => "Un paciente tiene una solicitud de reserva pendiente en ese horario. Elige otro horario.",
    APPOINTMENT_BLOCKED_TIME_CONFLICT: () => "Ese horario está bloqueado en la agenda.",
    BLOCKED_TIME_OVERLAP: () => "Ya existe un bloqueo en ese horario.",
    PATIENT_EMAIL_CONFLICT: () => "Ya existe un paciente con este correo electrónico.",
    USER_EMAIL_CONFLICT: () => "Ya existe un usuario con este correo electrónico.",
    USER_SELF_LOCKOUT: () => "No puedes quitarte tu propio acceso de superadministrador.",
    APPOINTMENT_TYPE_NAME_CONFLICT: () => SAME_NAME,
    LOCATION_NAME_CONFLICT: () => SAME_NAME,
    MEDICAL_RECORD_ALREADY_EXISTS: () => "Este paciente ya tiene una historia clínica.",
    APPOINTMENT_MEETING_URL_REQUIRED: () => "Las citas virtuales requieren un enlace de reunión.",
    APPOINTMENT_PATIENT_NOT_FOUND: () => "El paciente seleccionado no existe o fue eliminado.",
    AUTH_INVALID_CREDENTIALS: () => "Correo o contraseña incorrectos.",
    AUTH_ACCOUNT_LOCKED: () => "La cuenta está bloqueada temporalmente por demasiados intentos. Inténtalo más tarde.",
    APPOINTMENT_INVALID_TIME_RANGE: () => END_AFTER_START,
    BLOCKED_TIME_INVALID_RANGE: () => END_AFTER_START,
    APPOINTMENT_STATUS_TRANSITION: () => "Esa acción no está permitida para el estado actual de la cita.",
    PAST_APPOINTMENT_LOCKED: () => "No se puede programar ni confirmar una cita en el pasado.",
    PATIENT_LIMIT_REACHED: () => "Alcanzaste el límite de pacientes de tu cuenta.",
    BOOKING_SLUG_TAKEN: () => "Ese enlace ya está en uso. Elige otro.",
    BOOKING_NOT_READY: () => "Completa la configuración antes de activar la reserva en línea.",
    BOOKING_AVAILABILITY_REQUIRED: () => "Desactiva la reserva en línea antes de quitar toda la disponibilidad.",
    CAPTCHA_FAILED: () => "No pudimos verificar que eres una persona. Inténtalo de nuevo.",
    CAPTCHA_UNAVAILABLE: () => "La verificación de seguridad no está disponible en este momento. Inténtalo de nuevo en unos minutos.",
    SLOT_UNAVAILABLE: () => "Ese horario ya no está disponible. Elige otro.",
    PORTAL_BOOKING_LIMIT: () => "Ya tienes 3 citas próximas reservadas en línea. Para reservar otra, comunícate con el consultorio.",
    PORTAL_REQUEST_LIMIT: () => "Ya tienes varias reservas en curso con este profesional. Comunícate directamente con el consultorio para cambiarlas.",
    PORTAL_REQUEST_CAPACITY: () => "El consultorio no está recibiendo más solicitudes en línea por ahora. Inténtalo más tarde o comunícate con el consultorio.",
    WHATS_APP_UNAVAILABLE: () => "Por ahora no podemos enviar mensajes por WhatsApp. Usa tu correo para reservar.",
    BOOKING_HOLD_CAPACITY: () => "No hay cupo para nuevas reservas en este momento. Intenta de nuevo en un rato.",
    CONFIRMATION_LINK_NOT_SENT: () => "No pudimos enviar el enlace de confirmación. Revisa el dato de contacto o inténtalo de nuevo en unos minutos.",
    PORTAL_BOOKING_UNAVAILABLE: () => "No pudimos completar tu reserva en línea. Comunícate con el consultorio.",
    PUBLIC_APPOINTMENT_TYPE_NOT_FOUND: () => OPTION_GONE,
    PUBLIC_LOCATION_NOT_FOUND: () => OPTION_GONE,
    PORTAL_APPOINTMENT_NOT_FOUND: () => "Esta cita ya no se puede modificar. Actualizamos la lista.",
    PORTAL_REQUEST_NOT_FOUND: () => "Esta solicitud ya no está pendiente: fue respondida o venció. Actualizamos la lista.",
    PORTAL_RESCHEDULE_UNAVAILABLE: () => "Esta cita ya no se puede reprogramar en línea. Comunícate con el consultorio.",
    RESCHEDULE_SAME_TIME: () => "Elige un horario distinto al de tu cita actual.",
    BOOKING_REQUEST_CONSENT_REVOKED: () => "El paciente revocó su autorización después de esta solicitud. Contáctalo antes de agendar.",
    BOOKING_REQUEST_NOT_PENDING: () => "Esta solicitud ya no está pendiente: fue respondida, cancelada o venció. Actualizamos la lista.",
    BOOKING_REQUEST_NOT_FOUND: () => "No encontramos esta solicitud. Actualizamos la lista.",
    BOOKING_REQUEST_RESTORE_CANDIDATE: () => "Ese paciente ya no se puede restaurar para esta solicitud.",
    BOOKING_REQUEST_CANDIDATE: () => "Ese paciente ya no coincide con esta solicitud. Actualizamos la lista.",
    PROVIDER_NOT_FOUND: () => "Las reservas en línea no están disponibles en este momento.",
    PATIENT_TYPE_NOT_FOUND: () => "Ese tipo de paciente ya no existe. Recarga la página e inténtalo de nuevo.",
    RECORD_DATA_INVALID: () => "El formulario de esta historia clínica cambió. La recargamos: revisa tus últimos cambios.",
    PATIENT_TYPE_NAME_CONFLICT: () => "Ya existe un tipo de paciente con ese nombre",
    PATIENT_TYPE_IS_DEFAULT: () => "No puedes eliminar el tipo de paciente predeterminado. Elige otro como predeterminado primero.",
    PATIENT_TYPE_IN_USE: (params) => pluralPatients(num(params, "count")),
    CONSENT_VERSION_NOT_PDF: () => "El formulario de consentimiento debe ser un archivo PDF",
    CONSENT_VERSION_TOO_LARGE: (params) => `El formulario de consentimiento debe pesar menos de ${num(params, "maxMb")} MB`,
    WELCOME_PROVIDER_DATA_MISSING: () => "Completa tu nombre visible y tus datos bancarios en Configuración para enviar el mensaje de bienvenida",
    WELCOME_CONSENT_MISSING: () => "El tipo de este paciente no tiene formulario de consentimiento. Súbelo en Configuración para enviar el mensaje de bienvenida",
    WELCOME_NO_CONTACT: () => "El paciente no tiene un contacto al que enviar el mensaje de bienvenida",
    RECORD_TEMPLATE_INVALID: (params) => {
        const problem = TEMPLATE_PROBLEMS[ String(params?.reason) ];
        return problem ? `La plantilla no es válida: ${problem(num(params, "max"))}` : "La plantilla no es válida.";
    },
    INVALID_DOCUMENT: () => "El archivo no se pudo leer",
    DOCUMENT_TOO_LARGE: () => "El archivo supera el límite de 5 MB",
};

const PATTERNS: Array<[ RegExp, string ]> = [
    [ /overlaps with another appointment|conflicts with an existing appointment/i, "Ya existe una cita en ese horario." ],
    [ /overlaps with a pending booking request/i, "Un paciente tiene una solicitud de reserva pendiente en ese horario. Elige otro horario." ],
    // Anchored to the overlap wording: "Blocked time with id ... not found" (404) must fall through.
    [ /appointment overlaps with blocked time/i, "Ese horario está bloqueado en la agenda." ],
    [ /blocked time overlaps with an existing blocked slot/i, "Ya existe un bloqueo en ese horario." ],
    [ /patient with this email already exists/i, "Ya existe un paciente con este correo electrónico." ],
    [ /user with email .* already exists/i, "Ya existe un usuario con este correo electrónico." ],
    [ /cannot remove your own super admin access/i, "No puedes quitarte tu propio acceso de superadministrador." ],
    [ /named .* already exists/i, "Ya existe un registro con ese nombre. Usa un nombre diferente." ],
    [ /consent document for user .* already exists/i, "Ya existe un consentimiento cargado." ],
    [ /medical record for patient .* already exists/i, "Este paciente ya tiene una historia clínica." ],
    [ /meeting URL is required for virtual appointments/i, "Las citas virtuales requieren un enlace de reunión." ],
    [ /patient with id .* does not exist/i, "El paciente seleccionado no existe o fue eliminado." ],
    [ /invalid credentials/i, "Correo o contraseña incorrectos." ],
    [ /account (is |has been )?(temporarily )?locked/i, "La cuenta está bloqueada temporalmente por demasiados intentos. Inténtalo más tarde." ],
    [ /end(At|TimeUtc) must be after start(At|TimeUtc)/i, "La hora de fin debe ser posterior a la hora de inicio." ],
    [ /cannot .* an appointment with status/i, "Esa acción no está permitida para el estado actual de la cita." ],
    [ /cannot schedule or confirm appointment .* in the past/i, "No se puede programar ni confirmar una cita en el pasado." ],
    [ /patient limit reached/i, "Alcanzaste el límite de pacientes de tu cuenta." ],
    [ /booking link is not available/i, "Ese enlace ya está en uso. Elige otro." ],
    [ /slug is reserved/i, "Ese enlace está reservado. Elige otro." ],
    [ /slug may only contain/i, "El enlace solo puede tener letras minúsculas, números y guiones." ],
    [ /online booking cannot be enabled yet/i, "Completa la configuración antes de activar la reserva en línea." ],
    [ /availability cannot be empty while online booking is enabled/i, "Desactiva la reserva en línea antes de quitar toda la disponibilidad." ],
    [ /availability windows overlap/i, "Hay franjas de disponibilidad que se superponen el mismo día." ],
    [ /invalid or expired code/i, "El código no es válido o ya expiró. Revísalo o solicita uno nuevo." ],
    [ /captcha verification failed/i, "No pudimos verificar que eres una persona. Inténtalo de nuevo." ],
    [ /captcha verification is temporarily unavailable/i, "La verificación de seguridad no está disponible en este momento. Inténtalo de nuevo en unos minutos." ],
    [ /too many requests/i, "Demasiadas solicitudes. Espera un momento e inténtalo de nuevo." ],
    [ /slot no longer available/i, "Ese horario ya no está disponible. Elige otro." ],
    [ /booking limit reached/i, "Ya tienes 3 citas próximas reservadas en línea. Para reservar otra, comunícate con el consultorio." ],
    [ /^request limit reached$/i, "Ya tienes varias reservas en curso con este profesional. Comunícate directamente con el consultorio para cambiarlas." ],
    [ /^request capacity reached$/i, "El consultorio no está recibiendo más solicitudes en línea por ahora. Inténtalo más tarde o comunícate con el consultorio." ],
    [ /no podemos enviar mensajes por WhatsApp/i, "Por ahora no podemos enviar mensajes por WhatsApp. Usa tu correo para reservar." ],
    [ /no hay cupo para nuevas reservas/i, "No hay cupo para nuevas reservas en este momento. Intenta de nuevo en un rato." ],
    [ /no pudimos enviar el enlace de confirmación/i, "No pudimos enviar el enlace de confirmación. Revisa el dato de contacto o inténtalo de nuevo en unos minutos." ],
    [ /online booking unavailable/i,"No pudimos completar tu reserva en línea. Comunícate con el consultorio." ],
    [ /^(appointment type|location) not found$/i, "Esa opción ya no está disponible. Recarga la página e inténtalo de nuevo." ],
    // Patient portal: one answer for any appointment the patient can no longer change (provider side says "with id ...").
    [ /^appointment not found$/i, "Esta cita ya no se puede modificar. Actualizamos la lista." ],
    [ /^request not found$/i, "Esta solicitud ya no está pendiente: fue respondida o venció. Actualizamos la lista." ],
    [ /reschedule unavailable/i, "Esta cita ya no se puede reprogramar en línea. Comunícate con el consultorio." ],
    [ /new time must differ/i, "Elige un horario distinto al de tu cita actual." ],
    [ /^consent was revoked after this request$/i, "El paciente revocó su autorización después de esta solicitud. Contáctalo antes de agendar." ],
    [ /^booking request is no longer pending$/i, "Esta solicitud ya no está pendiente: fue respondida, cancelada o venció. Actualizamos la lista." ],
    [ /^booking request not found$/i, "No encontramos esta solicitud. Actualizamos la lista." ],
    [ /^patient to restore not found for this request$/i, "Ese paciente ya no se puede restaurar para esta solicitud." ],
    [ /^patient not found for this request$/i, "Ese paciente ya no coincide con esta solicitud. Actualizamos la lista." ],
    [ /^the phone number comes from the session$/i, "Usa el número con el que ingresaste." ],
    [ /^provider not found$/i, "Las reservas en línea no están disponibles en este momento." ],
    [ /^patient type not found$/i, "Ese tipo de paciente ya no existe. Recarga la página e inténtalo de nuevo." ],
    [ /^Los datos de la historia clínica no coinciden con la plantilla$/, "El formulario de esta historia clínica cambió. La recargamos: revisa tus últimos cambios." ],
    [ /^a patient type applies only to a new patient$/i, "El tipo de paciente solo se elige al crear un paciente nuevo." ],
];

const PASSTHROUGH: RegExp[] = [
    /^Ya existe un tipo de paciente con ese nombre$/,
    /^No puedes eliminar el tipo de paciente predeterminado\./,
    /^Este tipo de paciente lo usan? \d+ pacientes? \(incluidos los eliminados\)\./,
    /^El formulario de consentimiento debe (ser un archivo PDF|pesar menos de \d+ MB)$/,
    /el mensaje de bienvenida$/,
    /^La plantilla no es válida: /,
    /^El archivo (supera el límite de 5 MB|no se pudo leer)$/,
];

/** `statusMessages` replaces the status fallback (not a matched server message) where context differs. */
export function toSpanishMessage(
    status: number,
    serverMessage?: unknown,
    statusMessages: Partial<Record<number, string>> = {},
    error: { code?: string | undefined; params?: ErrorParams | undefined } = {},
): string {
    const byCode = error.code ? CODES[ error.code ] : undefined;
    if (byCode) return byCode(error.params);
    const text = typeof serverMessage === "string" ? serverMessage : "";
    if (PASSTHROUGH.some((pattern) => pattern.test(text))) return text;
    for (const [ pattern, message ] of PATTERNS) {
        if (pattern.test(text)) return message;
    }
    const override = statusMessages[ status ];
    if (override) return override;
    if (status === 0) return "No pudimos conectar con el servidor. Revisa tu conexión a internet.";
    if (status === 400 || status === 422) return "Revisa los datos ingresados e inténtalo de nuevo.";
    if (status === 401) return "Tu sesión expiró. Inicia sesión de nuevo.";
    if (status === 403) return "No tienes permiso para realizar esta acción.";
    if (status === 404) return "No encontramos lo que buscas.";
    if (status === 423) return "La cuenta está bloqueada temporalmente por demasiados intentos. Inténtalo más tarde.";
    if (status === 409) return "La acción entra en conflicto con el estado actual. Actualiza la página e inténtalo de nuevo.";
    if (status === 413) return "El contenido enviado es demasiado grande.";
    if (status === 429) return "Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.";
    if (status >= 500) return "Ocurrió un error en el servidor. Inténtalo de nuevo más tarde.";
    return "No pudimos completar la acción. Inténtalo de nuevo.";
}
