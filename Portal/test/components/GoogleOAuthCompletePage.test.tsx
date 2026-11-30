import { render, screen, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GoogleOAuthCompletePage from "@/src/app/google/oauth-complete/page";
import { OAUTH_POPUP_CHANNEL_KEY } from "@/src/hooks/useGoogleOAuthPopup";

let params = new URLSearchParams();
const push = vi.fn();
const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  useSearchParams: () => params,
}));

describe("GoogleOAuthCompletePage", () => {
  afterEach(() => vi.unstubAllGlobals());

  beforeEach(() => {
    params = new URLSearchParams();
    push.mockReset();
    replace.mockReset();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("messages its opener and closes after successful authorization", async () => {
    vi.useFakeTimers();
    params = new URLSearchParams("success=true&returnPath=%2Fappointments");
    const opener = { postMessage: vi.fn() };
    Object.defineProperty(window, "opener", { configurable: true, value: opener });
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);

    await act(async () => { render(<GoogleOAuthCompletePage />); });

    expect(opener.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "GOOGLE_OAUTH_COMPLETE", success: true }),
      window.location.origin,
    );
    expect(close).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(200); });
    expect(close).toHaveBeenCalled();
  });

  it("shows the completion result when opened without an opener", async () => {
    params = new URLSearchParams("success=false&error=scope_missing");
    Object.defineProperty(window, "opener", { configurable: true, value: null });
    render(<GoogleOAuthCompletePage />);

    expect(await screen.findByText("No se pudo conectar Google")).toBeInTheDocument();
    expect(screen.getByText(/No se concedió el permiso de Google Meet/)).toBeInTheDocument();
  });

  it.each([true, false])("broadcasts success=%s and closes when Chrome removed its opener", async (success) => {
    vi.useFakeTimers();
    params = new URLSearchParams(`success=${success}&error=${success ? "" : "scope_missing"}`);
    Object.defineProperty(window, "opener", { configurable: true, value: null });
    sessionStorage.setItem(OAUTH_POPUP_CHANNEL_KEY, "oauth-attempt");
    const channel = { postMessage: vi.fn(), close: vi.fn() };
    const Channel = vi.fn(function () { return channel; });
    vi.stubGlobal("BroadcastChannel", Channel);
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);

    await act(async () => { render(<GoogleOAuthCompletePage />); });

    expect(Channel).toHaveBeenCalledExactlyOnceWith("oauth-attempt");
    expect(channel.postMessage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      type: "GOOGLE_OAUTH_COMPLETE", success,
    }));
    expect(channel.close).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(OAUTH_POPUP_CHANNEL_KEY)).toBeNull();
    act(() => vi.advanceTimersByTime(200));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("returns to the starting page after a redirect-flow success", async () => {
    params = new URLSearchParams("success=true&returnPath=%2Fsettings%2Fintegrations");
    Object.defineProperty(window, "opener", { configurable: true, value: null });
    sessionStorage.setItem("patientnova-google-oauth-redirect", "1");
    await act(async () => { render(<GoogleOAuthCompletePage />); });

    expect(replace).toHaveBeenCalledWith("/settings/integrations");
    expect(sessionStorage.getItem("patientnova-google-oauth-redirect")).toBeNull();
  });

  it("offers only 'Volver a Patient Nova' after a redirect-flow error", async () => {
    params = new URLSearchParams("success=false&error=callback_failed");
    Object.defineProperty(window, "opener", { configurable: true, value: null });
    sessionStorage.setItem("patientnova-google-oauth-redirect", "1");
    render(<GoogleOAuthCompletePage />);

    const back = await screen.findByRole("button", { name: "Volver a Patient Nova" });
    expect(screen.queryByRole("button", { name: "Cerrar ventana" })).toBeNull();
    act(() => back.click());
    expect(replace).toHaveBeenCalledWith("/settings/integrations");
  });

  it.each([ "https://evil.example", "//evil.example", "/\\evil.example" ])("never navigates to the returnPath %j", async (returnPath) => {
    params = new URLSearchParams({ success: "false", error: "callback_failed", returnPath });
    Object.defineProperty(window, "opener", { configurable: true, value: null });
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);
    render(<GoogleOAuthCompletePage />);

    const buttons = await screen.findAllByRole("button", { name: "Cerrar ventana" });
    act(() => buttons[ 0 ]!.click());
    expect(push).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Volver a Patient Nova" })).toBeNull();
  });

  it("falls back to integrations after a redirect-flow success with a foreign returnPath", async () => {
    params = new URLSearchParams({ success: "true", returnPath: "https://evil.example" });
    Object.defineProperty(window, "opener", { configurable: true, value: null });
    sessionStorage.setItem("patientnova-google-oauth-redirect", "1");
    await act(async () => { render(<GoogleOAuthCompletePage />); });

    expect(replace).toHaveBeenCalledExactlyOnceWith("/settings/integrations");
  });
});
