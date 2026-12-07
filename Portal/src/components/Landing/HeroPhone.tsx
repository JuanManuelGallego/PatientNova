import { MessageCircle } from "lucide-react";
import { useMessages, useTranslations } from "next-intl";

const DAYS = [ "17", "18", "19", "20" ];
const SELECTED_DAY = 1;
const SELECTED_TIME = 1;

/** Mirrors the booking flow by hand, with made-up data (see AGENTS.md on marketing screenshots). */
export function HeroPhone() {
    const t = useTranslations("Marketing.hero");
    const { weekdays, times } = useMessages().Marketing.hero;
    return (
        <div className="hero-phone" role="img" aria-label={t("label")}>
            <div className="hero-phone__device">
                <div className="hero-phone__screen">
                    <div className="hero-phone__notch" />
                    <div className="hero-phone__provider">
                        <span className="hero-phone__avatar">NR</span>
                        <span>
                            <span className="hero-phone__name">{t("provider")}</span>
                            <span className="hero-phone__role">{t("role")}</span>
                        </span>
                    </div>
                    <p className="hero-phone__step">{t("step")}</p>
                    <p className="hero-phone__label">{t("pickDay")}</p>
                    <div className="hero-phone__days">
                        {DAYS.map((day, i) => (
                            <span key={day} className="hero-phone__day" data-selected={i === SELECTED_DAY || undefined}>
                                <span className="hero-phone__weekday">{weekdays[ i ]}</span>
                                <span className="hero-phone__daynum">{day}</span>
                            </span>
                        ))}
                    </div>
                    <p className="hero-phone__label">{t("timesOf")}</p>
                    <div className="hero-phone__times">
                        {times.map((time, i) => (
                            <span key={time} className="hero-phone__time" data-selected={i === SELECTED_TIME || undefined}>
                                {time}
                            </span>
                        ))}
                    </div>
                    <div className="hero-phone__home" />
                </div>
            </div>
            <div className="hero-phone__message">
                <div className="hero-phone__message-head">
                    <span className="hero-phone__wa">
                        <MessageCircle size={13} strokeWidth={2.5} />
                    </span>
                    WhatsApp
                    <span className="hero-phone__message-time">{t("now")}</span>
                </div>
                <p className="hero-phone__message-text">{t("message")}</p>
            </div>
        </div>
    );
}
