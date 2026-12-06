import { FORMAT_LOCALE, type Language } from './languages.js';
import { messages } from './messages.js';

const TIME_OPTIONS: Record<Language, Intl.DateTimeFormatOptions> = {
  es: { hour: '2-digit', minute: '2-digit', hour12: true },
  en: { hour: 'numeric', minute: '2-digit', hour12: true },
  fr: { hour: 'numeric', minute: '2-digit', hour12: false },
};

export function formatDate(lang: Language, at: Date, timeZone: string, weekday = false): string {
  return new Intl.DateTimeFormat(FORMAT_LOCALE[ lang ], {
    ...(weekday && { weekday: 'long' }), day: 'numeric', month: 'long', year: 'numeric', timeZone,
  }).format(at);
}

export function formatDayMonth(lang: Language, at: Date, timeZone: string, weekday = false): string {
  return new Intl.DateTimeFormat(FORMAT_LOCALE[ lang ], {
    ...(weekday && { weekday: 'long' }), day: 'numeric', month: 'long', timeZone,
  }).format(at);
}

export function formatTime(lang: Language, at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(FORMAT_LOCALE[ lang ], { ...TIME_OPTIONS[ lang ], timeZone }).format(at);
}

export const formatWhen = (lang: Language, at: Date, timeZone: string) =>
  `${formatDate(lang, at, timeZone, true)}, ${formatTime(lang, at, timeZone)}`;

export function zoneLabel(lang: Language, timezone: string): string {
  const m = messages(lang);
  if (timezone === 'UTC') return m.zoneUtc;
  return m.zonePlace(m.zonePlaces[ timezone ] ?? timezone.split('/').pop()!.replace(/_/g, ' '));
}
