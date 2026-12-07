import { useTranslations } from "next-intl";
import type { PublicProvider } from "@/src/types/PublicBooking";
import { fmtPhone, whatsappUrl } from "@/src/utils/publicBooking";
import styles from "./BookingFlow.module.css";

type Provider = Pick<PublicProvider, "displayName" | "phone" | "whatsapp">;

export function ProviderContactNotice({ provider }: { provider: Provider }) {
    const t = useTranslations("PublicBooking.providerContact");
    const { phone, whatsapp } = provider;
    if (!phone && !whatsapp) return null;
    return (
        <div className={styles.contactNotice} data-testid="provider-contact">
            <p className={styles.quiet}>{t("lead", { name: provider.displayName })}</p>
            <p className={styles.contactLinks}>
                {phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{t("call", { phone: fmtPhone(phone) })}</a>}
                {whatsapp && <a href={whatsappUrl(whatsapp)} target="_blank" rel="noopener noreferrer">{t("writeWhatsapp")}</a>}
            </p>
        </div>
    );
}
