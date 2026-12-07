import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WEB_MANIFEST_PATH } from "@/src/config/webManifest";
import ServiceWorkerRegistrar from "@/src/components/ServiceWorkerRegistrar";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Login");
  return {
    title: t("metaTitle"),
    robots: { index: false, follow: true },
    manifest: WEB_MANIFEST_PATH,
  };
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ServiceWorkerRegistrar />
      {children}
    </>
  );
}
