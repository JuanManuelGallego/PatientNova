"use client";

import { memo } from "react";
import { ReminderMode } from "@/src/types/Reminder";
import { DateTimeField } from "@/src/components/Pickers/DateTimeField";
import { StepChannelProps } from "./types";
import { STATUS_ICONS } from "@/src/config/icons";
import { ChannelBox } from "@/src/components/Info/ChannelBanner";
import { useTranslations } from "next-intl";

export const StepChannel = memo(function StepChannel({
  sendMode,
  setMode,
  sentAt,
  setSentAt,
  onNext,
}: StepChannelProps) {
  const t = useTranslations("Reminders.bulk");
  return (
    <div
      className="table-card"
      style={{ padding: 28, display: "flex", flexDirection: "column", gap: 20 }}
    >
      <div>
        <div className="wizard-section-title">{t("channel")}</div>
        <ChannelBox icon={STATUS_ICONS.info} iconSize={20} padding="12px 16px">
          {t.rich("channelHint", { b: (chunks) => <strong>{chunks}</strong> })}
        </ChannelBox>
      </div>
      <div>
        <div className="wizard-section-title">{t("sendType")}</div>
        <div className="form-grid-2">
          {(
            [
              {
                k: ReminderMode.IMMEDIATE,
                title: t("sendNow"),
                sub: t("sendNowSub"),
              },
              {
                k: ReminderMode.SCHEDULED,
                title: t("schedule"),
                sub: t("scheduleSub"),
              },
            ]
          ).map((opt) => (
            <button
              key={opt.k}
              onClick={() => setMode(opt.k)}
              className={`selection-card selection-card--column${sendMode === opt.k ? " selection-card--active" : ""}`}
              style={{ padding: "14px 18px" }}
              data-testid={`bulk-send-option-${opt.k.toLowerCase()}`}
            >
              <span className="patient-preview__name">{opt.title}</span>
              <span className="patient-preview__detail">{opt.sub}</span>
            </button>
          ))}
        </div>
      </div>
      {sendMode === ReminderMode.SCHEDULED && (
        <DateTimeField
          label={t("sendAt")}
          when="future"
          value={sentAt}
          onChange={setSentAt}
          testId="bulk-send-at-picker"
        />
      )}
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          onClick={onNext}
          disabled={sendMode === ReminderMode.SCHEDULED && !sentAt}
          className="btn-primary"
          data-testid="bulk-send-next-button"
        >
          {t("continue")}
        </button>
      </div>
    </div>
  );
});
