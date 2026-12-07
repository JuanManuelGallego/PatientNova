import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The setup renders every component in Spanish; these tests need next-intl's real provider to switch language.
vi.unmock("next-intl");

const { ProviderLanguage } = await import("@/src/components/PublicBooking/ProviderLanguage");
const { BookingConfirmationPage } = await import("@/src/components/PublicBooking/BookingConfirmationPage");
const { PublicBookingPage } = await import("@/src/components/PublicBooking/PublicBookingPage");
const { PublicFooter } = await import("@/src/components/PublicBooking/PublicChrome");
const { bookingMessages } = await import("@/src/i18n/bookingMessages");

const view = {
    state: "unconfirmed",
    providerSlug: "dr-reed",
    providerName: "Dr. Anna Reed",
    startUtc: "2099-03-10T15:00:00.000Z",
    durationMinutes: 45,
    patientTimezone: "America/New_York",
    typeName: "Consultation",
    location: { name: "Main office", address: "1 Main St", isVirtual: false },
    holdExpiresAt: "2099-03-10T10:00:00.000Z",
    approvalRequired: false,
    providerContact: { phone: null, whatsapp: null },
    language: "en",
};

const pausedProvider = {
    displayName: "Dre Anne Tremblay", jobTitle: null, specialty: null, bio: null, phone: null, whatsapp: null, legal: null,
    hasAvatar: false, hasLogo: false, timezone: "America/Toronto", language: "fr", bookingOpen: false, indexable: false,
    approvalRequired: false, selfServe: false, whatsappConfirmation: true, reschedulePolicy: null, lastBookableDate: "2099-12-31",
    types: [], locations: [],
};

const fetchMock = vi.fn();
beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const ok = (data: unknown) => new Response(JSON.stringify({ success: true, data }), { status: 200 });

describe("booking pages in the provider's language", () => {
    it("the confirmation link switches from the visitor's language to the provider's once the view names it", async () => {
        fetchMock.mockImplementation(async () => ok(view));
        render(
            <ProviderLanguage initial="es" messages={bookingMessages()}>
                <BookingConfirmationPage token="tok" />
                <PublicFooter />
            </ProviderLanguage>,
        );

        expect(await screen.findByRole("button", { name: "Confirm my appointment" })).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Confirm your appointment" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", "/en/privacy-policy");
        expect(document.documentElement.lang).toBe("en-US");
    });

    it("the booking page follows the provider's language even when the server rendered another", async () => {
        fetchMock.mockImplementation(async () => ok(pausedProvider));
        render(
            <ProviderLanguage initial="es" messages={bookingMessages()}>
                <PublicBookingPage slug="dre-tremblay" />
            </ProviderLanguage>,
        );

        expect(await screen.findByRole("heading", { name: "La réservation en ligne est suspendue" })).toBeInTheDocument();
        expect(document.documentElement.lang).toBe("fr-CA");
    });
});
