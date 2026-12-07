import { useTranslations } from "next-intl";
import type { IcsText } from "@/src/utils/appointmentCalendar";

/** The calendar file's words in the page's language. */
export function useCalendarFileText(providerName: string): IcsText & { fileName: (day: string) => string } {
    const t = useTranslations("PublicBooking");
    return {
        summary: t("calendarFile.summary", { name: providerName }),
        pendingLink: t("meetingPending"),
        fileName: (day) => t("calendarFile.name", { day }),
    };
}
