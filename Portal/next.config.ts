import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import { buildSecurityHeaders } from "./src/config/securityHeaders";
import { SERVICE_WORKER_HEADERS, SERVICE_WORKER_PATH } from "./src/config/serviceWorker";
import { assertApiUrlForBuild } from "./src/config/api";
import { uploadSourceMaps } from "./scripts/sentry-sourcemaps.mjs";

const nextConfig: NextConfig = {
  // Uploaded to Sentry and then deleted by scripts/sentry-sourcemaps.mjs (never served).
  productionBrowserSourceMaps: true,
  // Compile-time debug IDs (read by the Sentry SDK from `globalThis._debugIds`) match events to the
  // uploaded maps and change the chunk hashes, unlike rewriting chunks after the build.
  turbopack: { debugIds: true },
  compiler: {
    runAfterProductionCompile: async ({ distDir }) => uploadSourceMaps(distDir),
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "flagcdn.com",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({
          apiUrl: process.env.NEXT_PUBLIC_API_URL,
          sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
          isDev: process.env.NODE_ENV !== "production",
          enforceCsp: process.env.CSP_ENFORCE === "true",
        }),
      },
      { source: SERVICE_WORKER_PATH, headers: SERVICE_WORKER_HEADERS },
    ];
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) assertApiUrlForBuild(process.env.NEXT_PUBLIC_API_URL);
  return withNextIntl(nextConfig);
}
