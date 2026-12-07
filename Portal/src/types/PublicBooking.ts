import type { Language } from "@/src/i18n/languages";

export type LoginChannel = "EMAIL" | "WHATSAPP";

export interface PublicProvider {
    displayName: string;
    jobTitle: string | null;
    specialty: string | null;
    bio: string | null;
    phone: string | null;
    whatsapp: string | null;
    legal: { name: string; privacyContact: string | null; contactHours: string | null } | null;
    hasAvatar: boolean;
    hasLogo: boolean;
    timezone: string;
    /** The provider's: booking pages are shown in it. */
    language: Language;
    bookingOpen: boolean;
    indexable: boolean;
    approvalRequired: boolean;
    selfServe: boolean;
    whatsappConfirmation: boolean;
    reschedulePolicy: ReschedulePolicy | null;
    lastBookableDate: string;
    types: PublicAppointmentType[];
    locations: PublicLocation[];
}

export interface ReschedulePolicy {
    maxReschedules: number;
    minNoticeHours: number;
}

export interface PublicAppointmentType {
    id: string;
    name: string;
    description: string | null;
    durationMinutes: number;
    price: number | null;
}

export interface PublicLocation {
    id: string;
    name: string;
    address: string | null;
    isVirtual: boolean;
}

export interface PublicSlot {
    startUtc: string;
    endUtc: string;
}

export interface PublicSlots {
    timezone: string;
    slots: PublicSlot[];
}
