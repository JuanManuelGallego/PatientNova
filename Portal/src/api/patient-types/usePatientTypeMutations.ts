import { useCallback } from "react";
import { API_BASE } from "@/src/config/api";
import { useApiMutation } from "@/src/api/base/useApiMutation";
import { fetchWithAuth } from "@/src/api/base/fetchWithAuth";
import { ApiClientError } from "@/src/api/base/apiClients";
import { apiErrorMessage, apiFallback } from "@/src/api/base/errorMessages";
import { ConsentVersion, PatientType } from "@/src/types/PatientType";
import type { TemplateWrite } from "@/src/utils/templateDraft";

const BASE = `${API_BASE}/patient-types`;

export const CONSENT_PDF_MAX_BYTES = 10 * 1024 * 1024;

export function useCreatePatientType() {
    const { mutate, loading, error } = useApiMutation<PatientType>("POST", apiFallback("createPatientType"));
    const createPatientType = useCallback((name: string) => mutate(BASE, { name }), [ mutate ]);
    return { createPatientType, loading, error };
}

export function useRenamePatientType() {
    const { mutate, loading, error } = useApiMutation<PatientType>("PATCH", apiFallback("renamePatientType"));
    const renamePatientType = useCallback((id: string, name: string) => mutate(`${BASE}/${id}`, { name }), [ mutate ]);
    return { renamePatientType, loading, error };
}

export interface PatientTypeRecordChange {
    template: TemplateWrite;
    familyMembersEnabled: boolean;
    subsystemRelationsEnabled: boolean;
}

export function useSavePatientTypeTemplate() {
    const { mutate, loading, error } = useApiMutation<PatientType>("PATCH", apiFallback("saveTemplate"));
    const saveTemplate = useCallback((id: string, change: PatientTypeRecordChange) => mutate(`${BASE}/${id}`, change), [ mutate ]);
    return { saveTemplate, loading, error };
}

export function useSetDefaultPatientType() {
    const { mutate, loading, error } = useApiMutation<PatientType>("POST", apiFallback("setDefaultPatientType"));
    const setDefaultPatientType = useCallback((id: string) => mutate(`${BASE}/${id}/default`), [ mutate ]);
    return { setDefaultPatientType, loading, error };
}

export function useDeletePatientType() {
    const { mutate, loading, error } = useApiMutation("DELETE", apiFallback("deletePatientType"));
    const deletePatientType = useCallback((id: string) => mutate(`${BASE}/${id}`), [ mutate ]);
    return { deletePatientType, loading, error };
}

function readAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error ?? new Error("read failed"));
        reader.readAsDataURL(file);
    });
}

export function consentFileProblem(file: File): string | null {
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return apiFallback("pickPdf");
    if (file.size > CONSENT_PDF_MAX_BYTES) return apiFallback("pdfTooLarge");
    return null;
}

export function useUploadConsentVersion() {
    const { mutate, loading, error } = useApiMutation<ConsentVersion>("POST", apiFallback("uploadConsent"));
    const uploadConsentVersion = useCallback(async (patientTypeId: string, file: File) => {
        const content = await readAsDataUrl(file);
        return mutate(`${BASE}/${patientTypeId}/consent-versions`, { name: file.name, content });
    }, [ mutate ]);
    return { uploadConsentVersion, loading, error };
}

export async function downloadConsentVersion(patientTypeId: string, versionId: string): Promise<Blob> {
    const res = await fetchWithAuth(`${BASE}/${patientTypeId}/consent-versions/${versionId}/download`);
    if (!res.ok) throw new ApiClientError(apiErrorMessage(res.status), res.status);
    return res.blob();
}
