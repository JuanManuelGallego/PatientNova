import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/src/providers/AuthContext";
import LoginPage from "@/src/app/(provider)/login/page";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("from=/patients"),
}));

const fetchWithAuth = vi.fn();
vi.mock("@/src/api/base/fetchWithAuth", () => ({
  fetchWithAuth: (...a: unknown[]) => fetchWithAuth(...a),
  clearCsrfToken: vi.fn(),
}));

const user = { id: "u1", email: "ana@example.com", role: "ADMIN", timezone: "America/Bogota" };
const signedIn = () => new Response(JSON.stringify({ success: true, data: user }), { status: 200 });
const signedOut = () => new Response(JSON.stringify({ success: false }), { status: 401 });

function renderLogin() {
  return render(<AuthProvider><LoginPage /></AuthProvider>);
}

beforeEach(() => {
  replace.mockReset();
  fetchWithAuth.mockReset();
});

// AuthProvider lives in the layout shared with the protected pages, so a client navigation to
// /login keeps the user it remembers even after the session is gone.
describe("login page", () => {
  it("shows the form instead of bouncing back when the remembered session is gone", async () => {
    fetchWithAuth.mockResolvedValueOnce(signedIn()).mockResolvedValue(signedOut());

    renderLogin();

    expect(await screen.findByTestId("login-email-input")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("returns to the requested page when the session is still valid", async () => {
    fetchWithAuth.mockImplementation(async () => signedIn());

    renderLogin();

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/patients"));
  });
});
