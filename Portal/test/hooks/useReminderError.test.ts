import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useReminderError } from "@/src/hooks/useReminderError";

const words = () => renderHook(() => useReminderError()).result.current;

describe("useReminderError", () => {
    it("words a known Twilio code", () => {
        expect(words()({ error: "Unreachable destination handset", errorCode: "twilio:30003" }))
            .toBe("El número de destino no está localizable (apagado, sin señal o incorrecto).");
    });

    it("falls back to the stored error, then a generic text, for an unknown Twilio code", () => {
        expect(words()({ error: "Something new", errorCode: "twilio:99999" })).toBe("Something new");
        expect(words()({ error: null, errorCode: "twilio:99999" })).toBe("Error de entrega no especificado (código 99999)");
    });

    it("words the app's own codes", () => {
        expect(words()({ error: "Status tracking timed out", errorCode: "delivery:timeout" }))
            .toBe("No se pudo confirmar la entrega a tiempo; es posible que el mensaje sí haya llegado.");
    });

    it("shows older rows' stored text, and nothing without an error", () => {
        expect(words()({ error: "La cuenta de Twilio no está activa.", errorCode: null })).toBe("La cuenta de Twilio no está activa.");
        expect(words()({ error: null, errorCode: null })).toBeNull();
    });
});
