"use client";

import PageLayout from "@/src/components/PageLayout";
import { PageHeader } from "@/src/components/PageHeader";
import { EmptyState } from "@/src/components/EmptyState";
import { UsersView } from "@/src/components/Admin/UsersView";
import { useAuthContext } from "@/src/providers/AuthContext";
import { NAV_ICONS } from "@/src/config/icons";
import { isSuperAdmin } from "@/src/types/User";
import { useTranslations } from "next-intl";

export default function AdminUsersPage() {
    const t = useTranslations("Admin");
    const { user } = useAuthContext();
    return (
        <PageLayout>
            {isSuperAdmin(user?.role) ? (
                <UsersView />
            ) : (
                <>
                <PageHeader
                    title={t("title")}
                    subtitle={t("subtitle")}
                />
                <EmptyState
                    icon={NAV_ICONS.users}
                    title={t("noAccess")}
                    sub={t("noAccessSub")}
                />
                </>
            )}
        </PageLayout>
    );
}
