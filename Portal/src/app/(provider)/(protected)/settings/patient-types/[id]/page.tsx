"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useFetchPatientTypes } from "@/src/api/patient-types/useFetchPatientTypes";
import { ErrorBanner } from "@/src/components/Info/ErrorBanner";
import { LoadingSpinner } from "@/src/components/LoadingSpinner";
import { TemplateEditor } from "@/src/components/PatientTypes/TemplateEditor";
import { settingsHref } from "@/src/config/navigation";
import { useAuthContext } from "@/src/providers/AuthContext";
import { isAdminRole } from "@/src/types/User";

export default function PatientTypeTemplatePage() {
    const t = useTranslations("Settings.patientTypes");
    const { id } = useParams<{ id: string }>();
    const { user } = useAuthContext();
    const { data, loading, error, refetch } = useFetchPatientTypes();
    const patientType = data?.find((type) => type.id === id);

    if (error) return <ErrorBanner msg={error} onRetry={refetch} />;
    if (!data && loading) return <div style={{ padding: 24, textAlign: "center" }}><LoadingSpinner /></div>;
    if (!patientType) {
        return (
            <div className="dash-empty" data-testid="template-not-found">
                <p className="dash-empty__text">{t("notFound")}</p>
                <Link href={settingsHref("patient-types")} className="btn-secondary">{t("backToList")}</Link>
            </div>
        );
    }
    return <TemplateEditor key={patientType.id} patientType={patientType} canEdit={isAdminRole(user?.role)} onSaved={() => refetch()} />;
}
