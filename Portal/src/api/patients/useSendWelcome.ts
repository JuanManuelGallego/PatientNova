import { apiFallback } from "@/src/api/base/errorMessages";
import { useCallback } from "react";
import { API_BASE } from "@/src/config/api";
import { useApiMutation } from "@/src/api/base/useApiMutation";

export function useSendWelcome() {
    const { mutate, loading, error } = useApiMutation<{ reminderId: string }>("POST", apiFallback("sendWelcome"));
    const sendWelcome = useCallback((patientId: string) => mutate(`${API_BASE}/patients/${patientId}/welcome`), [ mutate ]);
    return { sendWelcome, loading, error };
}
