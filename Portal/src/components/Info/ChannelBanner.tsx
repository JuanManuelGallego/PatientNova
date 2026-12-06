"use client";

import { Channel } from "@/src/types/Reminder";
import { CHANNEL_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { RequiredField } from "@/src/components/Info/Required";
import type { ComponentType, ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useEnumLabels } from "@/src/i18n/enumLabels";

interface Props {
  channel: Channel | undefined;
  contact?: string | null;
  required?: boolean;
  warnMissingContact?: boolean;
  marginTop?: number;
}

export function ChannelBox({
  icon: Icon,
  iconSize = 18,
  padding = "10px 14px",
  children,
}: {
  icon?: ComponentType<{ size?: number }>;
  iconSize?: number;
  padding?: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding,
        borderRadius: 8,
        background: "var(--c-info-bg)",
        border: "1px solid var(--c-info-border)",
        fontSize: 14,
        color: "var(--c-gray-900)",
      }}
    >
      {Icon && <Icon size={iconSize} />}
      <span>{children}</span>
    </div>
  );
}

export function ChannelBanner({
  channel,
  contact,
  required = false,
  warnMissingContact = true,
  marginTop = 10,
}: Props) {
  const labels = useEnumLabels();
  const t = useTranslations("Widgets");
  const Icon = channel ? CHANNEL_ICONS[channel] : undefined;

  return (
    <div style={{ marginTop }}>
      <div className="channel-section-label">
        {required ? (
          <RequiredField label={t("notificationChannel")} />
        ) : (
          t("notificationChannel")
        )}
      </div>
      {channel ? (
        <ChannelBox icon={Icon}>
          {t.rich("sendingBy", { channel: labels.channel(channel), b: (chunks) => <strong>{chunks}</strong> })}
          {contact && (
            <span
              style={{
                marginLeft: 6,
                color: "var(--c-gray-400)",
                fontWeight: 400,
              }}
            >
              → {contact}
            </span>
          )}
        </ChannelBox>
      ) : (
        <div
          className="error-inline"
          style={{ display: "flex", alignItems: "center", gap: 6 }}
        >
          <STATUS_ICONS.warning size={14} /> {t("pickPatientForChannel")}
        </div>
      )}
      {channel && !contact && warnMissingContact && (
        <div
          className="error-inline"
          style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 6 }}
        >
          <STATUS_ICONS.warning size={14} /> {t("missingContact", { contact: t(`missingContactOf.${channel}`) })}
        </div>
      )}
    </div>
  );
}
