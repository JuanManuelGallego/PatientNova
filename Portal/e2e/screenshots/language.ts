export const SCREENSHOT_LANGUAGES = [ 'es', 'en', 'fr' ] as const;
export type ScreenshotLanguage = (typeof SCREENSHOT_LANGUAGES)[ number ];

/** `SCREENSHOT_LANGUAGE`: the captures are taken in it, from an account seeded in it (`db:seed-data -- --language=…`). */
export function screenshotLanguage(): ScreenshotLanguage {
  const value = process.env.SCREENSHOT_LANGUAGE || 'es';
  if (!(SCREENSHOT_LANGUAGES as readonly string[]).includes(value)) throw new Error(`SCREENSHOT_LANGUAGE must be one of ${SCREENSHOT_LANGUAGES.join(', ')}`);
  return value as ScreenshotLanguage;
}

export const SCREENSHOT_SETTINGS: Record<ScreenshotLanguage, { locale: string; timezone: string }> = {
  es: { locale: 'es-CO', timezone: 'America/Bogota' },
  en: { locale: 'en-US', timezone: 'America/New_York' },
  fr: { locale: 'fr-CA', timezone: 'America/Toronto' },
};
