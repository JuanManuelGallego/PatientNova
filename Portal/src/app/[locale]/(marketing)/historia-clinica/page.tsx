import type { Metadata } from "next";
import { useMessages, useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { FeaturePage } from "@/src/components/Landing/FeaturePage";
import type { Language } from "@/src/i18n/languages";
import type { LocalizedPath } from "@/src/i18n/routing";
import { pageMetadata } from "@/src/utils/seo/pageMetadata";

const PATH: LocalizedPath = "/historia-clinica";

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("Marketing.records");
    return pageMetadata({ language: await getLocale() as Language, path: PATH, title: t("metaTitle"), description: t("metaDescription") });
}

export default function ClinicalRecordPage() {
    const t = useTranslations("Marketing.records");
    const s = useMessages().Marketing.records.sections;
    return (
        <FeaturePage
            path={PATH}
            badge={t("badge")}
            title={t("title")}
            intro={t("intro")}
            sections={[ { ...s.individual, shot: "medicalRecord" }, s.family, s.notes, s.data ]}
        />
    );
}
