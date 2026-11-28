"use client";

import { useMemo } from "react";
import { MedicalRecordCard } from "@/src/components/MedicalRecord/MedicalRecordCard";
import { RecordCardBody } from "@/src/components/MedicalRecord/RecordCardBody";
import { createEmptyForm } from "@/src/types/MedicalRecord";
import { recordLayout } from "@/src/utils/recordLayout";
import { toPreviewTemplate, type DraftSection } from "@/src/utils/templateDraft";
import styles from "./TemplateEditor.module.css";

const noop = () => {};

/** The record form as a patient of this type gets it, built by the same layout as the record page and not editable. */
export function TemplatePreview({ sections, familyMembers, subsystemRelations }: {
  sections: DraftSection[];
  familyMembers: boolean;
  subsystemRelations: boolean;
}) {
  const cards = useMemo(
    () => recordLayout(toPreviewTemplate(sections), { familyMembers, subsystemRelations }),
    [ sections, familyMembers, subsystemRelations ],
  );
  const form = useMemo(() => createEmptyForm(), []);

  return (
    <div className={styles.preview} data-testid="template-preview">
      <p className={styles.previewNote}>
        Así se verá la historia clínica de un paciente de este tipo, con los cambios sin guardar. Las notas de evolución y los
        documentos aparecen al final de todas las historias.
      </p>
      <div className={styles.preview} inert>
        {cards.map((card, i) => (
          <MedicalRecordCard key={`${i}-${card.title}`} title={card.title || "Sin título"}>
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
