import type { KeyboardEvent } from "react";

export function fillOnTab(suggestion: string | undefined, onFill: (value: string) => void) {
    return (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== "Tab" || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
        // No preventDefault: Tab still moves to the next field.
        if (suggestion && !e.currentTarget.value) onFill(suggestion);
    };
}
