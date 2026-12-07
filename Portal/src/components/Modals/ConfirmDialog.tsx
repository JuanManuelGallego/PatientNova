"use client";

import React from "react";
import { useFocusTrap } from "@/src/hooks/useFocusTrap";
import { type LucideIcon, STATUS_ICONS } from "@/src/config/icons";
import { useTranslations } from "next-intl";

interface ConfirmDialogProps {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
  cancelLabel?: string;
  confirmLabel: string;
  confirmVariant?: "danger" | "success";
  loadingLabel?: string;
  loading?: boolean;
  error?: string | null;
  nested?: boolean;
  testId?: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  icon: Icon,
  title,
  children,
  cancelLabel,
  confirmLabel,
  confirmVariant = "danger",
  loadingLabel,
  loading = false,
  error = null,
  nested = false,
  testId,
  onClose,
  onConfirm,
}: ConfirmDialogProps) {
  const t = useTranslations("Modals");
  const { ref: trapRef, handleKeyDown: trapKeyDown } =
    useFocusTrap<HTMLDivElement>(onClose);
  const WarnIcon = STATUS_ICONS.warning;
  return (
    <div
      className={`modal-overlay${nested ? " modal-overlay--nested" : ""}`}
      onClick={onClose}
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
      ref={trapRef}
      onKeyDown={trapKeyDown}
      data-testid={testId}
    >
      <div
        className="modal-panel modal-panel--sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-confirm">
          <div className="modal-confirm__icon modal-confirm__icon-wrap">
            <Icon size={44} style={{ color: "var(--c-gray-400)" }} />
          </div>
          <h2 className="modal-title modal-title--sm">{title}</h2>
          {children}
        </div>
        {error && (
          <div className="error-inline error-inline--flex" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <WarnIcon size={14} /> {error}
          </div>
        )}
        <div className="modal-confirm__actions">
          <button
            onClick={onClose}
            className="btn-secondary btn-block"
            disabled={loading}
            data-testid={testId ? `${testId}-cancel-button` : undefined}
          >
            {cancelLabel ?? t("back")}
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`btn-${confirmVariant} btn-block`}
            data-testid={testId ? `${testId}-confirm-button` : undefined}
          >
            {loading ? (loadingLabel ?? `${confirmLabel}…`) : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
