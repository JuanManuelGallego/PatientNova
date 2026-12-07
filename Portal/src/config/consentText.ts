import type { Language } from "@/src/i18n/languages";
import type { PublicProvider } from "@/src/types/PublicBooking";

type Provider = Pick<PublicProvider, "displayName" | "phone" | "whatsapp" | "legal">;

interface ConsentWords {
    or: string;
    controllerLine: (controller: string, privacyContact: string | null) => string;
    sensitiveData: string;
    notice: (controller: string, contact: string) => string;
    label: { lead: string; terms: string; join: string; policy: string; tail: string };
    authorization: (controller: string) => string;
    access: (controller: string) => string;
}

/**
 * The one source of the patient's authorization text, in each language a booking page is shown in. Any change here
 * must bump `PRIVACY_POLICY_VERSION` on the server and add the new text to `docs/legal/versions/`: consent rows store
 * the version and the language, not the wording.
 */
const WORDS: Record<Language, ConsentWords> = {
    es: {
        or: " o ",
        controllerLine: (controller, privacyContact) =>
            `Responsable del tratamiento: ${controller}${privacyContact ? `, ${privacyContact}` : ""}. Patient Nova opera este portal como su encargado. Puedes conocer, actualizar y rectificar tus datos o revocar esta autorización cuando quieras.`,
        sensitiveData: "Los datos de salud son datos sensibles: no estás obligado a autorizar su tratamiento.",
        notice: (controller, contact) =>
            `Este portal es voluntario; si prefieres no usarlo, puedes pedir y gestionar tu cita directamente con ${controller}${contact ? ` en ${contact}` : ""}, sin penalización.`,
        label: {
            lead: "Acepto las",
            terms: "Condiciones del portal",
            join: "y la",
            policy: "Política de privacidad",
            tail: ", incluido el tratamiento de mis datos de salud.",
        },
        authorization: (controller) =>
            `Autorizo expresamente a ${controller} a tratar mis datos de identificación y contacto y los datos de salud que revelen mis citas, para gestionar mis citas y solicitudes en este portal y enviarme sus avisos por los canales autorizados.`,
        access: (controller) =>
            `Al reservar pides a ${controller} que use este contacto para enviarte, mediante Patient Nova, el enlace de confirmación.`,
    },
    en: {
        or: " or ",
        controllerLine: (controller, privacyContact) =>
            `Data controller: ${controller}${privacyContact ? `, ${privacyContact}` : ""}. Patient Nova operates this portal as its processor. You can access, update and correct your data or revoke this authorization at any time.`,
        sensitiveData: "Health data is sensitive data: you are not required to authorize its processing.",
        notice: (controller, contact) =>
            `This portal is optional; if you prefer not to use it, you can request and manage your appointment directly with ${controller}${contact ? ` at ${contact}` : ""}, without penalty.`,
        label: {
            lead: "I accept the",
            terms: "Portal terms",
            join: "and the",
            policy: "Privacy policy",
            tail: ", including the processing of my health data.",
        },
        authorization: (controller) =>
            `I expressly authorize ${controller} to process my identification and contact data and the health data my appointments reveal, to manage my appointments and requests on this portal and to send me its notices through the authorized channels.`,
        access: (controller) =>
            `By booking, you ask ${controller} to use this contact to send you the confirmation link through Patient Nova.`,
    },
    fr: {
        or: " ou ",
        controllerLine: (controller, privacyContact) =>
            `Responsable du traitement : ${controller}${privacyContact ? `, ${privacyContact}` : ""}. Patient Nova exploite ce portail à titre de sous-traitant. Vous pouvez consulter, mettre à jour et rectifier vos renseignements ou révoquer cette autorisation en tout temps.`,
        sensitiveData: "Les renseignements de santé sont des renseignements sensibles : vous n’êtes pas obligé d’en autoriser le traitement.",
        notice: (controller, contact) =>
            `Ce portail est facultatif; si vous préférez ne pas l’utiliser, vous pouvez demander et gérer votre rendez-vous directement auprès de ${controller}${contact ? ` (${contact})` : ""}, sans pénalité.`,
        label: {
            lead: "J’accepte les",
            terms: "Conditions du portail",
            join: "et la",
            policy: "Politique de confidentialité",
            tail: ", y compris le traitement de mes renseignements de santé.",
        },
        authorization: (controller) =>
            `J’autorise expressément ${controller} à traiter mes renseignements d’identification et mes coordonnées ainsi que les renseignements de santé que révèlent mes rendez-vous, afin de gérer mes rendez-vous et mes demandes sur ce portail et de m’envoyer ses avis par les canaux autorisés.`,
        access: (controller) =>
            `En réservant, vous demandez à ${controller} d’utiliser ce moyen de contact pour vous envoyer, par l’intermédiaire de Patient Nova, le lien de confirmation.`,
    },
};

export function controllerName(provider: Provider): string {
    return provider.legal?.name ?? provider.displayName;
}

function directContact(provider: Provider, language: Language): string {
    const ways = [ provider.phone, provider.whatsapp && provider.whatsapp !== provider.phone ? `WhatsApp ${provider.whatsapp}` : null ]
        .filter((way): way is string => !!way)
        .join(WORDS[ language ].or);
    const hours = provider.legal?.contactHours;
    return [ ways, hours ].filter(Boolean).join(", ");
}

export function controllerLine(provider: Provider, language: Language): string {
    return WORDS[ language ].controllerLine(controllerName(provider), provider.legal?.privacyContact ?? null);
}

export function sensitiveDataLine(language: Language): string {
    return WORDS[ language ].sensitiveData;
}

export function consentNotice(provider: Provider, language: Language): string {
    return WORDS[ language ].notice(controllerName(provider), directContact(provider, language));
}

export function consentLabelParts(language: Language): ConsentWords[ "label" ] {
    return WORDS[ language ].label;
}

export function consentLabel(language: Language): string {
    const { lead, terms, join, policy, tail } = WORDS[ language ].label;
    return `${lead} ${terms} ${join} ${policy}${tail}`;
}

export function authorizationDetail(provider: Provider, language: Language): string {
    return WORDS[ language ].authorization(controllerName(provider));
}

export function accessNotice(provider: Provider, language: Language): string {
    return WORDS[ language ].access(controllerName(provider));
}
