import type { Language } from "./languages";

/**
 * The text of each message template per language, for previews and the email/SMS bodies the Portal sends.
 * `template` mirrors the approved WhatsApp content; `textTemplate` is the email/SMS text where it differs
 * (`{{9}}` is the consent document URL); the welcome mirrors the Server's catalog (`welcome.text`).
 * Kept out of the JSON messages because ICU reads `{{1}}` as syntax.
 */
export interface TemplateText {
    template: string;
    textTemplate?: string;
    /** For templates whose text has no subject line of its own. */
    emailSubject?: string;
}

export type TemplateKey =
    | "PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL"
    | "PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_VIRTUAL"
    | "PATIENT_WELCOME_MESSAGE"
    | "PATIENT_CONSENT_DOCUMENT"
    | "PATIENT_PAYMENT_REMINDER";

export const TEMPLATE_TEXTS: Record<Language, Record<TemplateKey, TemplateText>> = {
    es: {
        PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL: {
            template: "Asunto: Recordatorio de cita\n\nBuen día {{1}}, espero que se encuentre muy bien.\n\nLe escribimos para recordarle su próxima cita presencial con {{2}}:\n\nFecha: {{3}}\n\nHora: {{4}}\n\nDirección: {{5}}\n\nInstrucciones: {{6}}\n\nLe recordamos cordialmente que el pago de la consulta debe estar gestionado y confirmado antes del inicio de la sesión.\n\nQuedamos a su disposición para cualquier duda. ¡Feliz día!",
        },
        PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_VIRTUAL: {
            template: "Asunto: Recordatorio de cita\n\nBuen día {{1}}, espero que se encuentre muy bien.\n\nLe escribimos para recordarle su próxima cita virtual con {{2}}:\n\nFecha: {{3}}\n\nHora: {{4}}\n\nEnlace de la reunión: {{5}}\n\nLe recordamos cordialmente que el pago de la consulta debe estar gestionado y confirmado antes del inicio de la sesión.\n\nQuedamos a su disposición para cualquier duda. ¡Feliz día!",
        },
        PATIENT_WELCOME_MESSAGE: {
            template: "¡Hola {{1}}! Te damos la bienvenida a Patient Nova, la plataforma de recordatorios de citas de {{2}}. A través de este canal, podrás confirmar o cancelar tus próximas citas de forma rápida. Te recordamos que el pago de la consulta se realiza antes de asistir a tu cita. Banco: {{3}} Número de cuenta: {{4}} A nombre de: {{5}} Cédula: {{6}} Llave: {{7}} Por favor, descarga y completa este documento de consentimiento adjunto en este mensaje antes de tu primera consulta. ¡Muchas gracias!",
            textTemplate: "¡Hola {{1}}!\n\nTe damos la bienvenida a Patient Nova, la plataforma de recordatorios de citas de {{2}}. A través de este canal, podrás confirmar o cancelar tus próximas citas de forma rápida.\n\nTe recordamos que el pago de la consulta se realiza antes de asistir a tu cita.\n\nBanco: {{3}}\nNúmero de cuenta: {{4}}\nA nombre de: {{5}}\nCédula: {{6}}\nLlave: {{7}}\n\nPor favor, descarga y completa el documento de consentimiento antes de tu primera consulta:\n{{9}}\n\n¡Muchas gracias!",
            emailSubject: "Bienvenida: información para tu primera cita",
        },
        PATIENT_CONSENT_DOCUMENT: {
            template: "¡Hola {{1}}! Por favor, descarga y completa este documento de consentimiento adjunto en este mensaje antes de tu proxima consulta con {{2}}. ¡Muchas gracias!",
            textTemplate: "¡Hola {{1}}!\n\nPor favor, descarga y completa el documento de consentimiento antes de tu próxima consulta con {{2}}:\n{{9}}\n\n¡Muchas gracias!",
            emailSubject: "Documento de consentimiento",
        },
        PATIENT_PAYMENT_REMINDER: {
            template: "¡Hola {{1}}! Te recordamos que tienes un pago pendiente de ${{2}}. Puedes cancelar con los datos siguientes: Banco: {{3}} Número de cuenta:  {{4}} A nombre de: {{5}} Cédula: {{6}} Llave: {{7}} ¡Muchas gracias!",
            textTemplate: "¡Hola {{1}}!\n\nTe recordamos que tienes un pago pendiente de ${{2}}.\n\nPuedes cancelar con los datos siguientes:\n\nBanco: {{3}}\nNúmero de cuenta: {{4}}\nA nombre de: {{5}}\nCédula: {{6}}\nLlave: {{7}}\n\n¡Muchas gracias!",
            emailSubject: "Recordatorio de pago",
        },
    },
    en: {
        PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL: {
            template: "Subject: Appointment reminder\n\nHello {{1}}, we hope you are well.\n\nThis is a reminder of your upcoming in-person appointment with {{2}}:\n\nDate: {{3}}\n\nTime: {{4}}\n\nAddress: {{5}}\n\nInstructions: {{6}}\n\nPlease note that payment for the session must be arranged and confirmed before it starts.\n\nFeel free to contact us with any questions. Have a great day!",
        },
        PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_VIRTUAL: {
            template: "Subject: Appointment reminder\n\nHello {{1}}, we hope you are well.\n\nThis is a reminder of your upcoming virtual appointment with {{2}}:\n\nDate: {{3}}\n\nTime: {{4}}\n\nMeeting link: {{5}}\n\nPlease note that payment for the session must be arranged and confirmed before it starts.\n\nFeel free to contact us with any questions. Have a great day!",
        },
        PATIENT_WELCOME_MESSAGE: {
            template: "Hello {{1}}! Welcome to Patient Nova, the appointment reminder platform of {{2}}. Through this channel you can quickly confirm or cancel your upcoming appointments. Please remember that payment for the session is made before your appointment. Bank: {{3}} Account number: {{4}} Account holder: {{5}} ID number: {{6}} Transfer key: {{7}} Please download and complete the consent document attached to this message before your first session. Thank you!",
            textTemplate: "Hello {{1}}!\n\nWelcome to Patient Nova, the appointment reminder platform of {{2}}. Through this channel you can quickly confirm or cancel your upcoming appointments.\n\nPlease remember that payment for the session is made before your appointment.\n\nBank: {{3}}\nAccount number: {{4}}\nAccount holder: {{5}}\nID number: {{6}}\nTransfer key: {{7}}\n\nPlease download and complete the consent document before your first session:\n{{9}}\n\nThank you!",
            emailSubject: "Welcome: information for your first appointment",
        },
        PATIENT_CONSENT_DOCUMENT: {
            template: "Hello {{1}}! Please download and complete the consent document attached to this message before your next session with {{2}}. Thank you!",
            textTemplate: "Hello {{1}}!\n\nPlease download and complete the consent document before your next session with {{2}}:\n{{9}}\n\nThank you!",
            emailSubject: "Consent document",
        },
        PATIENT_PAYMENT_REMINDER: {
            template: "Hello {{1}}! This is a reminder that you have a pending payment of ${{2}}. You can pay with these details: Bank: {{3}} Account number: {{4}} Account holder: {{5}} ID number: {{6}} Transfer key: {{7}} Thank you!",
            textTemplate: "Hello {{1}}!\n\nThis is a reminder that you have a pending payment of ${{2}}.\n\nYou can pay with these details:\n\nBank: {{3}}\nAccount number: {{4}}\nAccount holder: {{5}}\nID number: {{6}}\nTransfer key: {{7}}\n\nThank you!",
            emailSubject: "Payment reminder",
        },
    },
    fr: {
        PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL: {
            template: "Objet : Rappel de rendez-vous\n\nBonjour {{1}}, nous espérons que vous allez bien.\n\nNous vous rappelons votre prochain rendez-vous en personne avec {{2}} :\n\nDate : {{3}}\n\nHeure : {{4}}\n\nAdresse : {{5}}\n\nConsignes : {{6}}\n\nNous vous rappelons que le paiement de la séance doit être effectué et confirmé avant son début.\n\nN’hésitez pas à nous écrire pour toute question. Bonne journée!",
        },
        PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_VIRTUAL: {
            template: "Objet : Rappel de rendez-vous\n\nBonjour {{1}}, nous espérons que vous allez bien.\n\nNous vous rappelons votre prochain rendez-vous virtuel avec {{2}} :\n\nDate : {{3}}\n\nHeure : {{4}}\n\nLien de la rencontre : {{5}}\n\nNous vous rappelons que le paiement de la séance doit être effectué et confirmé avant son début.\n\nN’hésitez pas à nous écrire pour toute question. Bonne journée!",
        },
        PATIENT_WELCOME_MESSAGE: {
            template: "Bonjour {{1}}! Bienvenue sur Patient Nova, la plateforme de rappels de rendez-vous de {{2}}. Par ce canal, vous pourrez confirmer ou annuler rapidement vos prochains rendez-vous. Nous vous rappelons que le paiement de la séance se fait avant votre rendez-vous. Banque : {{3}} Numéro de compte : {{4}} Au nom de : {{5}} Numéro d’identité : {{6}} Clé de virement : {{7}} Veuillez télécharger et remplir le document de consentement joint à ce message avant votre première séance. Merci beaucoup!",
            textTemplate: "Bonjour {{1}}!\n\nBienvenue sur Patient Nova, la plateforme de rappels de rendez-vous de {{2}}. Par ce canal, vous pourrez confirmer ou annuler rapidement vos prochains rendez-vous.\n\nNous vous rappelons que le paiement de la séance se fait avant votre rendez-vous.\n\nBanque : {{3}}\nNuméro de compte : {{4}}\nAu nom de : {{5}}\nNuméro d’identité : {{6}}\nClé de virement : {{7}}\n\nVeuillez télécharger et remplir le document de consentement avant votre première séance :\n{{9}}\n\nMerci beaucoup!",
            emailSubject: "Bienvenue : information pour votre premier rendez-vous",
        },
        PATIENT_CONSENT_DOCUMENT: {
            template: "Bonjour {{1}}! Veuillez télécharger et remplir le document de consentement joint à ce message avant votre prochaine séance avec {{2}}. Merci beaucoup!",
            textTemplate: "Bonjour {{1}}!\n\nVeuillez télécharger et remplir le document de consentement avant votre prochaine séance avec {{2}} :\n{{9}}\n\nMerci beaucoup!",
            emailSubject: "Document de consentement",
        },
        PATIENT_PAYMENT_REMINDER: {
            template: "Bonjour {{1}}! Nous vous rappelons qu’un paiement de {{2}} $ est en attente. Vous pouvez payer avec les coordonnées suivantes : Banque : {{3}} Numéro de compte : {{4}} Au nom de : {{5}} Numéro d’identité : {{6}} Clé de virement : {{7}} Merci beaucoup!",
            textTemplate: "Bonjour {{1}}!\n\nNous vous rappelons qu’un paiement de {{2}} $ est en attente.\n\nVous pouvez payer avec les coordonnées suivantes :\n\nBanque : {{3}}\nNuméro de compte : {{4}}\nAu nom de : {{5}}\nNuméro d’identité : {{6}}\nClé de virement : {{7}}\n\nMerci beaucoup!",
            emailSubject: "Rappel de paiement",
        },
    },
};
