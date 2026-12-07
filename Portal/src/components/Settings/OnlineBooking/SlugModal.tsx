"use client";

import {
    FormEvent,
    useEffect,
    useId,
    useRef,
    useState,
} from "react";
import { BookingSettings } from "@/src/types/Booking";
import { slugError } from "@/src/utils/bookingAvailability";
import { FieldError, InlineError } from "@/src/components/Info/InlineError";
import { ACTION_ICONS } from "@/src/config/icons";
import { useFocusTrap } from "@/src/hooks/useFocusTrap";
import { WarningHint, type SaveFn } from "./shared";
import { useTranslations } from "next-intl";

export function SlugModal({ settings, suggestion, save, onSaved, onClose }: {
    settings: BookingSettings;
    suggestion: string | null;
    save: SaveFn;
    onSaved: (s: BookingSettings) => void;
    onClose: () => void;
}) {
    const tCommon = useTranslations("Common");
    const tProblems = useTranslations("Booking.problems");
    const t = useTranslations("Booking.slug");
    const [ typed, setSlug ] = useState<string | null>(null);
    const touched = typed !== null;
    const slug = typed ?? settings.bookingSlug ?? suggestion ?? "";
    const [ error, setError ] = useState<string | null>(null);
    const [ saving, setSaving ] = useState(false);
    const close = () => { if (!saving) onClose(); };
    const { ref, handleKeyDown } = useFocusTrap<HTMLDivElement>(close);
    const inputRef = useRef<HTMLInputElement>(null);
    const titleId = useId();
    const hintId = useId();

    useEffect(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
    }, []);

    const creating = !settings.bookingSlug;
    const normalized = slug.trim().toLowerCase();
    const problem = normalized ? slugError(normalized) : null;
    const validation = problem ? tProblems(problem.key, problem.values) : creating && !normalized ? tProblems("slugEmpty") : null;
    const changed = normalized !== (settings.bookingSlug ?? "");
    const isRename = !creating && changed && !!normalized;
    const isClear = !creating && !normalized;
    // shortcut: the domain is only known once the server returns a bookingUrl; before that the prefix is the bare path.
    const prefix = settings.bookingUrl && settings.bookingSlug
        ? settings.bookingUrl.slice(0, -settings.bookingSlug.length)
        : "/book/";

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (saving || !changed || validation) return;
        setError(null);
        setSaving(true);
        try {
            onSaved(await save({ bookingSlug: normalized || null }));
        } catch (err) {
            setError(err instanceof Error ? err.message : tCommon("saveError"));
            setSaving(false);
        }
    }

    return (
        <div className="modal-overlay" onClick={close} onKeyDown={handleKeyDown}>
            <div
                ref={ref}
                className="modal-panel modal-panel--sm"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                onClick={(e) => e.stopPropagation()}
                data-testid="online-booking-slug-modal"
            >
                <div className="modal-header">
                    <h2 id={titleId} className="modal-title modal-title--sm">
                        {creating ? t("create") : t("change")}
                    </h2>
                    <button type="button" onClick={close} className="btn-close" aria-label={tCommon("close")} disabled={saving}>
                        <ACTION_ICONS.close size={16} />
                    </button>
                </div>
                <form className="form-stack" onSubmit={handleSubmit} noValidate>
                    <label className="form-label">
                        {t("link")}
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <span style={{ fontSize: 13, color: "var(--c-gray-500)", wordBreak: "break-all" }}>{prefix}</span>
                            <input
                                ref={inputRef}
                                className="form-input"
                                style={{ flex: 1, minWidth: 160 }}
                                value={slug}
                                onChange={(e) => { setError(null); setSlug(e.target.value); }}
                                maxLength={40}
                                autoComplete="off"
                                spellCheck={false}
                                aria-invalid={touched && !!validation}
                                aria-describedby={hintId}
                                data-testid="online-booking-slug-input"
                            />
                        </div>
                        {touched && validation
                            ? <FieldError id={hintId} message={validation} />
                            : <span id={hintId} className="form-input-hint">{t("hint")}</span>}
                    </label>
                    {isRename && (
                        <WarningHint testId="online-booking-slug-warning">
                            {t("renameWarning")}
                        </WarningHint>
                    )}
                    {isClear && (
                        <WarningHint testId="online-booking-slug-clear-warning">
                            {t("clearWarning")}
                        </WarningHint>
                    )}
                    {error && <InlineError message={error} />}
                    <div className="modal-footer modal-footer--stretch">
                        <button type="button" className="btn-secondary btn-block" onClick={close} disabled={saving} data-testid="online-booking-slug-cancel">
                            {tCommon("cancel")}
                        </button>
                        <button
                            type="submit"
                            className={`${isClear ? "btn-danger" : "btn-primary"} btn-block`}
                            disabled={saving || !changed || !!validation}
                            data-testid="online-booking-slug-save"
                        >
                            {saving ? tCommon("saving") : creating ? t("createButton") : isClear ? t("clearButton") : t("saveButton")}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
