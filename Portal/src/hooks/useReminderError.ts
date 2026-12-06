import { useTranslations } from "next-intl";
import type { Reminder } from "@/src/types/Reminder";

const TWILIO_PREFIX = "twilio:";
const EMAIL_PREFIX = "email:";
const OWN_CODES = {
  "delivery:timeout": "deliveryTimeout",
  "delivery:failed": "deliveryFailed",
  "send:not-enqueued": "notEnqueued",
  "send:invalid": "invalid",
  "send:failed": "sendFailed",
} as const;

const isOwnCode = (code: string): code is keyof typeof OWN_CODES => Object.hasOwn(OWN_CODES, code);

/** Why a reminder failed, worded from its `errorCode`; without one, its stored `error` (Spanish on older rows). */
export function useReminderError(): (reminder: Pick<Reminder, "error" | "errorCode">) => string | null {
  const t = useTranslations("ReminderErrors");
  return ({ error, errorCode }) => {
    if (errorCode?.startsWith(TWILIO_PREFIX)) {
      const code = errorCode.slice(TWILIO_PREFIX.length);
      const key = `twilio.${code}` as Parameters<typeof t>[0];
      if (t.has(key)) return t(key);
      return error || t("twilioUnknown", { code });
    }
    if (errorCode?.startsWith(EMAIL_PREFIX)) {
      const key = `email.${errorCode.slice(EMAIL_PREFIX.length)}` as Parameters<typeof t>[0];
      return t.has(key) ? t(key) : error || t("sendFailed");
    }
    if (errorCode && isOwnCode(errorCode)) return t(OWN_CODES[ errorCode ]);
    return error || null;
  };
}
