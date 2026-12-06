import { ACTION_ICONS } from "@/src/config/icons";
import { useTranslations } from "next-intl";

export const PW_RULES = [
    { label: "minLength", test: (p: string) => p.length >= 8 },
    { label: "upper", test: (p: string) => /[A-Z]/.test(p) },
    { label: "lower", test: (p: string) => /[a-z]/.test(p) },
    { label: "digit", test: (p: string) => /[0-9]/.test(p) },
    {
        label: "symbol",
        test: (p: string) => /[!@#$%^&*(),.?":{}|<>]/.test(p),
    },
] as const;

export const meetsPasswordRules = (p: string) => PW_RULES.every((r) => r.test(p));

export function PasswordRules({ password, id }: { password: string; id?: string }) {
    const t = useTranslations("Settings.passwordRules");
    return (
        <div
            id={id}
            data-testid="password-rules"
            style={{ background: "var(--c-gray-50)", borderRadius: "var(--r-lg)", padding: "12px 14px" }}
        >
            <div
                style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: "var(--c-gray-500)",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    marginBottom: 8,
                }}
            >
                {t("title")}
            </div>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {PW_RULES.map((r) => {
                    const ok = r.test(password);
                    return (
                        <li
                            key={r.label}
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 7,
                                fontSize: 12,
                                color: ok ? "var(--c-success)" : "var(--c-gray-500)",
                                marginBottom: 5,
                            }}
                        >
                            <span style={{ fontWeight: 700 }} aria-hidden="true">
                                {ok ? <ACTION_ICONS.confirm size={12} /> : "○"}
                            </span>
                            <span>
                                {t(r.label)}
                                <span className="sr-only">{ok ? t("met") : t("pending")}</span>
                            </span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
