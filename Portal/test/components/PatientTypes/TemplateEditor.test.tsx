import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TemplateEditor } from "@/src/components/PatientTypes/TemplateEditor";
import { templateAnnouncements } from "@/src/components/PatientTypes/templateDnd";
import { ApiClientError } from "@/src/api/base/apiClients";
import { FocusTrapProvider } from "@/src/hooks/useFocusTrap";
import type { PatientType } from "@/src/types/PatientType";
import { toDraft } from "@/src/utils/templateDraft";
import { createTranslator } from "next-intl";
import messages from "@/messages/es.json";

const tEditor = createTranslator({ locale: "es", messages, namespace: "TemplateEditor" });

const push = vi.fn();
const saveTemplate = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/src/api/patient-types/usePatientTypeMutations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/src/api/patient-types/usePatientTypeMutations")>()),
  useSavePatientTypeTemplate: () => ({ saveTemplate, loading: false, error: null }),
}));
vi.mock("@/src/hooks/useDisplayTimezone", () => ({ useDisplayTimezone: () => "America/Bogota" }));

const field = (key: string, label: string, removedAt: string | null = null) =>
  ({ key, label, kind: "longText" as const, required: false, removedAt });

const familia: PatientType = {
  id: "type-familia",
  name: "Familia",
  isDefault: false,
  template: {
    sections: [
      { title: "Datos generales", fields: [ field("motivo", "Motivo de consulta"), field("viejo", "Campo viejo", "2026-01-01T00:00:00.000Z") ] },
      { title: "Antecedentes", fields: [ field("objetivo", "Objetivo") ] },
      { title: "Retirada", fields: [ field("antiguo", "Antiguo", "2026-01-01T00:00:00.000Z") ] },
    ],
  },
  patientCount: 4,
  currentVersion: null,
  familyMembersEnabled: false,
  subsystemRelationsEnabled: false,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

const onSaved = vi.fn();
const renderEditor = (canEdit = true, type = familia) => render(
  <FocusTrapProvider><TemplateEditor patientType={type} canEdit={canEdit} onSaved={onSaved} /></FocusTrapProvider>,
);
const sections = () => screen.getAllByTestId("template-section");
const lastSent = () => saveTemplate.mock.calls.at(-1)![ 1 ];

beforeEach(() => {
  vi.clearAllMocks();
  saveTemplate.mockImplementation(async (_id: string, change: { template: unknown }) => ({ ...familia, template: change.template }));
});

describe("TemplateEditor", () => {
  it("lists the active sections and fields, hiding removed fields and sections left with only removed ones", () => {
    renderEditor();
    expect(sections()).toHaveLength(2);
    expect(screen.getAllByTestId("template-section-title").map((i) => (i as HTMLInputElement).value)).toEqual([ "Datos generales", "Antecedentes" ]);
    expect(screen.getAllByTestId("template-field-label").map((i) => (i as HTMLInputElement).value)).toEqual([ "Motivo de consulta", "Objetivo" ]);
    expect(screen.queryByDisplayValue("Campo viejo")).toBeNull();
    expect(within(sections()[ 0 ]!).getByText(/muestra también el nombre, el documento/)).toBeInTheDocument();
    expect(screen.queryByTestId("template-save-bar")).toBeNull();
  });

  it("never shows a field's key, and fixes the kind of a saved field", () => {
    renderEditor();
    expect(screen.queryByText("motivo")).toBeNull();
    const saved = screen.getByTestId("template-field-motivo");
    expect(within(saved).queryByTestId("template-field-kind")).toBeNull();
    expect(within(saved).getByText("Varias líneas")).toBeInTheDocument();
  });

  it("builds a section with a new field and saves the whole template with the switches in one request", async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByTestId("template-add-section"));
    expect(screen.getAllByTestId("template-section-title").at(-1)).toHaveFocus();
    await user.keyboard("Evaluación");
    await user.click(within(sections()[ 2 ]!).getByTestId("template-add-field"));
    await user.keyboard("Impresión diagnóstica");
    await user.click(within(within(sections()[ 2 ]!).getByTestId("template-field-kind")).getByRole("combobox", { name: "Tipo de campo" }));
    await user.click(screen.getByRole("option", { name: "Una línea" }));
    await user.click(within(sections()[ 2 ]!).getByTestId("template-field-required"));
    await user.click(screen.getByTestId("template-switch-family"));
    expect(screen.getByTestId("template-save-bar")).toHaveTextContent("Cambios sin guardar");

    await user.click(screen.getByTestId("template-save-button"));
    expect(saveTemplate).toHaveBeenCalledWith("type-familia", expect.objectContaining({ familyMembersEnabled: true, subsystemRelationsEnabled: false }));
    expect(lastSent().template.sections).toEqual([
      { title: "Datos generales", fields: [
        { key: "motivo", label: "Motivo de consulta", kind: "longText", required: false },
        { key: "viejo", label: "Campo viejo", kind: "longText", required: false, removedAt: expect.any(String) },
      ] },
      { title: "Antecedentes", fields: [ { key: "objetivo", label: "Objetivo", kind: "longText", required: false } ] },
      { title: "Evaluación", fields: [ { label: "Impresión diagnóstica", kind: "text", required: true } ] },
      { title: "Retirada", fields: [ { key: "antiguo", label: "Antiguo", kind: "longText", required: false, removedAt: expect.any(String) } ] },
    ]);
    expect(onSaved).toHaveBeenCalled();
    expect(screen.getByTestId("template-save-bar")).not.toHaveTextContent("Cambios sin guardar");
  });

  it("asks before removing a saved field, explaining that its values are kept, and sends it as removed", async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(within(screen.getByTestId("template-field-objetivo")).getByTestId("template-field-remove"));
    const dialog = screen.getByTestId("template-remove-field-dialog");
    expect(dialog).toHaveTextContent("Lo que ya está escrito en él se conserva y se muestra en \"Campos anteriores\"");
    await user.click(within(dialog).getByRole("button", { name: "Sí, eliminar" }));
    expect(screen.queryByTestId("template-field-objetivo")).toBeNull();

    await user.click(screen.getByTestId("template-save-button"));
    expect(lastSent().template.sections.find((s: { title: string }) => s.title === "Antecedentes").fields)
      .toEqual([ { key: "objetivo", label: "Objetivo", kind: "longText", required: false, removedAt: expect.any(String) } ]);
  });

  it("drops an unsaved field without asking", async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(within(sections()[ 1 ]!).getByTestId("template-add-field"));
    await user.click(within(screen.getByTestId(/^template-field-field-new-/)).getByTestId("template-field-remove"));
    expect(screen.queryByTestId("template-remove-field-dialog")).toBeNull();
    expect(screen.queryByTestId("template-save-bar")).toBeNull();
  });

  it("asks before removing a section with saved fields, and keeps them as removed", async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(within(sections()[ 1 ]!).getByTestId("template-section-remove"));
    await user.click(within(screen.getByTestId("template-remove-section-dialog")).getByRole("button", { name: "Sí, eliminar" }));
    expect(sections()).toHaveLength(1);
    await user.click(screen.getByTestId("template-save-button"));
    expect(lastSent().template.sections.map((s: { title: string }) => s.title)).toEqual([ "Datos generales", "Antecedentes", "Retirada" ]);
  });

  it("refuses to save a blank label and points at it", async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(within(sections()[ 0 ]!).getByTestId("template-add-field"));
    await user.click(screen.getByTestId("template-save-button"));
    expect(saveTemplate).not.toHaveBeenCalled();
    const input = within(screen.getByTestId(/^template-field-field-new-/)).getByTestId("template-field-label");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveFocus();
    expect(screen.getByText("Escribe un nombre de hasta 120 caracteres.")).toBeInTheDocument();
  });

  it("shows a server error on the field it names, else next to the save button", async () => {
    const user = userEvent.setup();
    renderEditor();
    saveTemplate.mockRejectedValueOnce(new ApiClientError(
      "La plantilla no es válida: cada campo necesita un nombre de hasta 120 caracteres", 400, undefined,
      [ "template", "sections", 1, "fields", 0, "label" ],
    ));
    await user.type(within(screen.getByTestId("template-field-objetivo")).getByTestId("template-field-label"), "!");
    await user.click(screen.getByTestId("template-save-button"));
    expect(within(screen.getByTestId("template-field-objetivo")).getByRole("alert")).toHaveTextContent("Cada campo necesita un nombre de hasta 120 caracteres.");

    saveTemplate.mockRejectedValueOnce(new ApiClientError(
      "La plantilla no es válida: cambió mientras la editabas. Recarga la página para ver la versión actual", 400,
    ));
    await user.click(screen.getByTestId("template-save-button"));
    expect(screen.getByTestId("template-save-error")).toHaveTextContent("cambió mientras la editabas");
  });

  it("discards changes, and asks before leaving with unsaved ones", async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.type(screen.getAllByTestId("template-section-title")[ 0 ]!, " extra");
    await user.click(screen.getByTestId("template-back-link"));
    const dialog = screen.getByTestId("template-leave-dialog");
    await user.click(within(dialog).getByRole("button", { name: "Seguir editando" }));
    await user.click(screen.getByTestId("template-discard-button"));
    expect(screen.getAllByTestId("template-section-title")[ 0 ]).toHaveValue("Datos generales");
    expect(screen.queryByTestId("template-save-bar")).toBeNull();
  });

  it("previews the record with unsaved changes, the identity fields first and the family table when on", async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.type(within(screen.getByTestId("template-field-objetivo")).getByTestId("template-field-label"), " terapéutico");
    await user.click(screen.getByTestId("template-switch-family"));
    await user.click(screen.getByTestId("template-tab-preview"));
    const preview = screen.getByTestId("template-preview");
    expect(within(preview).getAllByTestId("medical-record-card").map((c) => c.firstChild?.textContent)).toEqual([
      "Datos generales", "Composición familiar", "Antecedentes",
    ]);
    expect(within(preview).getByTestId("general-data-name-input")).toBeInTheDocument();
    expect(within(preview).getByText("Objetivo terapéutico")).toBeInTheDocument();
    expect(within(preview).queryByText("Campo viejo")).toBeNull();
  });

  it("is read-only for a VIEWER", () => {
    renderEditor(false);
    expect(screen.queryByTestId("template-section-title")).toBeNull();
    expect(screen.queryByTestId("template-field-label")).toBeNull();
    expect(screen.queryByTestId("template-add-section")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Mover/ })).toBeNull();
    expect(screen.queryByTestId("template-field-remove")).toBeNull();
    expect(screen.getByTestId("template-switch-family")).toBeDisabled();
    expect(screen.getByText("Motivo de consulta")).toBeInTheDocument();
    expect(screen.getByText(/Solo un administrador puede editarla/)).toBeInTheDocument();
  });

  it("gives every drag handle a Spanish name", () => {
    renderEditor();
    expect(screen.getByRole("button", { name: "Mover la sección «Antecedentes»" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mover el campo «Objetivo»" })).toHaveAttribute("aria-roledescription", "campo reordenable");
  });
});

describe("template drag announcements", () => {
  const draft = toDraft(familia.template);
  const item = (id: string, data: unknown) => ({ id, data: { current: data } }) as never;
  const objetivo = item("dnd-field-objetivo", { type: "field", sectionId: draft[ 1 ]!.id, fieldId: "field-objetivo" });
  const motivo = item("dnd-field-motivo", { type: "field", sectionId: draft[ 0 ]!.id, fieldId: "field-motivo" });

  it("say in Spanish what was taken, where it would land and where it was dropped", () => {
    const announce = templateAnnouncements(draft, { moved: false }, tEditor);
    expect(announce.onDragStart({ active: objetivo })).toBe("Tomaste el campo «Objetivo», posición 1 de 1 en la sección «Antecedentes».");
    expect(announce.onDragOver!({ active: objetivo, over: motivo })).toBe("Moviendo el campo «Objetivo»: posición 1 de 1 en la sección «Datos generales».");
    expect(announce.onDragEnd!({ active: objetivo, over: null })).toBe("Soltaste el campo «Objetivo» sin moverlo.");
    const section = item("dnd-section-1", { type: "section", sectionId: draft[ 1 ]!.id });
    expect(announce.onDragCancel!({ active: section, over: null })).toBe("Cancelaste el movimiento de la sección «Antecedentes».");
  });

  it("keep the pickup message while the item is still over itself, but not once it has moved", () => {
    const session = { moved: false };
    const announce = templateAnnouncements(draft, session, tEditor);
    announce.onDragStart({ active: objetivo });
    expect(announce.onDragOver!({ active: objetivo, over: objetivo })).toBeUndefined();
    announce.onDragOver!({ active: objetivo, over: motivo });
    expect(templateAnnouncements(draft, session, tEditor).onDragOver!({ active: objetivo, over: objetivo }))
      .toBe("Moviendo el campo «Objetivo»: posición 1 de 1 en la sección «Antecedentes».");
  });
});
