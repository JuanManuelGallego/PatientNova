import {
  closestCenter,
  pointerWithin,
  rectIntersection,
  type Active,
  type Announcements,
  type CollisionDetection,
  type Over,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";
import { activeFields, visibleSections, type DraftSection } from "@/src/utils/templateDraft";
import type { useTranslations } from "next-intl";

export type DragData =
  | { type: "section"; sectionId: string }
  | { type: "field"; sectionId: string; fieldId: string }
  | { type: "fieldList"; sectionId: string };

export const sectionDndId = (sectionId: string) => `dnd-${sectionId}`;
export const fieldDndId = (fieldId: string) => `dnd-${fieldId}`;
export const fieldListDndId = (sectionId: string) => `dnd-list-${sectionId}`;

export const dragData = (item: Active | Over | null | undefined) => item?.data.current as DragData | undefined;

/**
 * A section only lands among sections. A field lands on the field under the pointer, else on the field list of the section
 * it is over, so an empty section takes it too.
 */
export const templateCollision: CollisionDetection = (args) => {
  const type = dragData(args.active)?.type;
  if (type === "section") {
    return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => dragData(c as unknown as Over)?.type === "section") });
  }
  const candidates = args.droppableContainers.filter((c) => dragData(c as unknown as Over)?.type !== "section");
  const scoped = { ...args, droppableContainers: candidates };
  const hits = pointerWithin(scoped);
  const found = hits.length > 0 ? hits : rectIntersection(scoped);
  const typeOf = (id: string | number) => dragData(candidates.find((c) => c.id === id) as unknown as Over)?.type;
  const field = found.find((h) => typeOf(h.id) === "field");
  if (field) return [ field ];
  if (found.length > 0) return [ found[ 0 ]! ];
  return closestCenter(scoped);
};

export type TemplateEditorTranslator = ReturnType<typeof useTranslations<"TemplateEditor">>;

const quoted = (t: TemplateEditorTranslator, text: string, fallback: string) =>
  (text.trim() ? t("quoted", { text: text.trim() }) : fallback);

/** Lives across renders of one drag: the announcements are rebuilt when a field crosses sections mid-drag. */
export interface DragSession {
  moved: boolean;
}

export function templateAnnouncements(draft: DraftSection[], session: DragSession, t: TemplateEditorTranslator): Announcements {
  const locate = (item: Active | Over | null | undefined): { name: string; position: string } | null => {
    const data = dragData(item);
    if (!data) return null;
    const sections = visibleSections(draft);
    const section = sections.find((s) => s.id === data.sectionId);
    const sectionName = t("dnd.section", { name: quoted(t, section?.title ?? "", t("untitledLower")) });
    if (data.type === "section") {
      return { name: sectionName, position: t("dnd.sectionPosition", { at: sections.indexOf(section!) + 1, total: sections.length }) };
    }
    if (data.type === "fieldList") return { name: sectionName, position: t("dnd.inSection", { section: sectionName }) };
    const fields = section ? activeFields(section) : [];
    const at = fields.findIndex((f) => f.id === data.fieldId);
    return {
      name: t("dnd.field", { name: quoted(t, fields[ at ]?.label ?? "", t("unnamedLower")) }),
      position: t("dnd.fieldPosition", { at: at + 1, total: fields.length, section: sectionName }),
    };
  };
  // The draft changes only on drop, so the place an item would take is the one of the item it is over.
  const named = (active: Active) => locate(active)?.name ?? "";
  const spot = (over: Over) => locate(over)?.position ?? "";
  return {
    onDragStart: ({ active }) => {
      session.moved = false;
      return t("dnd.picked", { item: named(active), position: locate(active)?.position ?? "" });
    },
    // Right after pickup the item is over itself; saying so would cut off the pickup message. Undefined keeps it.
    onDragOver: ({ active, over }) => {
      if (over?.id === active.id && !session.moved) return undefined;
      session.moved = true;
      return over ? t("dnd.moving", { item: named(active), position: spot(over) }) : t("dnd.noDrop");
    },
    onDragEnd: ({ active, over }) => (over ? t("dnd.dropped", { item: named(active), position: spot(over) }) : t("dnd.droppedInPlace", { item: named(active) })),
    onDragCancel: ({ active }) => t("dnd.cancelled", { item: named(active) }),
  };
}

export const templateScreenReaderInstructions = (t: TemplateEditorTranslator): ScreenReaderInstructions => ({
  draggable: t("dnd.instructions"),
});
