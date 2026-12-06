import { apiFallback } from "@/src/api/base/errorMessages";
import { useCallback } from "react";
import { API_BASE } from "@/src/config/api";
import { Channel, Reminder } from "@/src/types/Reminder";
import { useApiMutation } from "@/src/api/base/useApiMutation";

export const useNotify = () => {
    const { mutate, loading, error } = useApiMutation<Reminder>("POST", apiFallback("notify"));
    const notify = useCallback(
        (channel: Channel, payload: Partial<Reminder>) =>
            mutate(`${API_BASE}/notify/${channel.toLowerCase()}`, payload),
        [ mutate ]
    );
    return { notify, loading, error };
};