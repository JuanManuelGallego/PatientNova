"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ClipboardList, FileText, Upload, Users } from "lucide-react";
import { useFetchPatientTypes } from "@/src/api/patient-types/useFetchPatientTypes";
import {
  consentFileProblem,
  downloadConsentVersion,
  useDeletePatientType,
  useSetDefaultPatientType,
  useUploadConsentVersion,
} from "@/src/api/patient-types/usePatientTypeMutations";
import { useApiQuery } from "@/src/api/base/useApiQuery";
import { API_BASE } from "@/src/config/api";
import { ACTION_ICONS } from "@/src/config/icons";
import { InlineError } from "@/src/components/Info/InlineError";
import { SaveStatusIndicator } from "@/src/components/Info/SaveStatusIndicator";
import { ConfirmDialog } from "@/src/components/Modals/ConfirmDialog";
import { PatientTypeNameModal } from "@/src/components/Modals/PatientTypeNameModal";
import { useSavedFlash } from "@/src/hooks/useSavedFlash";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useAuthContext } from "@/src/providers/AuthContext";
import { isAdminRole } from "@/src/types/User";
import { ConsentVersion, PatientType } from "@/src/types/PatientType";
import { fmtDateTime } from "@/src/utils/TimeUtils";
import { downloadBlob } from "@/src/utils/saveFile";
import { OnlineBadge } from "@/src/components/OnlineBadge";
import { activeFields, toDraft, visibleSections } from "@/src/utils/templateDraft";
import { settingsHref } from "@/src/config/navigation";
import { SettingsList } from "./SettingsList";
import { useTranslations } from "next-intl";
import { apiFallback } from "@/src/api/base/errorMessages";

const ACTION_HEIGHT = 32;
const iconAction = { height: ACTION_HEIGHT, width: ACTION_HEIGHT, padding: 0, justifyContent: "center" } as const;

function fmtSize(bytes: number) {
  if (bytes < 1024) return "< 1 KB";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function VersionList({ patientType, timezone }: { patientType: PatientType; timezone: string }) {
  const t = useTranslations("Settings.patientTypes");
  const { data, loading, error } = useApiQuery<ConsentVersion[]>(
    `${API_BASE}/patient-types/${patientType.id}/consent-versions`,
    t("loadVersionsFailed"),
  );
  const [ downloadError, setDownloadError ] = useState<string | null>(null);

  async function download(version: ConsentVersion) {
    setDownloadError(null);
    try {
      downloadBlob(await downloadConsentVersion(patientType.id, version.id), version.name);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : t("downloadFailed"));
    }
  }

  if (loading && !data) return <p className="form-input-hint">{t("loadingVersions")}</p>;
  if (error) return <InlineError message={error} />;
  return (
    <div className="form-stack" style={{ gap: 6 }} data-testid={`patient-type-versions-${patientType.id}`}>
      {(data ?? []).map((v) => (
        <div key={v.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--c-gray-600)" }}>
          <span style={{ fontWeight: 600 }}>v{v.version}</span>
          <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
            {v.name} · {fmtSize(v.sizeBytes)} · {fmtDateTime(v.createdAt, timezone)}
          </span>
          <button type="button" className="btn-secondary" style={{ padding: "2px 10px", fontSize: 12 }} onClick={() => download(v)}>
            <ACTION_ICONS.download size={14} aria-hidden="true" />
          </button>
        </div>
      ))}
      {downloadError && <InlineError message={downloadError} />}
    </div>
  );
}

function templateSummary(patientType: PatientType, t: ReturnType<typeof useTranslations<"Settings.patientTypes">>): string {
  const sections = visibleSections(toDraft(patientType.template));
  if (sections.length === 0) return t("noFields");
  const fields = sections.reduce((n, s) => n + activeFields(s).length, 0);
  return t("summary", { sections: sections.length, fields });
}

function PatientTypeCard({
  patientType,
  canEdit,
  timezone,
  onRename,
  onDelete,
  onMakeDefault,
  onChanged,
}: {
  patientType: PatientType;
  canEdit: boolean;
  timezone: string;
  onRename: () => void;
  onDelete: () => void;
  onMakeDefault: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations("Settings.patientTypes");
  const fileRef = useRef<HTMLInputElement>(null);
  const { uploadConsentVersion, loading: uploading } = useUploadConsentVersion();
  const [ uploadError, setUploadError ] = useState<string | null>(null);
  const [ showVersions, setShowVersions ] = useState(false);
  const current = patientType.currentVersion;

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[ 0 ];
    e.target.value = "";
    if (!file) return;
    const problem = consentFileProblem(file);
    if (problem) {
      setUploadError(problem);
      return;
    }
    setUploadError(null);
    try {
      await uploadConsentVersion(patientType.id, file);
      onChanged();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : apiFallback("uploadConsent"));
    }
  }

  const patients = t("patients", { count: patientType.patientCount });

  return (
    <div className="location-card" style={{ height: "auto", justifyContent: "flex-start", padding: 0, overflow: "hidden" }} data-testid={`patient-type-card-${patientType.id}`}>
      <div style={{ padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span className="card-icon-tile" aria-hidden="true"><Users size={17} /></span>
        <div style={{ flex: "1 1 160px", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, fontWeight: 600, fontSize: 14, overflowWrap: "anywhere" }}>
            {patientType.name}
            {patientType.isDefault && (
              <OnlineBadge testId={`patient-type-default-badge-${patientType.id}`} label={t("default")} />
            )}
          </div>
          <div style={{ fontSize: 12, color: "var(--c-gray-500)", marginTop: 2 }}>{patients}</div>
        </div>
        {canEdit && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {!patientType.isDefault && (
              <button type="button" className="btn-secondary" style={{ fontSize: 12, height: ACTION_HEIGHT, padding: "0 14px" }} onClick={onMakeDefault} data-testid={`patient-type-default-button-${patientType.id}`}>
                {t("makeDefault")}
              </button>
            )}
            <button
              type="button"
              className="btn-action-edit"
              style={iconAction}
              onClick={onRename}
              aria-label={t("rename", { name: patientType.name })}
              data-testid={`patient-type-rename-button-${patientType.id}`}
            >
              <ACTION_ICONS.edit size={14} aria-hidden="true" />
            </button>
            {!patientType.isDefault && (
              <button
                type="button"
                className="btn-action-delete"
                style={iconAction}
                onClick={onDelete}
                aria-label={t("delete", { name: patientType.name })}
                data-testid={`patient-type-delete-button-${patientType.id}`}
              >
                <ACTION_ICONS.delete size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      <div style={{ padding: "12px 16px", borderTop: "1px solid var(--c-gray-200)", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <ClipboardList size={18} aria-hidden="true" style={{ flexShrink: 0, color: "var(--c-gray-500)" }} />
        <div style={{ flex: "1 1 200px", minWidth: 0, fontSize: 13 }}>
          <div style={{ fontWeight: 600 }}>{t("record")}</div>
          <div style={{ fontSize: 12, color: "var(--c-gray-500)" }} data-testid={`patient-type-template-summary-${patientType.id}`}>
            {templateSummary(patientType, t)}
          </div>
        </div>
        <Link
          href={`${settingsHref("patient-types")}/${patientType.id}`}
          className="btn-secondary"
          style={{ fontSize: 12, textDecoration: "none" }}
          data-testid={`patient-type-template-link-${patientType.id}`}
        >
          {canEdit ? t("editTemplate") : t("viewTemplate")}
        </Link>
      </div>

      <div style={{ padding: "12px 16px", borderTop: "1px solid var(--c-gray-200)", background: "var(--c-gray-50)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <FileText size={18} aria-hidden="true" style={{ flexShrink: 0, color: "var(--c-gray-500)" }} />
          <div style={{ flex: "1 1 200px", minWidth: 0, fontSize: 13 }} data-testid={`patient-type-consent-${patientType.id}`}>
            {current ? (
              <>
                <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{current.name}</div>
                <div style={{ fontSize: 12, color: "var(--c-gray-500)" }}>
                  {t("version", { version: current.version, size: fmtSize(current.sizeBytes), date: fmtDateTime(current.createdAt, timezone) })}
                </div>
              </>
            ) : (
              <span style={{ color: "var(--c-gray-500)" }}>
                {t("noConsent")}
              </span>
            )}
          </div>
          {current && (
            <button type="button" className="btn-secondary" style={{ fontSize: 12 }} onClick={() => setShowVersions((v) => !v)} aria-expanded={showVersions}>
              {showVersions ? t("hideVersions") : t("versions")}
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              className="btn-secondary"
              style={{ fontSize: 12 }}
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              data-testid={`patient-type-upload-button-${patientType.id}`}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Upload size={14} aria-hidden="true" /> {uploading ? t("uploading") : current ? t("uploadNew") : t("uploadPdf")}
              </span>
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,application/pdf"
          style={{ display: "none" }}
          onChange={handleFile}
          data-testid={`patient-type-file-input-${patientType.id}`}
        />
        {uploadError && <div style={{ marginTop: 8 }}><InlineError message={uploadError} /></div>}
        {showVersions && current && <div style={{ marginTop: 10 }}><VersionList key={current.id} patientType={patientType} timezone={timezone} /></div>}
      </div>
    </div>
  );
}

export function PatientTypesTab({ onReady }: { onReady?: () => void } = {}) {
  const t = useTranslations("Settings.patientTypes");
  const { user } = useAuthContext();
  const canEdit = isAdminRole(user?.role);
  const timezone = useDisplayTimezone();
  const { data, loading, error, refetch } = useFetchPatientTypes();
  const saved = useSavedFlash();
  const { setDefaultPatientType } = useSetDefaultPatientType();
  const { deletePatientType, loading: deleting } = useDeletePatientType();

  const [ nameTarget, setNameTarget ] = useState<PatientType | null | undefined>(undefined);
  const [ deleteTarget, setDeleteTarget ] = useState<PatientType | null>(null);
  const [ deleteError, setDeleteError ] = useState<string | null>(null);
  const [ listError, setListError ] = useState<string | null>(null);

  function changed() {
    saved.flash();
    refetch();
  }

  async function makeDefault(type: PatientType) {
    setListError(null);
    try {
      await setDefaultPatientType(type.id);
      changed();
    } catch (err) {
      setListError(err instanceof Error ? err.message : apiFallback("setDefaultPatientType"));
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await deletePatientType(deleteTarget.id);
      setDeleteTarget(null);
      changed();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : apiFallback("deletePatientType"));
    }
  }

  return (
    <div className="settings-stack">
      <SettingsList<PatientType>
        id="patient-types"
        title={t("title")}
        description={t("description")}
        newLabel={canEdit ? t("new") : undefined}
        newTestId="settings-new-patient-type-button"
        onNew={canEdit ? () => setNameTarget(null) : undefined}
        items={data ?? undefined}
        loading={loading}
        error={error}
        onRetry={() => refetch()}
        empty={{ icon: Users, title: t("emptyTitle"), sub: t("emptySub") }}
        onReady={onReady}
        status={<SaveStatusIndicator saving={false} status={saved.active ? "saved" : "idle"} testId="patient-types-save-state" />}
        renderItem={(t) => (
          <PatientTypeCard
            key={t.id}
            patientType={t}
            canEdit={canEdit}
            timezone={timezone}
            onRename={() => setNameTarget(t)}
            onDelete={() => { setDeleteError(null); setDeleteTarget(t); }}
            onMakeDefault={() => makeDefault(t)}
            onChanged={changed}
          />
        )}
      />
      {listError && <InlineError message={listError} />}
      {nameTarget !== undefined && (
        <PatientTypeNameModal patientType={nameTarget} onClose={() => setNameTarget(undefined)} onSaved={changed} />
      )}
      {deleteTarget && (
        <ConfirmDialog
          icon={ACTION_ICONS.delete}
          title={t("deleteTitle")}
          confirmLabel={t("deleteConfirm")}
          loadingLabel={t("deleting")}
          loading={deleting}
          error={deleteError}
          testId="delete-patient-type-dialog"
          onClose={() => { if (!deleting) setDeleteTarget(null); }}
          onConfirm={confirmDelete}
        >
          <p className="modal-confirm__text">
            {t.rich("deleteBody", { name: deleteTarget.name, b: (chunks) => <strong>{chunks}</strong> })}
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
