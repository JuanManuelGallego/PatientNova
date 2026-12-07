"use client";

import { useCallback, useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/src/components/Modals/ConfirmDialog";
import { STATUS_ICONS } from "@/src/config/icons";
import { saveFile } from "@/src/utils/saveFile";
import { useTranslations } from "next-intl";

interface Pending { blob: Blob; filename: string }

export function useSaveFile(): { save: (blob: Blob, filename: string) => Promise<void>; retryDialog: ReactNode } {
  const t = useTranslations("Widgets");
  const [ pending, setPending ] = useState<Pending | null>(null);

  const save = useCallback(async (blob: Blob, filename: string) => {
    if ((await saveFile(blob, filename)) === "needs-tap") setPending({ blob, filename });
  }, []);

  const retryDialog = pending ? (
    <ConfirmDialog
      icon={STATUS_ICONS.success}
      title={t("fileReady")}
      confirmLabel={t("share")}
      confirmVariant="success"
      cancelLabel={t("close")}
      onClose={() => setPending(null)}
      onConfirm={() => {
        const { blob, filename } = pending;
        void saveFile(blob, filename);
        setPending(null);
      }}
    >
      {t("shareHint")}
    </ConfirmDialog>
  ) : null;

  return { save, retryDialog };
}
