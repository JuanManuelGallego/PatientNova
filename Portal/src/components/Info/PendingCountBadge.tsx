import { useTranslations } from "next-intl";

export function PendingCountBadge({ count, testId, className = "", announce = true }: {
    count: number; testId: string; className?: string; announce?: boolean;
}) {
    const t = useTranslations("Shell");
    if (count <= 0) return null;
    return (
        <span className={`nav-badge ${className}`.trim()} data-testid={testId} aria-hidden={announce ? undefined : true}>
            <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
            {announce && <span className="sr-only">{t("pending", { count })}</span>}
        </span>
    );
}
