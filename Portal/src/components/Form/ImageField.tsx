import { ACTION_ICONS } from "@/src/config/icons";
import { ImageFormat } from "@/src/utils/AvatarHelper";
import { ImageUploadError, readAndResizeImage } from "@/src/utils/imageUpload";
import Image from "next/image";
import { useRef } from "react";
import { useTranslations } from "next-intl";
import { Camera, Upload } from "lucide-react";

interface ImageFieldProps {
  variant?: "circle" | "boxed";
  label?: string;
  hint?: string;
  value: string | null;
  fallback?: React.ReactNode;
  onChange: (value: string | null) => void;
  onError?: (message: string) => void;
  maxSide?: number;
  format?: ImageFormat;
  sizeErrorMessage?: string;
  selectLabel?: string;
  removeLabel?: string;
}

export function ImageField({
  variant = "boxed",
  label,
  hint,
  value,
  fallback,
  onChange,
  onError,
  maxSide = 256,
  format,
  sizeErrorMessage,
  selectLabel,
  removeLabel,
}: ImageFieldProps) {
  const t = useTranslations();
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[ 0 ];
    e.target.value = "";
    if (!file) return;
    const outputFormat =
      format ?? (file.type === "image/png" ? "image/png" : "image/webp");
    try {
      onChange(
        await readAndResizeImage(file, {
          maxSide,
          format: outputFormat,
        }),
      );
      onError?.( "");
    } catch (err) {
      onError?.(err instanceof ImageUploadError
        ? err.kind === "tooLarge" ? sizeErrorMessage ?? t("Widgets.imageTooLarge") : t("Widgets.notImage")
        : t("Widgets.imageError"));
    }
  }

  if (variant === "circle") {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, width: "100%" }}>
        {value ? (
          <Image
            src={value}
            alt={t("Widgets.avatar")}
            width={100}
            height={100}
            style={{
              width: 100,
              height: 100,
              aspectRatio: "1",
              flexShrink: 0,
              borderRadius: "50%",
              objectFit: "cover",
              border: "3px solid var(--c-gray-200)",
            }}
          />
        ) : (
          fallback
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ width: "100%" }}
            onClick={() => inputRef.current?.click()}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", justifyContent: "center" }}>
              <Camera size={14} /> {selectLabel ?? t("Common.upload")}
            </div>
          </button>
          {value && (
            <button
              type="button"
              className="btn-secondary"
              style={{ width: "100%", color: "var(--c-error)" }}
              onClick={() => onChange(null)}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", justifyContent: "center" }}>
                <ACTION_ICONS.delete size={14} /> {removeLabel ?? t("Common.delete")}
              </div>
            </button>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleChange}
          />
          <p style={{ fontSize: 12, color: "var(--c-gray-400)", textAlign: "center", margin: 0 }}>
            {t("Widgets.imageFormats")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {label && (
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: "var(--c-gray-400)",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}
        >
          {label}
        </div>
      )}
      <div
        style={{
          height: 96,
          borderRadius: "var(--r-md)",
          border: "1.5px dashed var(--c-gray-200)",
          background: "var(--c-gray-50)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {value ? (
          <Image
            src={value}
            alt={label ?? t("Widgets.logo")}
            width={200}
            height={88}
            style={{ objectFit: "contain", maxHeight: 88 }}
          />
        ) : (
          <span style={{ fontSize: 12, color: "var(--c-gray-400)" }}>
            {t("Widgets.noLogo")}
          </span>
        )}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button
          type="button"
          className="btn-secondary"
          style={{ flex: 1 }}
          onClick={() => inputRef.current?.click()}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", justifyContent: "center" }}>
            <Upload size={14} /> {selectLabel ?? t("Common.upload")}
          </div>
        </button>
        {value && (
          <button
            type="button"
            className="btn-secondary"
            style={{ flex: 1, color: "var(--c-error)" }}
            onClick={() => onChange(null)}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", justifyContent: "center" }}>
              <ACTION_ICONS.delete size={14} /> {removeLabel ?? t("Common.delete")}
            </div>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={handleChange}
      />
      {hint && (
        <p style={{ fontSize: 12, color: "var(--c-gray-400)", margin: 0 }}>
          {hint}
        </p>
      )}
    </div>
  );
}
