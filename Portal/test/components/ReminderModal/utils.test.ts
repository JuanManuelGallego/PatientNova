import { describe, it, expect } from "vitest";
import {
  computeAutoFilledVariables,
  buildPreview,
  buildMessage,
  selectTemplateForAppointment,
  templateKeysFor,
  WELCOME_TEMPLATE_KEY,
} from "@/src/components/Modals/ReminderModal/utils";
import { createTranslator } from "next-intl";
import messages from "@/messages/es.json";
import { TwilioTemplate, TemplateVariableAutoFill, twilioTemplates } from "@/src/utils/twilioConfig";

const TWILIO_CONFIG = twilioTemplates("es", createTranslator({ locale: "es", messages, namespace: "Templates" }));
import { Appointment, AppointmentType, AppointmentLocation, AppointmentStatus } from "@/src/types/Appointment";
import { AdminRole, AdminStatus, User } from "@/src/types/User";
import { Patient } from "@/src/types/Patient";
import { Channel, ReminderMode } from "@/src/types/Reminder";

function makeTemplate(variables: TwilioTemplate["variables"]): TwilioTemplate {
  return {
    label: "Test",
    contentSid: "HXtest",
    template: variables.map((v) => `{{${v.key}}}`).join(" "),
    variables,
    canBulkSend: true,
  } satisfies TwilioTemplate;
}

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: "appt-1",
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
    startAt: "2024-06-15T10:00:00Z",
    endAt: "2024-06-15T11:00:00Z",
    price: 100000,
    paid: false,
    status: AppointmentStatus.SCHEDULED,
    patientId: "patient-1",
    patient: {} as Patient,
    appointmentLocation: {} as AppointmentLocation,
    appointmentType: {} as AppointmentType,
    ...overrides,
  };
}

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: "user-1",
    email: "doctor@test.com",
    firstName: "Juan",
    lastName: "Garcia",
    displayName: "Dr. Garcia",
    avatar: "",
    logo: "",
    altLogo: "",
    jobTitle: "",
    role: AdminRole.ADMIN,
    status: AdminStatus.ACTIVE,
    timezone: "America/Bogota",
    language: "es",
    reminderActive: true,
    reminderChannel: Channel.WHATSAPP,
    ...overrides,
  };
}

describe("computeAutoFilledVariables", () => {
  it("resolves patientName", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Patient", autoFill: "patientName" },
    ]);
    const result = computeAutoFilledVariables(tmpl, "Maria", "Dr. Lopez");
    expect(result["1"]).toBe("Maria");
  });

  it("resolves doctorName", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Doctor", autoFill: "doctorName" },
    ]);
    const result = computeAutoFilledVariables(tmpl, "Maria", "Dr. Lopez");
    expect(result["1"]).toBe("Dr. Lopez");
  });

  it("resolves appointmentDate from appointment", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Date", autoFill: "appointmentDate" },
    ]);
    const appt = makeAppointment({ startAt: "2024-06-15T10:00:00Z" });
    const result = computeAutoFilledVariables(tmpl, "", "", appt);
    expect(result["1"]).toBeTruthy();
    expect(result["1"]).not.toBe("");
  });

  it("returns empty string for appointmentDate when no appointment", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Date", autoFill: "appointmentDate" },
    ]);
    const result = computeAutoFilledVariables(tmpl, "", "", null);
    expect(result["1"]).toBe("");
  });

  it("resolves appointmentTime from appointment", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Time", autoFill: "appointmentTime" },
    ]);
    const appt = makeAppointment({ startAt: "2024-06-15T10:00:00Z" });
    const result = computeAutoFilledVariables(tmpl, "", "", appt);
    expect(result["1"]).toBeTruthy();
  });

  it("resolves meetingUrl", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "URL", autoFill: "meetingUrl" },
    ]);
    const appt = makeAppointment({ meetingUrl: "https://meet.google.com/abc" });
    const result = computeAutoFilledVariables(tmpl, "", "", appt);
    expect(result["1"]).toBe("https://meet.google.com/abc");
  });

  it("returns empty string for meetingUrl when null", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "URL", autoFill: "meetingUrl" },
    ]);
    const appt = makeAppointment({ meetingUrl: null });
    const result = computeAutoFilledVariables(tmpl, "", "", appt);
    expect(result["1"]).toBe("");
  });

  it("resolves locationAddress", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Address", autoFill: "locationAddress" },
    ]);
    const appt = makeAppointment({
      appointmentLocation: { id: "loc-1", name: "Office", address: "Calle 123", isVirtual: false },
    });
    const result = computeAutoFilledVariables(tmpl, "", "", appt);
    expect(result["1"]).toBe("Calle 123");
  });

  it("resolves locationInstructions", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Instructions", autoFill: "locationInstructions" },
    ]);
    const appt = makeAppointment({
      appointmentLocation: { id: "loc-1", name: "Office", instructions: "Piso 3", isVirtual: false },
    });
    const result = computeAutoFilledVariables(tmpl, "", "", appt);
    expect(result["1"]).toBe("Piso 3");
  });

  it("resolves bankName from user", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Bank", autoFill: "bankName" },
    ]);
    const user = makeUser({ bankName: "Bancolombia" });
    const result = computeAutoFilledVariables(tmpl, "", "", null, user);
    expect(result["1"]).toBe("Bancolombia");
  });

  it("resolves accountNumber from user", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Account", autoFill: "accountNumber" },
    ]);
    const user = makeUser({ accountNumber: "123456789" });
    const result = computeAutoFilledVariables(tmpl, "", "", null, user);
    expect(result["1"]).toBe("123456789");
  });

  it("resolves accountHolder from user firstName + lastName", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Holder", autoFill: "accountHolder" },
    ]);
    const user = makeUser({ firstName: "Juan", lastName: "Garcia" });
    const result = computeAutoFilledVariables(tmpl, "", "", null, user);
    expect(result["1"]).toBe("Juan Garcia");
  });

  it("falls back to displayName for accountHolder, as the server's welcome does", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Holder", autoFill: "accountHolder" },
    ]);
    expect(computeAutoFilledVariables(tmpl, "", "", null, makeUser({ lastName: "" }))["1"]).toBe("Juan");
    const nameless = makeUser({ firstName: "", lastName: "" });
    expect(computeAutoFilledVariables(tmpl, "", "", null, nameless)["1"]).toBe("Dr. Garcia");
  });

  it("resolves nationalId from user", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "ID", autoFill: "nationalId" },
    ]);
    const user = makeUser({ nationalId: "12345678" });
    const result = computeAutoFilledVariables(tmpl, "", "", null, user);
    expect(result["1"]).toBe("12345678");
  });

  it("resolves bankingKey from user", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Key", autoFill: "bankingKey" },
    ]);
    const user = makeUser({ bankingKey: "abc-123" });
    const result = computeAutoFilledVariables(tmpl, "", "", null, user);
    expect(result["1"]).toBe("abc-123");
  });

  it("resolves price from appointment", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Price", autoFill: "price" },
    ]);
    const appt = makeAppointment({ price: 150000 });
    const result = computeAutoFilledVariables(tmpl, "", "", appt);
    expect(result["1"]).toBe("150.000");
  });

  it("groups thousands for four-digit prices and prices the API sends as text", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Price", autoFill: "price" },
    ]);
    expect(computeAutoFilledVariables(tmpl, "", "", makeAppointment({ price: 5000 }))["1"]).toBe("5.000");
    const asText = makeAppointment({ price: "1250000.00" as unknown as number });
    expect(computeAutoFilledVariables(tmpl, "", "", asText)["1"]).toBe("1.250.000");
  });

  it("falls back to appointmentType.defaultPrice when appointment.price is undefined", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Price", autoFill: "price" },
    ]);
    const appt = { ...makeAppointment(), price: undefined as unknown as number };
    const apptType = { defaultPrice: 200000 } as AppointmentType;
    const result = computeAutoFilledVariables(tmpl, "", "", appt, null, apptType);
    expect(result["1"]).toBe("200.000");
  });

  it("returns empty string for price when both are null/undefined", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Price", autoFill: "price" },
    ]);
    const result = computeAutoFilledVariables(tmpl, "", "", null, null, null);
    expect(result["1"]).toBe("");
  });

  it("links the consent version of the patient's type", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Consentimiento", autoFill: "consentDocumentId" },
    ]);
    const user = makeUser({ id: "user-42" });
    const result = computeAutoFilledVariables(tmpl, "", "", null, user, null, "cversion000000000000000001");
    expect(result["1"]).toBe("cversion000000000000000001");
  });

  it("leaves the consent empty when the type has no version, never another type's form", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Consentimiento", autoFill: "consentDocumentId" },
    ]);
    expect(computeAutoFilledVariables(tmpl, "", "", null, makeUser({ id: "user-42" }), null, null)["1"]).toBe("");
    expect(computeAutoFilledVariables(tmpl, "", "", null, null)["1"]).toBe("");
  });

  it("returns empty string for unknown autoFill type", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Unknown", autoFill: "nonexistent" as unknown as TemplateVariableAutoFill },
    ]);
    const result = computeAutoFilledVariables(tmpl, "", "");
    expect(result["1"]).toBe("");
  });

  it("returns empty string when autoFill is undefined", () => {
    const tmpl = makeTemplate([{ key: "1", label: "No autoFill" }]);
    const result = computeAutoFilledVariables(tmpl, "", "");
    expect(result["1"]).toBe("");
  });

  it("handles multiple variables in one template", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Patient", autoFill: "patientName" },
      { key: "2", label: "Doctor", autoFill: "doctorName" },
      { key: "3", label: "Bank", autoFill: "bankName" },
    ]);
    const user = makeUser({ bankName: "Davivienda" });
    const result = computeAutoFilledVariables(tmpl, "Ana", "Dr. Luis", null, user);
    expect(result).toEqual({
      "1": "Ana",
      "2": "Dr. Luis",
      "3": "Davivienda",
    });
  });
});

describe("buildPreview", () => {
  it("replaces variable placeholders with values", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Name", autoFill: "patientName" },
      { key: "2", label: "Doctor", autoFill: "doctorName" },
    ]);
    const result = buildPreview(tmpl, { "1": "Maria", "2": "Dr. Lopez" });
    expect(result).toBe("Maria Dr. Lopez");
  });

  it("keeps placeholder when value is missing", () => {
    const tmpl = makeTemplate([
      { key: "1", label: "Name", autoFill: "patientName" },
      { key: "2", label: "Doctor", autoFill: "doctorName" },
    ]);
    const result = buildPreview(tmpl, { "1": "Maria" });
    expect(result).toBe("Maria {{2}}");
  });

  it("handles template with no variables", () => {
    const tmpl: TwilioTemplate = {
      label: "Static",
      contentSid: "HXtest",
      template: "Hello world",
      variables: [],
      canBulkSend: true,
    };
    const result = buildPreview(tmpl, {});
    expect(result).toBe("Hello world");
  });

  it("replaces all instances of a placeholder", () => {
    const tmpl: TwilioTemplate = {
      label: "Test",
      contentSid: "HXtest",
      template: "{{1}} and {{1}} again",
      variables: [{ key: "1", label: "Name", autoFill: "patientName" }],
      canBulkSend: true,
    };
    const result = buildPreview(tmpl, { "1": "Ana" });
    expect(result).toBe("Ana and Ana again");
  });
});

describe("selectTemplateForAppointment", () => {
  it("returns VIRTUAL template for virtual location", () => {
    const appt = makeAppointment({
      appointmentLocation: { id: "loc-1", name: "Virtual", isVirtual: true, },
    });
    expect(selectTemplateForAppointment(appt)).toBe(
      "PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_VIRTUAL",
    );
  });

  it("returns PRESENTIAL template for presential location", () => {
    const appt = makeAppointment({
      appointmentLocation: { id: "loc-1", name: "Office", isVirtual: false },
    });
    expect(selectTemplateForAppointment(appt)).toBe(
      "PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL",
    );
  });

  it("returns PRESENTIAL template when location is undefined", () => {
    const appt = makeAppointment({
      appointmentLocation: undefined as unknown as AppointmentLocation,
    });
    expect(selectTemplateForAppointment(appt)).toBe(
      "PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL",
    );
  });
});

describe("real email texts", () => {
  const url = "https://api.example.test/v1/consent-document/public/download/cversion1.pdf";
  const email = (key: string) => {
    const template = TWILIO_CONFIG[key]!;
    const vars = Object.fromEntries(template.variables.map((v) => [ v.key, `v${v.key}` ]));
    return buildMessage(template, vars, Channel.EMAIL, url);
  };

  it("sends the consent document as a link with its own subject, never as an attachment", () => {
    expect(email("PATIENT_CONSENT_DOCUMENT")).toEqual({
      subject: "Documento de consentimiento",
      body: "¡Hola v1!\n\n"
        + `Por favor, descarga y completa el documento de consentimiento antes de tu próxima consulta con v2:\n${url}\n\n¡Muchas gracias!`,
    });
  });

  it("takes the subject of a template whose text starts with one", () => {
    const { subject, body } = email("PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL");
    expect(subject).toBe("Recordatorio de cita");
    expect(body.startsWith("Buen día v1,")).toBe(true);
  });

  it("lays the payment reminder out in paragraphs with one bank detail per line", () => {
    expect(email("PATIENT_PAYMENT_REMINDER").subject).toBe("Recordatorio de pago");
    expect(email("PATIENT_PAYMENT_REMINDER").body).toBe(
      "¡Hola v1!\n\nTe recordamos que tienes un pago pendiente de $v2.\n\n"
      + "Puedes cancelar con los datos siguientes:\n\n"
      + "Banco: v3\nNúmero de cuenta: v4\nA nombre de: v5\nCédula: v6\nLlave: v7\n\n¡Muchas gracias!",
    );
  });

  it("previews the welcome in paragraphs with the link on its own line", () => {
    const text = email("PATIENT_WELCOME_MESSAGE").body;
    expect(text).toContain("\n\nBanco: v3\nNúmero de cuenta: v4\n");
    expect(text).toContain(`primera consulta:\n${url}\n\n¡Muchas gracias!`);
  });
});

describe("buildMessageBody with an email/SMS text", () => {
  const welcome = {
    label: "Bienvenida",
    contentSid: "HXwelcome",
    template: "Hola {{1}}, documento adjunto.",
    variables: [
      { key: "1", label: "Paciente", autoFill: "patientName" as const },
      { key: "8", label: "Consentimiento", autoFill: "consentDocumentId" as const },
    ],
    canBulkSend: false,
    textTemplate: "Hola {{1}}, descarga el documento: {{9}} Gracias",
  } satisfies TwilioTemplate;
  const vars = { "1": "Lucia", "8": "cversion1" };
  const url = "https://api.example.test/v1/consent-document/public/download/cversion1.pdf";

  it("writes the link into the text on email and SMS, without appending it again", () => {
    for (const channel of [ Channel.EMAIL, Channel.SMS ]) {
      expect(buildMessage(welcome, vars, channel, url).body).toBe(`Hola Lucia, descarga el documento: ${url} Gracias`);
    }
  });

  it("keeps the WhatsApp template on WhatsApp", () => {
    expect(buildMessage(welcome, vars, Channel.WHATSAPP, url)).toEqual({ subject: null, body: "Hola Lucia, documento adjunto." });
  });

  it("opens only the email with the template's subject line", () => {
    const withSubject = { ...welcome, emailSubject: "Documento" };
    expect(buildMessage(withSubject, vars, Channel.EMAIL, url))
      .toEqual({ subject: "Documento", body: `Hola Lucia, descarga el documento: ${url} Gracias` });
    expect(buildMessage(withSubject, vars, Channel.SMS, url)).toEqual({ subject: null, body: `Hola Lucia, descarga el documento: ${url} Gracias` });
    expect(buildMessage(withSubject, vars, Channel.WHATSAPP, url)).toEqual({ subject: null, body: "Hola Lucia, documento adjunto." });
  });
});

describe("templateKeysFor", () => {
  it("offers the welcome only when sending now", () => {
    expect(templateKeysFor(ReminderMode.IMMEDIATE)).toContain(WELCOME_TEMPLATE_KEY);
    expect(templateKeysFor(ReminderMode.SCHEDULED)).not.toContain(WELCOME_TEMPLATE_KEY);
    expect(templateKeysFor(ReminderMode.SCHEDULED)).toContain("PATIENT_CONSENT_DOCUMENT");
  });
});
