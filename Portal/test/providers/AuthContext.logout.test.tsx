import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuthContext } from "@/src/providers/AuthContext";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }) }));

const clearAppCaches = vi.fn().mockResolvedValue(undefined);
vi.mock("@/src/utils/appCaches", () => ({ clearAppCaches: () => clearAppCaches() }));

const fetchWithAuth = vi.fn();
vi.mock("@/src/api/base/fetchWithAuth", () => ({
  fetchWithAuth: (...a: unknown[]) => fetchWithAuth(...a),
  clearCsrfToken: vi.fn(),
}));

beforeEach(() => {
  clearAppCaches.mockClear();
  fetchWithAuth.mockReset();
  fetchWithAuth.mockResolvedValue(new Response(JSON.stringify({ success: false }), { status: 401 }));
});

describe("logout", () => {
  it("clears app caches even when the logout request rejects", async () => {
    const { result } = renderHook(() => useAuthContext(), { wrapper: AuthProvider });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    fetchWithAuth.mockRejectedValue(new Error("network"));
    await act(async () => { await result.current.logout().catch(() => undefined); });
    expect(clearAppCaches).toHaveBeenCalled();
  });
});

describe("language", () => {
  const signedIn = (language: string) =>
    fetchWithAuth.mockResolvedValue(new Response(JSON.stringify({ success: true, data: { id: "u1", language, timezone: "America/Bogota" } }), { status: 200 }));

  beforeEach(() => {
    refresh.mockClear();
    document.cookie = "NEXT_LOCALE=; path=/; max-age=0";
  });

  it("writes the provider's saved language to the cookie and renders the pages again in it", async () => {
    signedIn("en");
    renderHook(() => useAuthContext(), { wrapper: AuthProvider });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(document.cookie).toContain("NEXT_LOCALE=en");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the cookie already says it", async () => {
    document.cookie = "NEXT_LOCALE=fr; path=/";
    signedIn("fr");
    renderHook(() => useAuthContext(), { wrapper: AuthProvider });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(refresh).not.toHaveBeenCalled();
  });
});
