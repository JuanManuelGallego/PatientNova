// @vitest-environment node
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { config, proxy } from "@/src/proxy";
import { NAV_GROUPS } from "@/src/config/navigation";

describe("login redirect", () => {
  it.each([
    "/patients",
    "/patients?search=Ana%20P%C3%A9rez&page=2&status=ACTIVE&status=INACTIVE",
  ])("preserves the return URL %s without an access cookie", (path) => {
    const response = proxy(new NextRequest(`https://patientnova.net${path}`));
    const location = new URL(response.headers.get("location")!);

    expect(response.status).toBe(307);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe(path);
  });
});

describe("public booking pages", () => {
  it("are never matched or redirected (anonymous patients have no provider cookie)", () => {
    expect(config.matcher.some((m) => m.startsWith("/book"))).toBe(false);
    const response = proxy(new NextRequest("https://patientnova.net/book/dra-maria"));
    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBe(200);
  });
});

describe("confirmation link", () => {
  it("/book/confirmar is not matched or redirected", () => {
    expect(config.matcher.some((m) => m.startsWith("/book"))).toBe(false);
    const response = proxy(new NextRequest("https://patientnova.net/book/confirmar/abc"));
    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBe(200);
  });
});

describe("provider navigation", () => {
  const paths = NAV_GROUPS.flatMap((g) => g.items).map((i) => i.path);

  it.each(paths)("%s is matched by the proxy", (path) => {
    expect(config.matcher).toContain(`${path}/:path*`);
  });

  it("sends /activity without a cookie to login", () => {
    const response = proxy(new NextRequest("https://patientnova.net/activity"));
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe("/activity");
  });

  it("sends /admin/users without a cookie to login", () => {
    const response = proxy(new NextRequest("https://patientnova.net/admin/users"));
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe("/admin/users");
  });
});


describe("installing the app", () => {
  it.each([
    "/app.webmanifest",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/icons/icon-maskable-512.png",
    "/apple-icon.png",
  ])("%s is served to anonymous requests (the browser fetches it without the session cookie)", (path) => {
    expect(config.matcher.some((m) => (m === "/" ? path === "/" : path.startsWith(m.replace("/:path*", ""))))).toBe(false);
    const response = proxy(new NextRequest(`https://patientnova.net${path}`));
    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBe(200);
  });
});

describe("localized marketing pages", () => {
  const request = (path: string, headers: Record<string, string> = {}) =>
    proxy(new NextRequest(`https://patientnova.net${path}`, { headers }));

  it("keeps a Spanish page at its unprefixed URL for a Spanish or unknown browser", () => {
    for (const headers of [ {}, { "accept-language": "es-CO,es;q=0.9" } ] as Record<string, string>[]) {
      const response = request("/recordatorios", headers);
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("x-middleware-rewrite")).toMatch(/\/es\/recordatorios$/);
    }
  });

  it("sends an English browser from the Spanish URL to the English page", () => {
    const response = request("/recordatorios", { "accept-language": "en-US,en;q=0.9" });
    expect(new URL(response.headers.get("location")!).pathname).toBe("/en/reminders");
  });

  it("lets the language cookie win over the browser", () => {
    const response = request("/recordatorios", { "accept-language": "en-US", cookie: "NEXT_LOCALE=es" });
    expect(response.headers.get("location")).toBeNull();
  });

  it("serves the French slug from the page's file and names every version in a Link header", () => {
    const response = request("/fr/rappels");
    expect(response.headers.get("x-middleware-rewrite")).toMatch(/\/fr\/recordatorios$/);
    expect(response.headers.get("link")).toContain('hreflang="en"');
  });

  it("drops the Spanish prefix", () => {
    expect(new URL(request("/es/recordatorios").headers.get("location")!).pathname).toBe("/recordatorios");
  });

  it("leaves the provider app, booking pages and preview images to their own rules", () => {
    expect(new URL(request("/reminders").headers.get("location")!).pathname).toBe("/login");
    expect(request("/en/opengraph-image").headers.get("x-middleware-rewrite")).toBeNull();
    expect(request("/book/dra-ana", { "accept-language": "en" }).headers.get("location")).toBeNull();
  });
});
