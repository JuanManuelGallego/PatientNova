import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { LegalPage, legalMetadata } from "@/src/components/Legal/LegalPage";
import type { Language } from "@/src/i18n/languages";

export async function generateMetadata(): Promise<Metadata> {
  return legalMetadata("terms", "/terms-of-service", await getLocale() as Language);
}

export default function TermsOfServicePage() {
  return <LegalPage doc="terms" />;
}
