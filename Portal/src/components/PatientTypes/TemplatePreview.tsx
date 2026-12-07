"use client";

import { useMemo } from "react";
import { MedicalRecordCard } from "@/src/components/MedicalRecord/MedicalRecordCard";
import { RecordCardBody } from "@/src/components/MedicalRecord/RecordCardBody";
import { createEmptyForm } from "@/src/types/MedicalRecord";
import { recordLayout } from "@/src/utils/recordLayout";
import { toPreviewTemplate, type DraftSection } from "@/src/utils/templateDraft";
import styles from "./TemplateEditor.module.css";
import { useTranslations } from "next-intl";

const noop = () => {};

/** The record form as a patient of this type gets it, built by the same layout as the record page and not editable. */
export function TemplatePreview({ sections, familyMembers, subsystemRelations }: {
  sections: DraftSection[];
  familyMembers: boolean;
  subsystemRelations: boolean;
}) {
  const t = useTranslations("TemplateEditor");
  const tRecords = useTranslations("Records");
  const cards = useMemo(
    () => recordLayout(toPreviewTemplate(sections), { familyMembers, subsystemRelations, words: { general: tRecords("generalTitle"), family: tRecords("familyTitle") } }),
    [ sections, familyMembers, subsystemRelations, tRecords ],
  );
  const form = useMemo(() => createEmptyForm(), []);

  return (
    <div className={styles.preview} data-testid="template-preview">
      <p className={styles.previewNote}>
        {t("previewNote")}
      </p>
      <div className={styles.preview} inert>
        {cards.map((card, i) => (
          <MedicalRecordCard key={`${i}-${card.title}`} title={card.title || t("untitled")}>
            <RecordCardBody
              card={card}
              form={form}
              onIdentity={noop}
              onData={noop}
              onFamilyMembers={noop}
              onSubsystemRelations={noop}
            />
          </MedicalRecordCard>
        ))}
      </div>
    </div>
  );
}
