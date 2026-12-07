/* eslint-disable jsx-a11y/alt-text */
import { Document, Image, Page, Text, View, pdf } from "@react-pdf/renderer";
import { FormValues, Relationship, Sex, RelationshipStatus, SubsystemType, type RecordPatientType } from "@/src/types/MedicalRecord";
import type { useTranslations } from "next-intl";
import { type EnumLabels } from "@/src/i18n/enumLabels";
import type { Language } from "@/src/i18n/languages";
import { recordLayout, type RecordCard } from "@/src/utils/recordLayout";
import { fmtCalendarDay, getAge, todayString } from "@/src/utils/TimeUtils";
import { S } from "@/src/styles/medicalRecordsPDFStyle";
import { User } from "@/src/types/User";

export interface PdfWords {
  labels: EnumLabels;
  t: ReturnType<typeof useTranslations<"Records.pdf">>;
  records: ReturnType<typeof useTranslations<"Records">>;
  language: Language;
}

const val = (v?: string, fallback = "—") => (v?.trim() ? v.trim() : fallback);

const isSex = (value: string): value is Sex => (Object.values(Sex) as string[]).includes(value);
const isRelationship = (value: string): value is Relationship => (Object.values(Relationship) as string[]).includes(value);

const sexLabel = (labels: EnumLabels, sex?: string) => (sex && isSex(sex) ? labels.sex(sex) : sex) || "—";

const relationshipLabel = (labels: EnumLabels, rel?: string) =>
  (rel && isRelationship(rel) ? labels.relationship(rel) : rel) || "—";

const AUTHOR = "Patient Nova";

function Field({
  label,
  value,
  last = false,
  underline = false,
  isText = false,
  empty: emptyText,
}: {
  label: string;
  value?: string;
  last?: boolean;
  underline?: boolean;
  isText?: boolean;
  empty: string;
}) {
  const empty = !value?.trim();
  return (
    <View style={[ S.field, last ? S.fieldLast : {}, underline ? S.fieldUnderline : {} ]}>
      <Text style={isText ? S.fieldTitle : S.fieldLabel}>{label}</Text>
      <Text style={empty ? S.fieldValueEmpty : S.fieldValue}>
        {empty ? emptyText : value}
      </Text>
    </View>
  );
}

function PageLayout({
  children,
  user,
  t,
}: {
  children: React.ReactNode;
  user: User | null;
  t: PdfWords["t"];
}) {
  return (
    <Page size="A4" style={S.page}>
      <View style={S.body}>{children}</View>
      <View style={S.footer} fixed>
        <Image src={user?.logo} style={S.headerLogo} />
        <Text style={S.footerText}>
          {t("generatedOn", { date: todayString(), author: AUTHOR })}
        </Text>
        <Text
          style={S.footerBrand}
          render={({ pageNumber, totalPages }) => t("page", { page: pageNumber, total: totalPages })}
        />
      </View>
    </Page>
  );
}

function FamilyMembers(form: FormValues, { labels, t, records }: PdfWords) {
  const empty = t("noInfo");
  return !form.familyMembers?.length ? (
    <Text style={S.emptyText}>{t("noFamily")}</Text>
  ) : (
    form.familyMembers.map((member, i) => (
      <View
        key={i}
        wrap={false}
        style={S.memberCard}
      >
        <Text style={S.memberName}>
          {val(member.name, t("member", { n: i + 1 }))} — {relationshipLabel(labels, member.relationship)}
        </Text>
        <View style={S.row2}>
          <View>
            <Field label={records("sex")} value={sexLabel(labels, member.sex)} last empty={empty} />
          </View>
          <View >
            <Field label={records("age")} value={member.age} last empty={empty} />
          </View>
        </View>
        <View style={S.row2}>
          <Field label={t("relationDescription")} value={member.relation} last empty={empty} />
        </View>
      </View>
    ))
  )
}

function TemplateValues(card: RecordCard, form: FormValues, empty: string) {
  return card.fields.map((field, i, arr) => (
    <View key={field.key}>
      <Field isText label={field.label} value={form.data[ field.key ]} last={i === arr.length - 1} empty={empty} />
      <View style={S.divider} />
    </View>
  ));
}

function EvolutionNotes(form: FormValues, t: PdfWords["t"]) {
  return !form.evolutionNotes?.length ? (
    <Text style={S.emptyText}>{t("noNotes")}</Text>
  ) : (
    [ ...form.evolutionNotes ]
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
      .map((note, i, arr) => (
        <View
          key={i}
          style={[ S.noteCard, i === arr.length - 1 ? S.noteCardLast : {} ]}
        >
          <Text style={S.noteDate}>
            {t("note", { label: note.date ? fmtCalendarDay(note.date) : `#${i + 1}` })}
          </Text>
          <Text style={S.noteText}>{val(note.text, t("noContent"))}</Text>
          {i < arr.length - 1 && <View style={S.divider} />}
        </View>
      ))
  )
}

function SubsystemRelationsTable(form: FormValues, { labels, t, records }: PdfWords) {
  const relations = form.subsystemRelations || [];

  if (!relations.length) {
    return (
      <Text style={S.emptyText}>
        {t("noRelations")}
      </Text>
    );
  }

  const subsistems = Object.values(SubsystemType).filter((s) =>
    relations.some((r) => r.subsystem === s)
  );

  return (
    <View style={{ marginBottom: 16 }}>

      {/* ── Header row 1: group labels ── */}
      <View style={{ flexDirection: "row", borderBottom: "1px solid #ddd" }}>
        <Text style={{ width: "30%", fontSize: 9, paddingBottom: 4 }} />
        <Text
          style={{
            width: "14%",
            fontSize: 9,
            fontWeight: "bold",
            textAlign: "center",
            paddingBottom: 4,
          }}
        >
          {t("functional")}
        </Text>
        <Text
          style={{
            width: "56%",
            fontSize: 9,
            fontWeight: "bold",
            textAlign: "center",
            paddingBottom: 4,
            borderLeft: "1px solid #ddd",
          }}
        >
          {t("dysfunctional")}
        </Text>
      </View>

      {/* ── Header row 2: sub-column labels ── */}
      <View
        style={{
          flexDirection: "row",
          borderBottom: "1px solid #ddd",
          backgroundColor: "#fdf0eb",
        }}
      >
        <Text
          style={{
            width: "30%",
            fontSize: 9,
            fontWeight: "bold",
            paddingVertical: 4,
            paddingRight: 8,
          }}
        >
          {records("subsystem")}
        </Text>
        <Text
          style={{
            width: "14%",
            fontSize: 9,
            textAlign: "center",
            paddingVertical: 4,
          }}
        />
        <Text
          style={{
            width: "18%",
            fontSize: 9,
            textAlign: "center",
            paddingVertical: 4,
            borderLeft: "1px solid #ddd",
          }}
        >
          {records("communication")}
        </Text>
        <Text
          style={{
            width: "19%",
            fontSize: 9,
            textAlign: "center",
            paddingVertical: 4,
            borderLeft: "1px solid #ddd",
          }}
        >
          {records("hierarchy")}
        </Text>
        <Text
          style={{
            width: "19%",
            fontSize: 9,
            textAlign: "center",
            paddingVertical: 4,
            borderLeft: "1px solid #ddd",
          }}
        >
          {records("limits")}
        </Text>
      </View>

      {/* ── Body rows ── */}
      {subsistems.map((subsystem) => {
        const has = (status: RelationshipStatus) =>
          relations.some(
            (r) => r.subsystem === subsystem && r.status === status
          );

        return (
          <View
            key={subsystem}
            style={{
              flexDirection: "row",
              borderBottom: "1px solid #eee",
              paddingVertical: 6,
            }}
          >
            <Text style={{ width: "30%", paddingRight: 8, fontSize: 10 }}>
              {labels.subsystem(subsystem)}
            </Text>
            <Text style={{ width: "14%", fontSize: 10, textAlign: "center" }}>
              {has(RelationshipStatus.FUNCIONAL) ? "X" : ""}
            </Text>
            <Text
              style={{
                width: "18%",
                fontSize: 10,
                textAlign: "center",
                borderLeft: "1px solid #eee",
              }}
            >
              {has(RelationshipStatus.DISFUNCIONAL_COMUNICACION) ? "X" : ""}
            </Text>
            <Text
              style={{
                width: "19%",
                fontSize: 10,
                textAlign: "center",
                borderLeft: "1px solid #eee",
              }}
            >
              {has(RelationshipStatus.DISFUNCIONAL_JERARQUIA) ? "X" : ""}
            </Text>
            <Text
              style={{
                width: "19%",
                fontSize: 10,
                textAlign: "center",
                borderLeft: "1px solid #eee",
              }}
            >
              {has(RelationshipStatus.DISFUNCIONAL_LIMITES) ? "X" : ""}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function Identity(form: FormValues, { labels, t, records }: PdfWords) {
  const empty = t("noInfo");
  return (
    <>
      <View style={S.row2}>
        <View style={S.col}>
          <Field label={records("fullName")} value={form.name} empty={empty} />
        </View>
        <View style={S.col}>
          <Field label={t("nationalId")} value={form.nationalId || "—"} empty={empty} />
        </View>
        <View style={S.col}>
          <Field label={records("sex")} value={sexLabel(labels, form.sex)} empty={empty} />
        </View>
      </View>
      <View style={S.row2}>
        <View style={S.col}>
          <Field
            label={records("birthDate")}
            value={form.birthDate ? fmtCalendarDay(form.birthDate) : "—"}
            empty={empty}
          />
        </View>
        <View style={S.col}>
          <Field label={records("age")} value={form.birthDate ? String(getAge(form.birthDate) ?? "—") : "—"} empty={empty} />
        </View>
        <View style={S.col}>
          <Field label={records("birthPlace")} value={form.birthPlace || "—"} empty={empty} />
        </View>
      </View>
      <View style={S.divider} />
    </>
  );
}

export function MedicalRecordPDF({ form, type, user, words }: { form: FormValues; type: RecordPatientType; user: User | null; words: PdfWords }) {
  const { t, records } = words;
  const cards = recordLayout(type.template, {
    familyMembers: type.familyMembersEnabled,
    subsystemRelations: type.subsystemRelationsEnabled,
    words: { general: records("generalTitle"), family: records("familyTitle") },
  });
  return (
    <Document
      title={t("documentTitle", { name: val(form.name, t("patient")) })}
      author={AUTHOR}
      creator={AUTHOR}
      subject={t("title")}
      language={words.language}
    >
      <PageLayout user={user} t={t}>
        <View style={S.headerTop}>
          <Text style={S.headerTitle}>{t("title")}</Text>
          <Image src={user?.altLogo} style={S.headerLogo} />
        </View>
        {cards.map((card, i) => (
          <View key={`${i}-${card.title}`}>
            <Text style={S.fieldTitle}>{card.title}</Text>
            {card.identity && Identity(form, words)}
            {card.familyTable && FamilyMembers(form, words)}
            {TemplateValues(card, form, t("noInfo"))}
            {card.subsystemTable && (
              <View style={{ marginTop: 12 }}>
                <Text style={S.fieldTitle}>{records("subsystemRelations")}</Text>
                {SubsystemRelationsTable(form, words)}
              </View>
            )}
          </View>
        ))}
        <View>
          <Text style={S.fieldTitle}>{records("notes.title")}</Text>
          {EvolutionNotes(form, t)}
        </View>
      </PageLayout>
    </Document>
  );
}

export async function renderMedicalRecordPdf(
  user: User | null,
  form: FormValues,
  type: RecordPatientType,
  words: PdfWords,
): Promise<{ blob: Blob; filename: string }> {
  const blob = await pdf(<MedicalRecordPDF form={form} type={type} user={user} words={words} />).toBlob();
  return { blob, filename: words.t("filename", { id: form.nationalId || words.t("filePatient") }) };
}
