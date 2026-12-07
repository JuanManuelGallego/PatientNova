import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuditDrawer } from "@/src/components/Drawers/AuditDrawer";
import { EntityTypePill } from "@/src/components/Info/EntityTypePill";
import { ActionLabel, EntityTypeLabel } from "@/src/components/Info/AuditLabels";
import { FocusTrapProvider } from "@/src/hooks/useFocusTrap";
import { createTranslator } from "next-intl";
import messages from "@/messages/es.json";
import { enumLabels } from "@/src/i18n/enumLabels";
import { ActionSource, ActionType, EntityType, type AuditLog } from "@/src/types/AuditLog";

const { actionType: actionTypeLabel, entityType: entityTypeLabel } = enumLabels(createTranslator({ locale: "es", messages, namespace: "Enums" }));
import { buildAuditLogQueryString } from "@/src/utils/ApiUtils";
import { fmtCalendarDay, fmtDateTime } from "@/src/utils/TimeUtils";

vi.mock("@/src/hooks/useDisplayTimezone", () => ({ useDisplayTimezone: () => "America/New_York" }));

function makeLog(overrides: Partial<AuditLog> = {}): AuditLog {
  return {
    id: "log1",
    userId: "u1",
    actorId: "portal:0123456789abcdef01234567",
    actorDisplayName: "Paciente (portal) l***@test.local",
    eventTimeUtc: "2026-11-03T15:00:00.000Z",
    entityType: EntityType.APPOINTMENT,
    entityId: "a1",
    actionType: ActionType.UPDATE,
    source: ActionSource.PUBLIC_PORTAL,
    description: "Cita cancelada por el paciente desde el portal",
    affectedFields: [ "status", "cancelledBy" ],
    fieldsBefore: { status: "SCHEDULED", cancelledBy: null },
    fieldsAfter: { status: "CANCELLED", cancelledBy: "PATIENT" },
    fieldLabels: null,
    ipAddress: "203.0.113.7",
    ...overrides,
  };
}

const renderDrawer = (log: AuditLog) => render(
  <FocusTrapProvider>
    <AuditDrawer log={log} onClose={vi.fn()} />
  </FocusTrapProvider>,
);

describe("audit pills", () => {
  it("label the portal entity types", () => {
    render(<><EntityTypePill entityType={EntityType.BOOKING_REQUEST} /><EntityTypePill entityType={EntityType.PATIENT_CONSENT} /></>);
    expect(screen.getByText("Solicitud de reserva")).toBeInTheDocument();
    expect(screen.getByText("Consentimiento")).toBeInTheDocument();
  });

  it("show an unknown value instead of crashing", () => {
    render(<EntityTypePill entityType={"SOMETHING_NEW" as EntityType} />);
    expect(screen.getByText("SOMETHING_NEW")).toBeInTheDocument();
    expect(entityTypeLabel("SOMETHING_NEW" as EntityType)).toBe("SOMETHING_NEW");
    expect(actionTypeLabel("ARCHIVE" as ActionType)).toBe("ARCHIVE");
    expect(actionTypeLabel(ActionType.CREATE)).toBe("Creación");
  });

  it("render table labels with a colored icon, falling back to the raw value", () => {
    const { container } = render(<>
      <ActionLabel action={ActionType.DELETE} />
      <EntityTypeLabel entityType={EntityType.BOOKING_REQUEST} />
      <ActionLabel action={"ARCHIVE" as ActionType} />
    </>);
    expect(screen.getByText("Eliminación")).toBeInTheDocument();
    expect(screen.getByText("Solicitud de reserva")).toBeInTheDocument();
    expect(screen.getByText("ARCHIVE")).toBeInTheDocument();
    expect(container.querySelectorAll("svg")).toHaveLength(2);
  });
});

describe("AuditDrawer", () => {
  it("shows portal changes with Spanish labels and the source", () => {
    renderDrawer(makeLog());
    expect(screen.getByText("Cancelada por")).toBeInTheDocument();
    expect(screen.getByText("Paciente")).toBeInTheDocument();
    expect(screen.getByText("Agendada")).toBeInTheDocument();
    expect(screen.getByText("Cancelada")).toBeInTheDocument();
    expect(screen.getByText("Portal de pacientes")).toBeInTheDocument();
  });

  it("formats dates in the display timezone", () => {
    const acceptedAt = "2026-11-03T15:00:00.000Z";
    renderDrawer(makeLog({
      entityType: EntityType.PATIENT_CONSENT,
      actionType: ActionType.CREATE,
      affectedFields: [ "kind", "policyVersion", "acceptedAt" ],
      fieldsBefore: null,
      fieldsAfter: { kind: "DATA_PROCESSING", policyVersion: "2026-10-19", acceptedAt },
    }));
    expect(screen.getByText("Versión de la política")).toBeInTheDocument();
    expect(screen.getByText("Tratamiento de datos")).toBeInTheDocument();
    expect(screen.getAllByText(fmtDateTime(acceptedAt, "America/New_York")).length).toBeGreaterThan(0);
  });

  it("shows a date-named policy version verbatim", () => {
    renderDrawer(makeLog({
      entityType: EntityType.PATIENT_CONSENT,
      actionType: ActionType.CREATE,
      affectedFields: [ "policyVersion" ],
      fieldsBefore: null,
      fieldsAfter: { policyVersion: "2026-10-19" },
    }));
    expect(screen.getByText("2026-10-19")).toBeInTheDocument();
  });

  it("labels the record's payload keys with the labels the server sent, else the humanized key", () => {
    renderDrawer(makeLog({
      entityType: EntityType.MEDICAL_RECORD,
      affectedFields: [ "name", "data.earlyDevelopment", "data.motivoNuevo", "data.fecha" ],
      fieldsBefore: { name: "Ana", "data.earlyDevelopment": "a", "data.motivoNuevo": null },
      fieldsAfter: { name: "Bea", "data.earlyDevelopment": "b", "data.motivoNuevo": "c", "data.fecha": "2024-01-01" },
      fieldLabels: { "data.earlyDevelopment": "Desarrollo temprano", "data.fecha": "Fecha de ingreso" },
    }));
    expect(screen.getByText("Nombre")).toBeInTheDocument();
    expect(screen.getByText("Historia clínica · Desarrollo temprano")).toBeInTheDocument();
    expect(screen.getByText("Historia clínica · Motivo Nuevo")).toBeInTheDocument();
    expect(screen.getByText("Historia clínica · Fecha de ingreso")).toBeInTheDocument();
    expect(screen.getByText("c")).toBeInTheDocument();
    expect(screen.getByText("2024-01-01")).toBeInTheDocument();
  });

  it("labels a release A column with the label the server sent", () => {
    renderDrawer(makeLog({
      entityType: EntityType.MEDICAL_RECORD,
      affectedFields: [ "genogram" ],
      fieldsBefore: { genogram: null },
      fieldsAfter: { genogram: "g" },
      fieldLabels: { genogram: "Genograma" },
    }));
    expect(screen.getByText("Genograma")).toBeInTheDocument();
  });

  it("labels a type change", () => {
    renderDrawer(makeLog({
      entityType: EntityType.PATIENT,
      affectedFields: [ "patientTypeId" ],
      fieldsBefore: { patientTypeId: "t1" },
      fieldsAfter: { patientTypeId: "t2", snapshotId: "s1" },
    }));
    expect(screen.getByText("Tipo de paciente")).toBeInTheDocument();
  });

  it("shows calendar days without shifting them through the timezone", () => {
    renderDrawer(makeLog({
      entityType: EntityType.PATIENT,
      affectedFields: [ "dateOfBirth" ],
      fieldsBefore: { dateOfBirth: "1990-05-10T00:00:00.000Z" },
      fieldsAfter: { dateOfBirth: "1990-05-11" },
    }));
    expect(screen.getByText(fmtCalendarDay("1990-05-10"))).toBeInTheDocument();
    expect(screen.getByText(fmtCalendarDay("1990-05-11"))).toBeInTheDocument();
    expect(screen.getByText(fmtCalendarDay("1990-05-10"))).toHaveTextContent("10 de mayo de 1990");
  });

  it("breaks a nested reminder into the readable keys that changed", () => {
    const reminder = {
      id: "9deb9b05-2a09-4b4b-a859-ae617f8e125a",
      channel: "WHATSAPP",
      status: "PENDING",
      sendMode: "SCHEDULED",
      sendAt: "2027-11-21T14:00:00.000Z",
      contentSid: "HX4a988ec65d4afaec679c99b3ac218517",
      contentVariables: { 1: "Ana" },
      body: null,
      subject: null,
      patientId: "p1",
      userId: "u1",
      appointmentId: "a1",
    };
    const movedTo = "2027-11-09T14:00:00.000Z";
    renderDrawer(makeLog({
      affectedFields: [ "startAt", "reminder" ],
      fieldsBefore: { startAt: "2027-11-22T14:00:00.000Z", reminder },
      fieldsAfter: { startAt: "2027-11-10T14:00:00.000Z", reminder: { ...reminder, sendAt: movedTo, contentVariables: { 1: "Ana", 2: "x" } } },
    }));
    expect(screen.getByText("Recordatorio · Programado para")).toBeInTheDocument();
    expect(screen.getByText(fmtDateTime(movedTo, "America/New_York"))).toBeInTheDocument();
    expect(screen.queryByText(/Recordatorio · Content/)).not.toBeInTheDocument();
    expect(screen.queryByText(/HX4a988ec65d4afaec679c99b3ac218517|9deb9b05/)).not.toBeInTheDocument();
  });

  it("labels the fields of a nested record that was added", () => {
    renderDrawer(makeLog({
      affectedFields: [ "reminder" ],
      fieldsBefore: { reminder: null },
      fieldsAfter: { reminder: { id: "r1", channel: "WHATSAPP", status: "PENDING", userId: "u1" } },
    }));
    expect(screen.getByText("Recordatorio · Canal")).toBeInTheDocument();
    expect(screen.getByText("WhatsApp")).toBeInTheDocument();
    expect(screen.getByText("Pendiente")).toBeInTheDocument();
    expect(screen.queryByText(/Recordatorio · User/)).not.toBeInTheDocument();
  });

  it("names the attachments, so a rename or a replacement can be told apart", () => {
    const attachment = (name: string) => [ { id: "d1", name, mimeType: "application/pdf", sizeBytes: 2048 } ];
    renderDrawer(makeLog({
      entityType: EntityType.MEDICAL_RECORD,
      affectedFields: [ "documents" ],
      fieldsBefore: { documents: attachment("informe.pdf") },
      fieldsAfter: { documents: attachment("final.pdf") },
    }));
    expect(screen.getByText("Documentos")).toBeInTheDocument();
    expect(screen.getByText("informe.pdf")).toBeInTheDocument();
    expect(screen.getByText("final.pdf")).toBeInTheDocument();
    expect(screen.queryByText("1 elemento")).not.toBeInTheDocument();
  });
});

describe("buildAuditLogQueryString", () => {
  it("sends several sources and the portal patient filter", () => {
    const qs = buildAuditLogQueryString({ source: [ ActionSource.JOB, ActionSource.PUBLIC_PORTAL ], portalPatientId: "p1" });
    expect(qs).toContain("source=JOB&source=PUBLIC_PORTAL");
    expect(qs).toContain("portalPatientId=p1");
  });
});
