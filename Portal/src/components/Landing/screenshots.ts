import type { StaticImageData } from "next/image";
import calendar from "@/src/assets/screenshots/calendar.png";
import requests from "@/src/assets/screenshots/requests.png";
import bookingAvailability from "@/src/assets/screenshots/booking-availability.png";
import reminders from "@/src/assets/screenshots/reminders.png";
import medicalRecord from "@/src/assets/screenshots/medical-record.png";

/** A product screenshot; its alt text and caption are `Marketing.shots.<name>`. */
export interface Screenshot {
    src: StaticImageData | string;
    width: number;
    height: number;
    bare?: boolean;
}

export const SCREENSHOTS = {
    calendar: { src: calendar, width: 2880, height: 1800 },
    requests: { src: requests, width: 2360, height: 1200 },
    bookingAvailability: { src: bookingAvailability, width: 1440, height: 1568, bare: true },
    reminders: { src: reminders, width: 2360, height: 1800 },
    medicalRecord: { src: medicalRecord, width: 2360, height: 1800 },
} satisfies Record<string, Screenshot>;

export type ScreenshotName = keyof typeof SCREENSHOTS;
