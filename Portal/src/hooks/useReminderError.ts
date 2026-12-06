import { useTranslations } from "next-intl";
import type { Reminder } from "@/src/types/Reminder";

const TWILIO_PREFIX = "twilio:";
const OWN_CODES = { "delivery:timeout": "deliveryTimeout", "send:not-enqueued": "notEnqueued" } as const;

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
    if (errorCode && isOwnCode(errorCode)) return t(OWN_CODES[ errorCode ]);
    return error || null;
  };
}
