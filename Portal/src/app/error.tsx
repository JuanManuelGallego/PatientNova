"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { reportClientError } from "@/src/utils/observability/sentry";

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    const t = useTranslations("Errors");
    useEffect(() => {
        reportClientError(error);
    }, [ error ]);

    return (
        <div style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100vh",
            background: "var(--c-page-bg)",
            gap: 16,
            padding: 24,
        }}>
            <h2 style={{ fontSize: 20, fontWeight: 700, color: "var(--c-gray-900)" }}>
                {t("title")}
            </h2>
            <p style={{ color: "var(--c-gray-500)", fontSize: 14, textAlign: "center" }}>
                {error.message || t("unexpected")}
            </p>
            <button
                onClick={reset}
                style={{
                    padding: "8px 20px",
                    background: "var(--c-brand)",
                    color: "var(--c-white)",
                    border: "none",
                    borderRadius: "var(--r-md)",
                    cursor: "pointer",
                    fontWeight: 600,
                    fontSize: 14,
                }}
            >
                {t("retry")}
            </button>
        </div>
    );
}
