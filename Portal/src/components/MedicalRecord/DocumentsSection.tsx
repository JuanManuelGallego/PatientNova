"use client";
import { MedicalDocument } from "@/src/types/MedicalRecord";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useFormatLocale } from "@/src/i18n/LanguageProvider";
import { useRef, useState } from "react";
import {
  FILE_ICONS,
  FILE_ICON_DEFAULT,
  ACTION_ICONS,
  STATUS_ICONS,
} from "@/src/config/icons";
import { Download, RefreshCw, FolderOpen } from "lucide-react";
import { useSaveFile } from "@/src/hooks/useSaveFile";
import { documentsApi } from "@/src/api/medical-records/documentsApi";
import { mutationErrorMessage } from "@/src/api/base/useApiMutation";
import { useTranslations } from "next-intl";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file

function fileIcon(mime: string) {
  const Icon = FILE_ICONS[mime] ?? FILE_ICON_DEFAULT;
  return <Icon size={20} />;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso: string, timezone: string, locale: string) {
  return new Date(iso).toLocaleDateString(locale, {
    timeZone: timezone,
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (e) => resolve(e.target!.result as string);
    reader.readAsDataURL(file);
  });
}

const sizeProblem = (file: File, t: (key: "tooLarge" | "empty", values: { name: string }) => string) => {
  if (file.size > MAX_FILE_BYTES) return t("tooLarge", { name: file.name });
  return file.size === 0 ? t("empty", { name: file.name }) : null;
};

interface Props {
  recordId: string;
  /** As the record was loaded. Later changes are saved here, one attachment at a time. */
  documents: MedicalDocument[];
}

export function DocumentsSection({ recordId, documents: loaded }: Props) {
  const t = useTranslations("Records.docs");
  const timezone = useDisplayTimezone();
  const locale = useFormatLocale();
  const { save, retryDialog } = useSaveFile();
  const fileRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState(loaded);
  const [source, setSource] = useState(loaded);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingRef = useRef<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const replaceRef = useRef<HTMLInputElement>(null);

  if (loaded !== source) {
    setSource(loaded);
    setDocuments(loaded);
  }

  /** One change at a time, so a slow request is never overtaken by the next one. */
  async function run(action: () => Promise<void>, fallback: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(mutationErrorMessage(err, fallback));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const update = (saved: MedicalDocument) =>
    setDocuments((current) => current.map((d) => (d.id === saved.id ? saved : d)));

  // ── Upload ────────────────────────────────────────────────────────────────

  async function handleFiles(files: FileList | null) {
    const chosen = Array.from(files ?? []);
    if (fileRef.current) fileRef.current.value = "";
    if (chosen.length === 0) return;
    await run(async () => {
      setUploading(true);
      try {
        for (const file of chosen) {
          const problem = sizeProblem(file, t);
          if (problem) {
            setError(problem);
            continue;
          }
          const created = await documentsApi.upload(recordId, { name: file.name, data: await readFileAsBase64(file) });
          setDocuments((current) => [created, ...current]);
        }
      } finally {
        setUploading(false);
      }
    }, t("uploadFailed"));
  }

  // ── Replace file ──────────────────────────────────────────────────────────

  async function handleReplace(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const id = replacingId;
    if (replaceRef.current) replaceRef.current.value = "";
    if (!file || !id) return;
    setReplacingId(null);
    const problem = sizeProblem(file, t);
    if (problem) {
      setError(problem);
      return;
    }
    await run(async () => {
      update(await documentsApi.replace(recordId, id, { name: file.name, data: await readFileAsBase64(file) }));
    }, t("replaceFailed"));
  }

  // ── Download ──────────────────────────────────────────────────────────────

  async function handleDownload(doc: MedicalDocument) {
    await run(async () => {
      await save(await documentsApi.download(recordId, doc.id), doc.name);
    }, t("downloadFailed"));
  }

  // ── Rename ────────────────────────────────────────────────────────────────

  function startRename(doc: MedicalDocument) {
    editingRef.current = doc.id;
    setEditingId(doc.id);
    setEditingName(doc.name);
  }

  function endRename() {
    editingRef.current = null;
    setEditingId(null);
  }

  /** Enter and the blur it causes both land here: only the first one saves. */
  async function commitRename(doc: MedicalDocument) {
    if (editingRef.current !== doc.id) return;
    endRename();
    const name = editingName.trim();
    if (!name || name === doc.name) return;
    await run(async () => {
      update(await documentsApi.rename(recordId, doc.id, name));
    }, t("renameFailed"));
  }

  // ── Delete ────────────────────────────────────────────────────────────────

  async function handleDelete(id: string) {
    setConfirmDeleteId(null);
    await run(async () => {
      await documentsApi.remove(recordId, id);
      setDocuments((current) => current.filter((d) => d.id !== id));
    }, t("deleteFailed"));
  }

  // ── Drag-and-drop ─────────────────────────────────────────────────────────

  const [dragging, setDragging] = useState(false);
  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  }

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }} data-testid="documents-section-container">
      {/* Drop zone */}
      <div
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className="dropzone"
        style={{
          border: `2px dashed ${dragging ? "var(--c-brand)" : "var(--c-gray-200)"}`,
          borderRadius: "var(--r-md)",
          background: dragging ? "var(--c-brand-light)" : "var(--c-gray-50)",
          padding: "28px 16px",
          textAlign: "center",
          cursor: "pointer",
          transition: "border-color 0.15s, background 0.15s",
        }}
      >
        <div className="dropzone__icon">
          <FolderOpen size={28} aria-hidden="true" />
        </div>
        <p
          style={{
            margin: 0,
            fontWeight: 600,
            fontSize: 14,
            color: "var(--c-gray-900)",
          }}
        >
          {uploading
            ? t("uploading")
            : t("drop")}
        </p>
        <p
          style={{
            margin: "4px 0 0",
            fontSize: 12,
            color: "var(--c-gray-400)",
          }}
        >
          {t("types")}
        </p>
      </div>
      <input
        ref={fileRef}
        type="file"
        multiple
        style={{ display: "none" }}
        onChange={(e) => handleFiles(e.target.files)}
        data-testid="medical-document-file-input"
      />

      <input
        ref={replaceRef}
        type="file"
        style={{ display: "none" }}
        onChange={handleReplace}
        data-testid="medical-document-replace-input"
      />

      {error && (
        <div className="error-inline" role="alert" style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <STATUS_ICONS.warning size={14} /> {error}
        </div>
      )}

      {documents.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {documents.map((doc) => (
            <div
              key={doc.id}
              data-testid={`medical-document-${doc.id}`}
              style={{
                display: "grid",
                gridTemplateColumns: "36px 1fr auto",
                alignItems: "center",
                gap: 12,
                padding: "10px 14px",
                borderRadius: "var(--r-md)",
                border: "1px solid var(--c-gray-100)",
                background: "var(--c-surface)",
              }}
            >
              {/* Icon */}
              <span style={{ fontSize: 24, lineHeight: 1 }}>
                {fileIcon(doc.mimeType)}
              </span>

              {/* Name + meta */}
              <div style={{ overflow: "hidden" }}>
                {editingId === doc.id ? (
                  <input
                    autoFocus
                    className="form-input form-input--compact"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onBlur={() => void commitRename(doc)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void commitRename(doc);
                      if (e.key === "Escape") endRename();
                    }}
                  />
                ) : (
                  <p
                    style={{
                      margin: 0,
                      fontSize: 13,
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {doc.name}
                  </p>
                )}
                <p
                  style={{
                    margin: "2px 0 0",
                    fontSize: 11,
                    color: "var(--c-gray-400)",
                  }}
                >
                  {formatBytes(doc.sizeBytes)} · {formatDate(doc.uploadedAt, timezone, locale)}
                </p>
              </div>

              {/* Actions */}
              {confirmDeleteId === doc.id ? (
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <span
                    style={{
                      fontSize: 12,
                      color: "var(--c-gray-400)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {t("confirmDelete")}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{
                      padding: "2px 10px",
                      fontSize: 12,
                      color: "var(--c-error)",
                    }}
                    onClick={() => handleDelete(doc.id)}
                  >
                    {t("yes")}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: "2px 10px", fontSize: 12 }}
                    onClick={() => setConfirmDeleteId(null)}
                  >
                    {t("no")}
                  </button>
                </div>
              ) : (
                <div style={{ display: "flex", gap: 4 }}>
                  <ActionBtn
                    title={t("download")}
                    disabled={busy}
                    onClick={() => void handleDownload(doc)}
                    testId={`medical-document-download-${doc.id}`}
                  >
                    <Download size={14} />
                  </ActionBtn>
                  <ActionBtn
                    title={t("rename")}
                    disabled={busy}
                    onClick={() => startRename(doc)}
                    testId={`medical-document-rename-${doc.id}`}
                  >
                    <ACTION_ICONS.edit size={14} />
                  </ActionBtn>
                  <ActionBtn
                    title={t("replace")}
                    disabled={busy}
                    onClick={() => {
                      setReplacingId(doc.id);
                      replaceRef.current?.click();
                    }}
                    testId={`medical-document-replace-${doc.id}`}
                  >
                    <RefreshCw size={14} />
                  </ActionBtn>
                  <ActionBtn
                    title={t("delete")}
                    disabled={busy}
                    onClick={() => setConfirmDeleteId(doc.id)}
                    testId={`medical-document-delete-${doc.id}`}
                  >
                    <ACTION_ICONS.delete size={14} />
                  </ActionBtn>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {retryDialog}

      {documents.length === 0 && !uploading && (
        <p
          style={{
            textAlign: "center",
            fontSize: 13,
            color: "var(--c-gray-400)",
            margin: 0,
          }}
        >
          {t("none")}
        </p>
      )}
    </div>
  );
}

// Small icon button
function ActionBtn({
  onClick,
  title,
  children,
  testId,
  disabled,
}: {
  disabled?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      style={{
        background: "none",
        border: "1px solid var(--c-gray-100)",
        borderRadius: "var(--r-sm)",
        padding: "4px 7px",
        cursor: "pointer",
        fontSize: 14,
        lineHeight: 1,
        color: "var(--c-gray-900)",
      }}
    >
      {children}
    </button>
  );
}
