import type { PortalAppointment } from "@/src/types/PortalBooking";
import { localDayOf } from "@/src/utils/publicBooking";
import { saveFile } from "@/src/utils/saveFile";

const CRLF = "\r\n";
const MAX_LINE_OCTETS = 75;
const encoder = new TextEncoder();

const icsDate = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

const escapeText = (value: string) =>
    value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

function foldLine(line: string): string {
    const parts: string[] = [];
    let current = "";
    let octets = 0;
    for (const char of line) {
        const size = encoder.encode(char).length;
        if (octets + size > MAX_LINE_OCTETS) {
            parts.push(current);
            current = " ";
            octets = 1;
        }
        current += char;
        octets += size;
    }
    parts.push(current);
    return parts.join(CRLF);
}

function placeOf(appointment: PortalAppointment): string | null {
    const { location, meeting } = appointment;
    if (meeting?.status === "ready") return meeting.url;
    if (!location) return null;
    return location.address ? `${location.name}, ${location.address}` : location.name;
}

/** The page's words for the event: its title and the note while the video call link is pending. */
export interface IcsText {
    summary: string;
    pendingLink: string;
}

function descriptionOf(appointment: PortalAppointment, text: IcsText): string | null {
    const notes = [
        appointment.type?.name,
        appointment.meeting?.status === "pending" ? text.pendingLink : null,
        appointment.location?.instructions,
    ];
    return notes.filter(Boolean).join("\n") || null;
}

export function buildAppointmentIcs(appointment: PortalAppointment, text: IcsText, now = new Date()): string {
    const place = placeOf(appointment);
    const description = descriptionOf(appointment, text);
    const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Patient Nova//Reserva en linea//ES",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        `UID:${appointment.id}@patientnova.net`,
        `DTSTAMP:${icsDate(now.toISOString())}`,
        `DTSTART:${icsDate(appointment.startUtc)}`,
        `DTEND:${icsDate(appointment.endUtc)}`,
        `SUMMARY:${escapeText(text.summary)}`,
        ...(place ? [ `LOCATION:${escapeText(place)}` ] : []),
        ...(description ? [ `DESCRIPTION:${escapeText(description)}` ] : []),
        "END:VEVENT",
        "END:VCALENDAR",
    ];
    return lines.map(foldLine).join(CRLF) + CRLF;
}

/** `fileName` turns the appointment's day (`YYYY-MM-DD` in `timezone`) into the file's name. */
export function downloadAppointmentIcs(appointment: PortalAppointment, text: IcsText & { fileName: (day: string) => string }, timezone: string): void {
    const blob = new Blob([ buildAppointmentIcs(appointment, text) ], { type: "text/calendar;charset=utf-8" });
    void saveFile(blob, text.fileName(localDayOf(appointment.startUtc, timezone)));
}
