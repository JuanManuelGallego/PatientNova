import type { Metadata, Viewport } from "next";
import { DM_Sans } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Analytics } from "@vercel/analytics/next";
import { Providers } from "@/src/providers/Providers";
import { SITE_URL } from "@/src/config/site";
import { FORMAT_LOCALE, type Language } from "@/src/i18n/languages";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: [ "latin" ],
  weight: [ "400", "500", "600", "700" ],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  return {
    metadataBase: new URL(SITE_URL),
    title: t("title"),
    description: t("description"),
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // A localized page's language comes from its URL (set by the proxy); any other page's from the cookie or the browser.
  const language = await getLocale() as Language;
  return (
    <html lang={FORMAT_LOCALE[ language ]} className={dmSans.className}>
      <body>
        <NextIntlClientProvider>
          <Providers language={language}>
            {children}
          </Providers>
        </NextIntlClientProvider>
        <Analytics />
      </body>
    </html>
  );
}
