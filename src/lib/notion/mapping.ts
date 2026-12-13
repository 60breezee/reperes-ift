import { CATEGORY_LABELS, EVENT_STATUS, SPACES } from "../labels";
import { normalize } from "../text";
import type { Event, EventCategory, EventStatus, IftSpace } from "../types";

/** Schéma minimal d'une propriété de data source Notion. */
export interface NotionPropertySchema {
  id?: string;
  type: string;
  select?: { options: { name: string }[] };
  status?: { options: { name: string }[] };
  multi_select?: { options: { name: string }[] };
}

export type NotionSchema = Record<string, NotionPropertySchema>;

/** Champs de Repères et noms de propriétés Notion reconnus (insensibles à la casse et aux accents). */
export const PROPERTY_ALIASES = {
  date: ["Date", "Dates", "Période"],
  category: ["Catégorie", "Pôle", "Type"],
  status: ["Statut", "Status", "État"],
  space: ["Espace", "Espace IFT", "Lieu"],
  expected: ["Public attendu", "Participants attendus", "Jauge"],
  actual: ["Participants", "Participants réels"],
  budget: ["Budget"],
  reference: ["ID Repères", "Référence", "ID"],
  summary: ["Résumé", "Description"],
} as const;

export type MappedField = keyof typeof PROPERTY_ALIASES | "title";

const ACCEPTED_TYPES: Record<MappedField, string[]> = {
  title: ["title"],
  date: ["date"],
  category: ["select", "multi_select"],
  status: ["status", "select"],
  space: ["select", "rich_text"],
  expected: ["number"],
  actual: ["number"],
  budget: ["number"],
  reference: ["rich_text"],
  summary: ["rich_text"],
};

export interface PropertyMapping {
  field: MappedField;
  notionName: string | null;
  notionType: string | null;
}

/** Associe chaque champ de Repères à une propriété existante de la base Notion. */
export function resolvePropertyMapping(schema: NotionSchema): PropertyMapping[] {
  const entries = Object.entries(schema);
  const byName = new Map(entries.map(([name, p]) => [normalize(name).trim(), { name, p }]));
  const fields = Object.keys(ACCEPTED_TYPES) as MappedField[];
  return fields.map((field) => {
    if (field === "title") {
      const t = entries.find(([, p]) => p.type === "title");
      return { field, notionName: t?.[0] ?? null, notionType: t ? "title" : null };
    }
    for (const alias of PROPERTY_ALIASES[field]) {
      const hit = byName.get(normalize(alias));
      if (hit && ACCEPTED_TYPES[field].includes(hit.p.type)) {
        return { field, notionName: hit.name, notionType: hit.p.type };
      }
    }
    return { field, notionName: null, notionType: null };
  });
}

const rt = (content: string) => [{ type: "text", text: { content: content.slice(0, 2000) } }];

/** Propriétés Notion d'un événement, limitées aux propriétés présentes dans la base. */
export function eventToNotionProperties(event: Event, schema: NotionSchema): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  for (const m of resolvePropertyMapping(schema)) {
    if (!m.notionName || !m.notionType) continue;
    const name = m.notionName;
    switch (m.field) {
      case "title":
        props[name] = { title: rt(event.title) };
        break;
      case "date":
        props[name] = { date: { start: event.startDate, end: event.endDate !== event.startDate ? event.endDate : null } };
        break;
      case "category": {
        const label = CATEGORY_LABELS[event.category];
        props[name] = m.notionType === "multi_select" ? { multi_select: [{ name: label }] } : { select: { name: label } };
        break;
      }
      case "status": {
        const label = EVENT_STATUS[event.status].label;
        if (m.notionType === "status") {
          // Les options d'une propriété « status » ne peuvent pas être créées par l'API.
          // « Terminé » s'appelait « Archivé » : les deux libellés sont acceptés.
          const accepted = event.status === "termine" ? [label, "Archivé", "Done", "Terminé"] : [label];
          const option = schema[name].status?.options.find((o) => accepted.some((a) => normalize(o.name) === normalize(a)));
          if (option) props[name] = { status: { name: option.name } };
        } else {
          props[name] = { select: { name: label } };
        }
        break;
      }
      case "space":
        props[name] =
          m.notionType === "select" ? { select: { name: SPACES[event.space].label } } : { rich_text: rt(SPACES[event.space].label) };
        break;
      case "expected":
        if (typeof event.expectedAttendees === "number") props[name] = { number: event.expectedAttendees };
        break;
      case "actual":
        if (typeof event.actualAttendees === "number") props[name] = { number: event.actualAttendees };
        break;
      case "budget":
        if (typeof event.budget === "number") props[name] = { number: event.budget };
        break;
      case "reference":
        props[name] = { rich_text: rt(event.id) };
        break;
      case "summary":
        props[name] = { rich_text: rt(event.summary) };
        break;
    }
  }
  return props;
}

/* Lecture d'une page Notion */

type PropValue = {
  type: string;
  title?: { plain_text: string }[];
  rich_text?: { plain_text: string }[];
  date?: { start: string; end: string | null } | null;
  select?: { name: string } | null;
  status?: { name: string } | null;
  multi_select?: { name: string }[];
  number?: number | null;
};

function textOf(v: PropValue | undefined): string {
  if (!v) return "";
  if (v.type === "title") return (v.title ?? []).map((t) => t.plain_text).join("");
  if (v.type === "rich_text") return (v.rich_text ?? []).map((t) => t.plain_text).join("");
  if (v.type === "select") return v.select?.name ?? "";
  if (v.type === "status") return v.status?.name ?? "";
  if (v.type === "multi_select") return v.multi_select?.[0]?.name ?? "";
  return "";
}

function matchLabel<K extends string>(value: string, labels: Record<K, string>): K | undefined {
  const n = normalize(value);
  if (!n) return undefined;
  const entries = Object.entries(labels) as [K, string][];
  return (entries.find(([, l]) => normalize(l) === n) ?? entries.find(([k, l]) => n.includes(normalize(l)) || normalize(l).includes(n) || n === k))?.[0];
}

export function detectSpace(text: string): IftSpace | undefined {
  const n = normalize(text);
  if (/jimi\s*hope|grande scene/.test(n)) return "scene-jimi-hope";
  if (/magic mirrors/.test(n)) return "magic-mirrors";
  if (/mediatheque/.test(n)) return "mediatheque";
  if (/jardin/.test(n)) return "jardins";
  if (/salle de conference/.test(n)) return "salle-conference";
  if (/salle bleue/.test(n)) return "salle-bleue";
  if (/petite salle|salle de cours/.test(n)) return "petite-salle";
  if (/hors les murs|grand lome/.test(n)) return "hors-les-murs";
  return undefined;
}

export interface ImportedEventFields {
  notionPageId: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  category?: EventCategory;
  status?: EventStatus;
  space?: IftSpace;
  venue: string;
  expectedAttendees?: number;
  actualAttendees?: number | null;
  budget?: number;
  reference?: string;
  summary: string;
}

/** Convertit une page de la base Événements en champs Repères. */
export function notionPageToEventFields(
  page: { id: string; properties: Record<string, PropValue> },
  schema: NotionSchema,
): ImportedEventFields {
  const mapping = new Map(resolvePropertyMapping(schema).map((m) => [m.field, m.notionName]));
  const get = (f: MappedField) => {
    const name = mapping.get(f);
    return name ? page.properties[name] : undefined;
  };
  const date = get("date")?.date ?? null;
  const spaceText = textOf(get("space"));
  const statusLabels = Object.fromEntries(Object.entries(EVENT_STATUS).map(([k, v]) => [k, v.label])) as Record<EventStatus, string>;
  const spaceLabels = Object.fromEntries(Object.entries(SPACES).map(([k, v]) => [k, v.label])) as Record<IftSpace, string>;
  const num = (f: MappedField) => {
    const v = get(f)?.number;
    return typeof v === "number" ? Math.max(0, Math.round(v)) : undefined;
  };
  return {
    notionPageId: page.id,
    title: textOf(get("title")).trim() || "Événement sans titre",
    startDate: date?.start?.slice(0, 10) ?? null,
    endDate: (date?.end ?? date?.start)?.slice(0, 10) ?? null,
    category: matchLabel(textOf(get("category")), CATEGORY_LABELS),
    status: /^archive/.test(normalize(textOf(get("status")))) ? "termine" : matchLabel(textOf(get("status")), statusLabels),
    space: matchLabel(spaceText, spaceLabels) ?? detectSpace(spaceText),
    venue: spaceText,
    expectedAttendees: num("expected"),
    actualAttendees: get("actual") ? (num("actual") ?? null) : undefined,
    budget: num("budget"),
    reference: textOf(get("reference")) || undefined,
    summary: textOf(get("summary")),
  };
}
