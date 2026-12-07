import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { LegalPage, legalMetadata } from "@/src/components/Legal/LegalPage";
import type { Language } from "@/src/i18n/languages";

export async function generateMetadata(): Promise<Metadata> {
  return legalMetadata("patientTerms", "/patient-terms", await getLocale() as Language);
}

export default function PatientTermsPage() {
  return <LegalPage doc="patientTerms" />;
}
