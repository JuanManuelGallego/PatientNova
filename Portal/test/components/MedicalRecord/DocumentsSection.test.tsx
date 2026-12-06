import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchWithAuth = vi.fn();
vi.mock("@/src/api/base/fetchWithAuth", () => ({ fetchWithAuth: (...a: unknown[]) => fetchWithAuth(...a) }));
const saveFile = vi.fn();
vi.mock("@/src/utils/saveFile", () => ({ saveFile: (...a: unknown[]) => saveFile(...a) }));
vi.mock("@/src/hooks/useDisplayTimezone", () => ({ useDisplayTimezone: () => "America/Bogota" }));

import { DocumentsSection } from "@/src/components/MedicalRecord/DocumentsSection";
import { FocusTrapProvider } from "@/src/hooks/useFocusTrap";
import type { MedicalDocument } from "@/src/types/MedicalRecord";

const doc: MedicalDocument = {
  id: "d1", name: "informe.pdf", mimeType: "application/pdf", sizeBytes: 2048, uploadedAt: "2026-11-01T15:00:00.000Z",
};
const URL_OF_DOCS = /\/medical-records\/r1\/documents$/;
const URL_OF_DOC = /\/medical-records\/r1\/documents\/d1$/;

const ok = (data: unknown, status = 200) => new Response(JSON.stringify({ success: true, data }), { status });
const fail = (error: string, status: number, code?: string) => new Response(JSON.stringify({ success: false, error, ...(code && { code }) }), { status });

const section = (documents: MedicalDocument[] = [ doc ]) => (
  <FocusTrapProvider><DocumentsSection recordId="r1" documents={documents} /></FocusTrapProvider>
);
const choose = async (testId: string, files: File[]) => {
  await act(async () => { fireEvent.change(screen.getByTestId(testId), { target: { files } }); });
};
const pdf = (name: string, content = "%PDF-1.4") => new File([ content ], name, { type: "application/pdf" });
const request = (call = 0) => {
  const [ url, init ] = fetchWithAuth.mock.calls[ call ] as [ string, RequestInit | undefined ];
  return { url, method: init?.method ?? "GET", body: init?.body ? JSON.parse(init.body as string) : undefined };
};

beforeEach(() => {
  fetchWithAuth.mockReset();
  saveFile.mockReset().mockResolvedValue("downloaded");
});

describe("DocumentsSection", () => {
  it("uploads each file in its own request and lists what the server returns", async () => {
    fetchWithAuth
      .mockResolvedValueOnce(ok({ ...doc, id: "d2", name: "a.pdf" }, 201))
      .mockResolvedValueOnce(ok({ ...doc, id: "d3", name: "b.pdf" }, 201));
    render(section([]));

    await choose("medical-document-file-input", [ pdf("a.pdf"), pdf("b.pdf") ]);

    await waitFor(() => expect(screen.getByText("b.pdf")).toBeInTheDocument());
    expect(screen.getByText("a.pdf")).toBeInTheDocument();
    expect(fetchWithAuth).toHaveBeenCalledTimes(2);
    expect(request(0)).toMatchObject({ method: "POST", body: { name: "a.pdf", data: `data:application/pdf;base64,${btoa("%PDF-1.4")}` } });
    expect(request(0).url).toMatch(URL_OF_DOCS);
    expect(Object.keys(request(1).body).sort()).toEqual([ "data", "name" ]);
  });

  it("never sends a file over 5 MB or an empty one", async () => {
    render(section([]));

    await choose("medical-document-file-input", [ new File([ new Uint8Array(5 * 1024 * 1024 + 1) ], "grande.bin") ]);
    expect(screen.getByText(/"grande.bin" supera el límite de 5 MB/)).toBeInTheDocument();

    await choose("medical-document-file-input", [ new File([], "vacio.txt") ]);
    expect(screen.getByText(/"vacio.txt" está vacío/)).toBeInTheDocument();
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it("shows why the server refused an upload and keeps the list", async () => {
    fetchWithAuth.mockResolvedValueOnce(fail("Document too large", 400, "DOCUMENT_TOO_LARGE"));
    render(section());

    await choose("medical-document-file-input", [ pdf("a.pdf") ]);

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("El archivo supera el límite de 5 MB"));
    expect(screen.getByText("informe.pdf")).toBeInTheDocument();
    expect(screen.queryByText("a.pdf")).toBeNull();
  });

  it("downloads the bytes from the server under the document's name", async () => {
    fetchWithAuth.mockResolvedValueOnce(new Response("contenido", { headers: { "Content-Type": "application/pdf" } }));
    render(section());

    await act(async () => { fireEvent.click(screen.getByTestId("medical-document-download-d1")); });

    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    expect(request().url).toMatch(URL_OF_DOC);
    const [ blob, filename ] = saveFile.mock.calls[ 0 ] as [ Blob, string ];
    expect(filename).toBe("informe.pdf");
    expect(await blob.text()).toBe("contenido");
  });

  it("does not save an error response as the file", async () => {
    fetchWithAuth.mockResolvedValueOnce(fail("Medical document not found", 404));
    render(section());

    await act(async () => { fireEvent.click(screen.getByTestId("medical-document-download-d1")); });

    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(saveFile).not.toHaveBeenCalled();
  });

  it("renames with one request, even though Enter is followed by blur", async () => {
    fetchWithAuth.mockResolvedValueOnce(ok({ ...doc, name: "nuevo.pdf" }));
    render(section());
    fireEvent.click(screen.getByTestId("medical-document-rename-d1"));
    const input = within(screen.getByTestId("medical-document-d1")).getByRole("textbox");
    fireEvent.change(input, { target: { value: "  nuevo.pdf " } });

    await act(async () => {
      fireEvent.keyDown(input, { key: "Enter" });
      fireEvent.blur(input);
    });

    await waitFor(() => expect(screen.getByText("nuevo.pdf")).toBeInTheDocument());
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);
    expect(request()).toMatchObject({ method: "PATCH", body: { name: "nuevo.pdf" } });
  });

  it.each([ [ "Escape", "otro.pdf" ], [ "Enter", "informe.pdf" ], [ "Enter", "   " ] ])(
    "sends nothing on %s with the name %j",
    async (key, value) => {
      render(section());
      fireEvent.click(screen.getByTestId("medical-document-rename-d1"));
      const input = within(screen.getByTestId("medical-document-d1")).getByRole("textbox");
      fireEvent.change(input, { target: { value } });

      await act(async () => {
        fireEvent.keyDown(input, { key });
        fireEvent.blur(input);
      });

      expect(fetchWithAuth).not.toHaveBeenCalled();
      expect(screen.getByText("informe.pdf")).toBeInTheDocument();
    },
  );

  it("replaces the file with one PUT", async () => {
    fetchWithAuth.mockResolvedValueOnce(ok({ ...doc, name: "v2.pdf" }));
    render(section());
    fireEvent.click(screen.getByTestId("medical-document-replace-d1"));

    await choose("medical-document-replace-input", [ pdf("v2.pdf") ]);

    await waitFor(() => expect(screen.getByText("v2.pdf")).toBeInTheDocument());
    expect(screen.queryByText("informe.pdf")).toBeNull();
    expect(request()).toMatchObject({ method: "PUT", body: { name: "v2.pdf" } });
    expect(request().url).toMatch(URL_OF_DOC);
  });

  it("removes a document only after the server confirms", async () => {
    fetchWithAuth.mockResolvedValueOnce(fail("boom", 500)).mockResolvedValueOnce(ok({ deleted: true, id: "d1" }));
    render(section());
    const remove = async () => {
      fireEvent.click(screen.getByTestId("medical-document-delete-d1"));
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Sí" })); });
    };

    await remove();
    expect(screen.getByText("informe.pdf")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();

    await remove();
    await waitFor(() => expect(screen.getByText("No hay documentos adjuntos.")).toBeInTheDocument());
    expect(request(1)).toMatchObject({ method: "DELETE" });
  });

  it("starts over from the list of a reloaded record", () => {
    const view = render(section());
    view.rerender(section([ { ...doc, name: "recargado.pdf" } ]));
    expect(screen.getByText("recargado.pdf")).toBeInTheDocument();
  });
});
