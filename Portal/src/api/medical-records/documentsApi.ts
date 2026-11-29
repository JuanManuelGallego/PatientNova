import { API_BASE } from "@/src/config/api";
import { fetchWithAuth } from "@/src/api/base/fetchWithAuth";
import { parseEnvelope } from "@/src/api/base/apiClients";
import type { MedicalDocument } from "@/src/types/MedicalRecord";

export interface DocumentUpload {
    name: string;
    /** Base64 data URL. */
    data: string;
}

const documentsUrl = (recordId: string) => `${API_BASE}/medical-records/${recordId}/documents`;

async function send<T>(url: string, method: "POST" | "PATCH" | "PUT" | "DELETE", body?: unknown): Promise<T> {
    const res = await fetchWithAuth(url, {
        method,
        ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    return parseEnvelope<T>(res);
}

export const documentsApi = {
    upload: (recordId: string, file: DocumentUpload) => send<MedicalDocument>(documentsUrl(recordId), "POST", file),
    rename: (recordId: string, id: string, name: string) =>
        send<MedicalDocument>(`${documentsUrl(recordId)}/${id}`, "PATCH", { name }),
    replace: (recordId: string, id: string, file: DocumentUpload) =>
        send<MedicalDocument>(`${documentsUrl(recordId)}/${id}`, "PUT", file),
    remove: async (recordId: string, id: string): Promise<void> => { await send(`${documentsUrl(recordId)}/${id}`, "DELETE"); },
    download: async (recordId: string, id: string): Promise<Blob> => {
        const res = await fetchWithAuth(`${documentsUrl(recordId)}/${id}`);
        if (!res.ok) await parseEnvelope(res);
        return res.blob();
    },
};
