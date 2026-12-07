"use client";

import PageLayout from "@/src/components/PageLayout";
import { PageHeader } from "@/src/components/PageHeader";
import { SettingsNav } from "@/src/components/Settings/SettingsNav";
import { useTranslations } from "next-intl";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
    const t = useTranslations("Settings");
    return (
        <PageLayout>
            <PageHeader title={t("layoutTitle")} subtitle={t("layoutSubtitle")} style={{ marginBottom: 28 }} />
            <div className="settings-layout">
                <SettingsNav />
                <div className="settings-content">{children}</div>
            </div>
        </PageLayout>
    );
}
