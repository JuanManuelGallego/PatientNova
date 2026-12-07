import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountProfile } from "@/src/components/Settings/AccountProfile";

const autosave = { saving: false, status: "idle" as const, error: null as string | null, schedule: vi.fn(), flush: vi.fn() };

vi.mock("@/src/api/users/useUpdateProfile", () => ({ useAutoSaveProfile: () => autosave }));
vi.mock("@/src/api/consent/useConsentDocument", () => ({
    useConsentDocument: () => ({ document: null, loading: false, fetchDocument: vi.fn(), uploadDocument: vi.fn(), deleteDocument: vi.fn() }),
}));
vi.mock("@/src/hooks/useDisplayTimezone", () => ({ useDisplayTimezone: () => "America/Bogota" }));
vi.mock("@/src/providers/AuthContext", () => ({
    useAuthContext: () => ({
        user: { firstName: "Ana", lastName: "Ruiz", displayName: "", jobTitle: "", email: "ana@example.com", timezone: "America/Bogota", bankName: "Banco" },
    }),
}));

beforeEach(() => autosave.schedule.mockReset());

describe("AccountProfile", () => {
    it("saves only account fields, all of them each time", async () => {
        render(<AccountProfile />);
        await userEvent.type(screen.getByTestId("profile-first-name-input"), "X");

        const payload = autosave.schedule.mock.calls.at(-1)?.[ 0 ];
        expect(Object.keys(payload).sort()).toEqual([ "avatar", "displayName", "firstName", "jobTitle", "lastName", "timezone" ]);
        expect(payload.firstName).toBe("AnaX");
    });

    it("fills and saves the suggested Nombre en pantalla on Tab", async () => {
        render(<AccountProfile />);
        const displayName = screen.getByLabelText(/Nombre en pantalla/);
        expect(displayName).toHaveAttribute("placeholder", "Ana Ruiz");

        await userEvent.click(displayName);
        await userEvent.tab();

        expect(displayName).toHaveValue("Ana Ruiz");
        expect(autosave.schedule.mock.calls.at(-1)?.[ 0 ].displayName).toBe("Ana Ruiz");
    });

    it("shows the account email read-only", () => {
        render(<AccountProfile />);
        const email = screen.getByTestId("profile-email");
        expect(email).toHaveValue("ana@example.com");
        expect(email).toBeDisabled();
    });

    it("saves the language at once, so the app can switch to it", async () => {
        render(<AccountProfile />);
        await userEvent.click(within(screen.getByTestId("profile-language-select")).getByRole("combobox"));
        await userEvent.click(screen.getByRole("option", { name: "English" }));

        expect(autosave.schedule.mock.calls.at(-1)?.[ 0 ]).toMatchObject({ language: "en" });
        expect(autosave.flush).toHaveBeenCalled();
    });
});
