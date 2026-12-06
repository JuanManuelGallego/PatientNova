import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiClientError, portalApi, publicApi } from "@/src/api/base/apiClients";
import { csrfStore } from "@/src/api/base/csrfStore";
import { toSpanishMessage } from "@/src/api/base/errorMessages";
import { assertApiUrlForBuild, resolveApiHost } from "@/src/config/api";

const fetchMock = vi.fn();

const ok = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ success: true, data }), { status, headers: { "content-type": "application/json" } });
const fail = (status: number, error?: string) =>
  new Response(JSON.stringify({ success: false, error }), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  fetchMock.mockReset();
  csrfStore.clear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("publicApi (anonymous)", () => {
  it("never sends credentials or a CSRF header and unwraps the envelope", async () => {
    csrfStore.set("should-not-be-sent");
    fetchMock.mockResolvedValue(ok({ slots: [] }));
    await expect(publicApi.post("/providers/dra/bookings", { email: "a@b.co" })).resolves.toEqual({ slots: [] });
    const [ url, init ] = fetchMock.mock.calls[ 0 ]!;
    expect(String(url)).toMatch(/\/v1\/public\/providers\/dra\/bookings$/);
    expect(init.credentials).toBe("omit");
    expect(init.headers[ "X-CSRF-Token" ]).toBeUndefined();
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("does not refresh tokens or redirect on 401: a single request, Spanish error", async () => {
    fetchMock.mockResolvedValue(fail(401, "Unauthorized"));
    const err = await publicApi.get("/x").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect((err as ApiClientError).status).toBe(401);
    expect((err as ApiClientError).message).toBe("Tu sesión expiró. Inicia sesión de nuevo.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("portalApi (patient session)", () => {
  it("includes credentials, stores the CSRF token from a response and sends it on mutations only", async () => {
    fetchMock.mockResolvedValueOnce(ok({ csrfToken: "tok-123", email: "a@b.co" }));
    await portalApi.post("/consent", { accepted: true });
    expect(csrfStore.get()).toBe("tok-123");
    expect(fetchMock.mock.calls[ 0 ]![ 1 ].credentials).toBe("include");

    fetchMock.mockResolvedValueOnce(ok({ appointments: [] }));
    await portalApi.get("/appointments");
    expect(fetchMock.mock.calls[ 1 ]![ 1 ].headers[ "X-CSRF-Token" ]).toBeUndefined();

    fetchMock.mockResolvedValueOnce(ok({}));
    await portalApi.post("/bookings", { slot: 1 });
    expect(fetchMock.mock.calls[ 2 ]![ 1 ].headers[ "X-CSRF-Token" ]).toBe("tok-123");
  });

  it("clears the CSRF token when the session is gone and never redirects or refreshes", async () => {
    csrfStore.set("tok");
    fetchMock.mockResolvedValue(fail(401));
    await expect(portalApi.delete("/appointments/1")).rejects.toMatchObject({ status: 401 });
    expect(csrfStore.get()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("treats only an explicit 204 as success with no data", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(portalApi.delete("/appointments/1")).resolves.toBeUndefined();
  });

  it("rejects a 200 with an empty or non-envelope body instead of resolving undefined", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 200 }));
    await expect(portalApi.post("/bookings", {})).rejects.toBeInstanceOf(ApiClientError);
    fetchMock.mockResolvedValueOnce(new Response("<html>proxy</html>", { status: 200 }));
    await expect(portalApi.get("/session")).rejects.toMatchObject({ status: 200, message: expect.stringMatching(/No pudimos completar/) });
  });

  it("rejects when a 2xx body fails to arrive (e.g. timeout mid-download)", async () => {
    const res = new Response("{}", { status: 200 });
    vi.spyOn(res, "text").mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    fetchMock.mockResolvedValueOnce(res);
    await expect(portalApi.post("/bookings", {})).rejects.toMatchObject({
      message: "No pudimos conectar con el servidor. Revisa tu conexión a internet.",
    });
  });

  it("keeps the server's pointer to the input an error concerns", async () => {
    fetchMock.mockResolvedValue(new Response(
      JSON.stringify({ success: false, error: "La plantilla no es válida: cada campo necesita un nombre de hasta 120 caracteres", path: [ "template", "sections", 0, "title" ] }),
      { status: 400 },
    ));
    await expect(portalApi.get("/session")).rejects.toMatchObject({
      message: "La plantilla no es válida: cada campo necesita un nombre de hasta 120 caracteres",
      path: [ "template", "sections", 0, "title" ],
    });
  });

  it("maps a plain-text error body by status", async () => {
    fetchMock.mockResolvedValue(new Response("Too many requests, please try again later.", { status: 429 }));
    await expect(portalApi.get("/session")).rejects.toMatchObject({ status: 429, message: expect.stringMatching(/Demasiadas solicitudes/) });
  });

  it("reports network failures in Spanish", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(portalApi.get("/session")).rejects.toMatchObject({
      status: 0,
      message: "No pudimos conectar con el servidor. Revisa tu conexión a internet.",
    });
  });
});

describe("toSpanishMessage", () => {
  it("shows the server's own Spanish for patient types and the welcome message, counts included", () => {
    const inUse = "Este tipo de paciente lo usan 4 pacientes (incluidos los eliminados). Cámbialos de tipo antes de eliminarlo.";
    expect(toSpanishMessage(409, inUse)).toBe(inUse);
    expect(toSpanishMessage(400, "El formulario de consentimiento debe ser un archivo PDF")).toBe("El formulario de consentimiento debe ser un archivo PDF");
    const welcome = "El paciente no tiene un contacto al que enviar el mensaje de bienvenida";
    expect(toSpanishMessage(409, welcome)).toBe(welcome);
    expect(toSpanishMessage(404, "Patient type not found")).toMatch(/tipo de paciente ya no existe/);
    expect(toSpanishMessage(400, "Los datos de la historia clínica no coinciden con la plantilla")).toMatch(/formulario de esta historia clínica cambió/);
    expect(toSpanishMessage(409, "Este tipo de paciente es raro")).toMatch(/conflicto/);
  });

  it("maps known server messages and falls back by status", () => {
    expect(toSpanishMessage(409, "Appointment overlaps with another appointment of this provider")).toBe("Ya existe una cita en ese horario.");
    expect(toSpanishMessage(409, "Appointment overlaps with blocked time \"Lunch\" (x)")).toBe("Ese horario está bloqueado en la agenda.");
    expect(toSpanishMessage(401, "Invalid credentials")).toBe("Correo o contraseña incorrectos.");
    expect(toSpanishMessage(423, "Account temporarily locked. Try again later.")).toMatch(/cuenta está bloqueada/);
    expect(toSpanishMessage(409, "Recipient is blocked")).not.toMatch(/cuenta está bloqueada/);
    expect(toSpanishMessage(409, undefined)).toMatch(/conflicto/);
    expect(toSpanishMessage(404, 'Blocked time with id "x" not found')).toBe("No encontramos lo que buscas.");
    expect(toSpanishMessage(409, "Blocked time overlaps with an existing blocked slot (a – b)")).toBe("Ya existe un bloqueo en ese horario.");
    expect(toSpanishMessage(409, "You cannot remove your own super admin access")).toBe("No puedes quitarte tu propio acceso de superadministrador.");
    expect(toSpanishMessage(409, 'Cannot schedule or confirm appointment "1" in the past')).toBe("No se puede programar ni confirmar una cita en el pasado.");
    expect(toSpanishMessage(409, 'An appointment location named "Sede" already exists')).toMatch(/Ya existe un registro con ese nombre/);
    expect(toSpanishMessage(422, "A meeting URL is required for virtual appointments")).toMatch(/enlace de reunión/);
    expect(toSpanishMessage(422, 'Patient with id "p1" does not exist')).toMatch(/paciente seleccionado no existe/);
    expect(toSpanishMessage(429)).toMatch(/Demasiadas solicitudes/);
    expect(toSpanishMessage(500, "PrismaClientKnownRequestError: secret details")).toBe(
      "Ocurrió un error en el servidor. Inténtalo de nuevo más tarde.",
    );
    expect(toSpanishMessage(423, "Account has been locked")).toMatch(/cuenta está bloqueada/);
    expect(toSpanishMessage(401, undefined, { 401: "Correo o contraseña incorrectos." })).toBe("Correo o contraseña incorrectos.");
    expect(toSpanishMessage(409, 'A user with email "ana@x.co" already exists')).toBe("Ya existe un usuario con este correo electrónico.");
    expect(toSpanishMessage(409, "Slot no longer available")).toBe("Ese horario ya no está disponible. Elige otro.");
    expect(toSpanishMessage(409, "Booking limit reached")).toMatch(/3 citas próximas/);
    expect(toSpanishMessage(409, "Request limit reached")).toBe(
      "Ya tienes varias reservas en curso con este profesional. Comunícate directamente con el consultorio para cambiarlas.",
    );
    expect(toSpanishMessage(409, "Request limit reached")).not.toMatch(/cancela/i);
    expect(toSpanishMessage(409, "Request capacity reached")).toMatch(/no está recibiendo más solicitudes/);
    expect(toSpanishMessage(409, "Request capacity reached")).not.toMatch(/Ya tienes/);
    expect(toSpanishMessage(404, "Request not found")).toMatch(/solicitud ya no está pendiente/);
    expect(toSpanishMessage(409, "Appointment overlaps with a pending booking request")).toMatch(/solicitud de reserva pendiente/);
    expect(toSpanishMessage(409, "Online booking unavailable")).toMatch(/Comunícate con el consultorio/);
    expect(toSpanishMessage(404, "Location not found")).toMatch(/Esa opción ya no está disponible/);
    expect(toSpanishMessage(404, "Provider not found")).toBe("Las reservas en línea no están disponibles en este momento.");
    expect(toSpanishMessage(404, 'Appointment location with id "x" not found')).toBe("No encontramos lo que buscas.");
    expect(toSpanishMessage(401, "Account temporarily locked", { 401: "x" })).toMatch(/cuenta está bloqueada/);
    expect(toSpanishMessage(418)).toBe("No pudimos completar la acción. Inténtalo de nuevo.");
  });

  it("words the message from the code, whatever the server text says", () => {
    expect(toSpanishMessage(409, "Slot taken (any wording)", {}, { code: "SLOT_UNAVAILABLE" })).toBe("Ese horario ya no está disponible. Elige otro.");
    expect(toSpanishMessage(409, "x", {}, { code: "PATIENT_TYPE_IN_USE", params: { count: 1 } })).toMatch(/lo usa 1 paciente/);
    expect(toSpanishMessage(409, "x", {}, { code: "PATIENT_TYPE_IN_USE", params: { count: 4 } })).toMatch(/lo usan 4 pacientes/);
    expect(toSpanishMessage(400, "x", {}, { code: "RECORD_TEMPLATE_INVALID", params: { reason: "FIELD_LABEL_TOO_LONG", max: 120 } }))
      .toBe("La plantilla no es válida: cada campo necesita un nombre de hasta 120 caracteres");
    expect(toSpanishMessage(413, "x", {}, { code: "CONSENT_VERSION_TOO_LARGE", params: { maxMb: 5 } })).toMatch(/menos de 5 MB/);
    expect(toSpanishMessage(401, "x", { 401: "override" }, { code: "AUTH_INVALID_CREDENTIALS" })).toBe("Correo o contraseña incorrectos.");
    expect(toSpanishMessage(404, "Route not found", { 404: "override" }, { code: "ROUTE_NOT_FOUND" })).toBe("override");
  });

  it("never echoes unknown English server text", () => {
    expect(toSpanishMessage(400, "name is required")).not.toContain("name is required");
  });
});

describe("resolveApiHost", () => {
  it("uses the configured value, falls back to localhost outside production, and fails loudly in a production browser", () => {
    expect(resolveApiHost("https://api.patientnova.net", "production", true)).toBe("https://api.patientnova.net");
    expect(resolveApiHost(undefined, "development", true)).toBe("http://localhost:3001");
    expect(resolveApiHost(undefined, "production", false)).toBe("http://localhost:3001"); // build / SSR
    expect(() => resolveApiHost(undefined, "production", true)).toThrow(/NEXT_PUBLIC_API_URL/);
    expect(() => resolveApiHost("  ", "production", true)).toThrow(/NEXT_PUBLIC_API_URL/);
    expect(resolveApiHost(" https://api.patientnova.net ", "production", true)).toBe("https://api.patientnova.net");
  });
});

describe("assertApiUrlForBuild", () => {
    it("accepts a configured URL", () => {
        expect(() => assertApiUrlForBuild("https://api.patientnova.net")).not.toThrow();
    });

    it("fails the build when the URL is missing or blank", () => {
        expect(() => assertApiUrlForBuild(undefined)).toThrow(/NEXT_PUBLIC_API_URL/);
        expect(() => assertApiUrlForBuild("  ")).toThrow(/NEXT_PUBLIC_API_URL/);
    });
});
