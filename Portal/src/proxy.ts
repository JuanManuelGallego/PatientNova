import { NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { isLocalizedPath, routing } from "@/src/i18n/routing";

const handleI18nRouting = createMiddleware(routing);

export const PROTECTED_PATHS = [
  "/dashboard",
  "/patients",
  "/appointments",
  "/calendar",
  "/reminders",
  "/settings",
  "/medical-records",
  "/requests",
  "/activity",
  "/admin/users",
];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // A page's preview image is served as is; the page itself chooses which one it links.
  if (isLocalizedPath(pathname) && !pathname.endsWith("/opengraph-image")) return handleI18nRouting(req);

  const isProtected = PROTECTED_PATHS.some((p) => pathname.startsWith(p));
  if (!isProtected) return NextResponse.next();

  // Presence of the access token cookie is the fast, edge-safe check.
  // Full validity is still verified server-side on every API call, and
  // client-side via AuthGuard → /auth/me.
  const token = req.cookies.get("token")?.value;
  if (!token) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("from", pathname + req.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/patients/:path*",
    "/appointments/:path*",
    "/calendar/:path*",
    "/reminders/:path*",
    "/settings/:path*",
    "/medical-records/:path*",
    "/requests/:path*",
    "/activity/:path*",
    "/admin/users/:path*",
    "/",
    "/(es|en|fr)",
    "/(es|en|fr)/:path*",
    "/reserva-en-linea",
    "/recordatorios",
    "/historia-clinica",
    "/preguntas-frecuentes",
    "/privacy-policy",
    "/terms-of-service",
    "/patient-terms",
  ],
};
