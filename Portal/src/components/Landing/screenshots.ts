import type { StaticImageData } from "next/image";
import type { Language } from "@/src/i18n/languages";
import esCalendar from "@/src/assets/screenshots/es/calendar.png";
import esRequests from "@/src/assets/screenshots/es/requests.png";
import esBookingAvailability from "@/src/assets/screenshots/es/booking-availability.png";
import esReminders from "@/src/assets/screenshots/es/reminders.png";
import esMedicalRecord from "@/src/assets/screenshots/es/medical-record.png";
import enCalendar from "@/src/assets/screenshots/en/calendar.png";
import enRequests from "@/src/assets/screenshots/en/requests.png";
import enBookingAvailability from "@/src/assets/screenshots/en/booking-availability.png";
import enReminders from "@/src/assets/screenshots/en/reminders.png";
import enMedicalRecord from "@/src/assets/screenshots/en/medical-record.png";
import frCalendar from "@/src/assets/screenshots/fr/calendar.png";
import frRequests from "@/src/assets/screenshots/fr/requests.png";
import frBookingAvailability from "@/src/assets/screenshots/fr/booking-availability.png";
import frReminders from "@/src/assets/screenshots/fr/reminders.png";
import frMedicalRecord from "@/src/assets/screenshots/fr/medical-record.png";

/** A product screenshot; its alt text and caption are `Marketing.shots.<name>`. Every language's capture has the same size. */
export interface Screenshot {
    width: number;
    height: number;
    bare?: boolean;
}

export const SCREENSHOTS = {
    calendar: { width: 2880, height: 1800 },
    requests: { width: 2360, height: 1200 },
    bookingAvailability: { width: 1440, height: 1568, bare: true },
    reminders: { width: 2360, height: 1800 },
    medicalRecord: { width: 2360, height: 1800 },
} satisfies Record<string, Screenshot>;

export type ScreenshotName = keyof typeof SCREENSHOTS;

/** Each language's captures, taken from an account seeded in that language (`pnpm run screenshots`). */
export const SCREENSHOT_SOURCES: Record<Language, Record<ScreenshotName, StaticImageData | string>> = {
    es: { calendar: esCalendar, requests: esRequests, bookingAvailability: esBookingAvailability, reminders: esReminders, medicalRecord: esMedicalRecord },
    en: { calendar: enCalendar, requests: enRequests, bookingAvailability: enBookingAvailability, reminders: enReminders, medicalRecord: enMedicalRecord },
    fr: { calendar: frCalendar, requests: frRequests, bookingAvailability: frBookingAvailability, reminders: frReminders, medicalRecord: frMedicalRecord },
};
