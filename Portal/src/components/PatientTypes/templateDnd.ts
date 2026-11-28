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

const quoted = (text: string, fallback: string) => (text.trim() ? `«${text.trim()}»` : fallback);

/** Lives across renders of one drag: the announcements are rebuilt when a field crosses sections mid-drag. */
export interface DragSession {
  moved: boolean;
}

export function templateAnnouncements(draft: DraftSection[], session: DragSession): Announcements {
  const locate = (item: Active | Over | null | undefined): { name: string; position: string } | null => {
    const data = dragData(item);
    if (!data) return null;
    const sections = visibleSections(draft);
    const section = sections.find((s) => s.id === data.sectionId);
    const sectionName = `la sección ${quoted(section?.title ?? "", "sin título")}`;
    if (data.type === "section") {
      return { name: sectionName, position: `posición ${sections.indexOf(section!) + 1} de ${sections.length}` };
    }
    if (data.type === "fieldList") return { name: sectionName, position: `en ${sectionName}` };
    const fields = section ? activeFields(section) : [];
    const at = fields.findIndex((f) => f.id === data.fieldId);
    return {
      name: `el campo ${quoted(fields[ at ]?.label ?? "", "sin nombre")}`,
      position: `posición ${at + 1} de ${fields.length} en ${sectionName}`,
    };
  };
  // The draft changes only on drop, so the place an item would take is the one of the item it is over.
  const named = (active: Active) => locate(active)?.name ?? "";
  const spot = (over: Over) => locate(over)?.position ?? "";
  return {
    onDragStart: ({ active }) => {
      session.moved = false;
      return `Tomaste ${named(active)}, ${locate(active)?.position ?? ""}.`;
    },
    // Right after pickup the item is over itself; saying so would cut off the pickup message. Undefined keeps it.
    onDragOver: ({ active, over }) => {
      if (over?.id === active.id && !session.moved) return undefined;
      session.moved = true;
      return over ? `Moviendo ${named(active)}: ${spot(over)}.` : "Aquí no se puede soltar.";
    },
    onDragEnd: ({ active, over }) => (over ? `Soltaste ${named(active)}: ${spot(over)}.` : `Soltaste ${named(active)} sin moverlo.`),
    onDragCancel: ({ active }) => `Cancelaste el movimiento de ${named(active)}.`,
  };
}

export const templateScreenReaderInstructions: ScreenReaderInstructions = {
  draggable:
    "Para mover este elemento, presiona Espacio o Enter. Muévelo con las flechas y presiona Espacio o Enter para soltarlo, o Escape para cancelar.",
};
