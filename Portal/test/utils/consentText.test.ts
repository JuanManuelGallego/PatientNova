import { describe, expect, it } from "vitest";
import { accessNotice, authorizationDetail, consentLabel, consentNotice, controllerLine, sensitiveDataLine } from "@/src/config/consentText";
import { LANGUAGES } from "@/src/i18n/languages";

const provider = {
    displayName: "Dra. Pérez",
    phone: "+573001112222",
    whatsapp: null,
    legal: { name: "Consultorio Pérez S.A.S.", privacyContact: "datos@perez.co", contactHours: "Lunes a viernes, 8:00 a 17:00" },
};

describe("consent text", () => {
    it("names the legal controller, not only the public name", () => {
        expect(controllerLine(provider, "es")).toContain("Responsable del tratamiento: Consultorio Pérez S.A.S., datos@perez.co.");
        expect(authorizationDetail(provider, "es")).toContain("Autorizo expresamente a Consultorio Pérez S.A.S.");
        expect(accessNotice(provider, "es")).toContain("Consultorio Pérez S.A.S.");
    });

    it("says health data is involved and the portal is optional, with a real way out", () => {
        const notice = consentNotice(provider, "es");
        expect(sensitiveDataLine("es")).toBe("Los datos de salud son datos sensibles: no estás obligado a autorizar su tratamiento.");
        expect(notice).toContain("Este portal es voluntario");
        expect(notice).toContain("+573001112222, Lunes a viernes, 8:00 a 17:00");
        expect(consentLabel("es")).toBe("Acepto las Condiciones del portal y la Política de privacidad, incluido el tratamiento de mis datos de salud.");
        expect(authorizationDetail(provider, "es")).toContain("datos de salud");
    });

    it("names Patient Nova's role and the patient's rights beside the checkbox", () => {
        expect(controllerLine(provider, "es")).toContain("Patient Nova opera este portal como su encargado.");
        expect(controllerLine(provider, "es")).toContain("revocar esta autorización cuando quieras");
        expect(accessNotice(provider, "es")).toContain("mediante Patient Nova, el enlace de confirmación");
    });

    it("offers both ways of reaching the clinic when they differ", () => {
        expect(consentNotice({ ...provider, whatsapp: "+573003334444" }, "es")).toContain("+573001112222 o WhatsApp +573003334444");
        expect(consentNotice({ ...provider, whatsapp: provider.phone }, "es")).not.toContain("WhatsApp");
    });

    it("is written in every language, each naming the controller and the direct contact", () => {
        for (const language of LANGUAGES) {
            expect(authorizationDetail(provider, language)).toContain("Consultorio Pérez S.A.S.");
            expect(controllerLine(provider, language)).toContain("Consultorio Pérez S.A.S., datos@perez.co.");
            expect(consentNotice(provider, language)).toContain("+573001112222, Lunes a viernes, 8:00 a 17:00");
        }
        expect(consentLabel("en")).toBe("I accept the Portal terms and the Privacy policy, including the processing of my health data.");
        expect(consentNotice({ ...provider, whatsapp: "+573003334444" }, "fr")).toContain("+573001112222 ou WhatsApp +573003334444");
    });

    it("falls back to the public name while the legal identity is missing", () => {
        const bare = { ...provider, legal: null };
        expect(controllerLine(bare, "es")).toMatch(/^Responsable del tratamiento: Dra\. Pérez\. Patient Nova/);
        expect(authorizationDetail(bare, "es")).toContain("Autorizo expresamente a Dra. Pérez");
    });
});
