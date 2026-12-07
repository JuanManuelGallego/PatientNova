"use client";

import { useId, type Ref } from "react";
import { useTranslations } from "next-intl";
import { CountryCodeInput } from "@/src/components/CountryCodeInput";
import { CHANNEL_ICONS } from "@/src/config/icons";
import type { BookingContactChoice } from "@/src/types/PortalBooking";
import styles from "./Portal.module.css";

export type ConfirmationChannel = BookingContactChoice["channel"];

const CHANNEL_KEYS = { EMAIL: "email", WHATSAPP: "whatsapp" } as const satisfies Record<ConfirmationChannel, string>;

interface ContactChoiceFieldProps {
    channels: ConfirmationChannel[];
    channel: ConfirmationChannel;
    email: string;
    whatsapp: string;
    invalid: boolean;
    inputRef: Ref<HTMLInputElement>;
    onChannel: (channel: ConfirmationChannel) => void;
    onEmail: (value: string) => void;
    onWhatsapp: (value: string) => void;
    onTouched: () => void;
}

export function ContactChoiceField({ channels, channel, email, whatsapp, invalid, inputRef, onChannel, onEmail, onWhatsapp, onTouched }: ContactChoiceFieldProps) {
    const t = useTranslations("PublicBooking.contact");
    const ids = useId();
    const errorId = `${ids}-contact-error`;
    const formatId = `${ids}-whatsapp-format`;
    const describedBy = invalid ? errorId : undefined;
    return (
        <>
            {channels.length > 1 && (
                <div role="group" aria-labelledby={`${ids}-channels`}>
                    <p id={`${ids}-channels`} className={styles.channelLabel}>{t("channelLabel")}</p>
                    <div className={styles.channels}>
                        {channels.map((c) => {
                            const Icon = CHANNEL_ICONS[ c ];
                            return (
                                <button key={c} type="button" className={styles.channel} aria-pressed={c === channel} onClick={() => onChannel(c)}>
                                    <Icon size={18} aria-hidden="true" />
                                    {t(CHANNEL_KEYS[ c ])}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
            {channel === "EMAIL" ? (
                <div>
                    <label className="form-label">
                        {t("emailLabel")}
                        <input ref={inputRef} className="form-input" type="email" name="email" autoComplete="email" inputMode="email" required maxLength={254}
                            aria-invalid={invalid || undefined} aria-describedby={describedBy}
                            value={email} onChange={(e) => onEmail(e.target.value)} onBlur={onTouched} />
                    </label>
                    {invalid && <span id={errorId} className={styles.fieldError}>{t("emailError")}</span>}
                </div>
            ) : (
                <div>
                    <div className="form-label">
                        <label htmlFor={`${ids}-whatsapp`}>{t("whatsappLabel")}</label>
                        <CountryCodeInput ref={inputRef} id={`${ids}-whatsapp`} name="whatsapp" autoComplete="tel"
                            aria-invalid={invalid || undefined} aria-describedby={[ formatId, describedBy ].filter(Boolean).join(" ")}
                            value={whatsapp} onChange={onWhatsapp} onBlur={onTouched} />
                    </div>
                    <span id={formatId} className={styles.fieldHint}>{t("whatsappExample")}</span>
                    {invalid && <span id={errorId} className={styles.fieldError}>{t("phoneError")}</span>}
                </div>
            )}
        </>
    );
}
