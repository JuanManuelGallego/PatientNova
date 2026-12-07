import { useTranslations } from "next-intl";

export function AttentionDot({ testId }: { testId: string }) {
    const t = useTranslations("Shell");
    return (
        <span className="nav-dot" data-testid={testId}>
            <span className="sr-only">{t("needsAttention")}</span>
        </span>
    );
}
