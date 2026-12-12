import type { BlockObjectRequest } from "@notionhq/client";
import { formatDateRange } from "../dates";
import { CATEGORY_LABELS, EVENT_STATUS, SPACES } from "../labels";
import { formatFcfa, formatNumber } from "../text";
import type { Community, Event, EventReport } from "../types";

/** Limite de l'API Notion pour un objet rich_text. */
export const NOTION_TEXT_LIMIT = 2000;
/** Nombre maximal de blocs par requête (création de page ou ajout d'enfants). */
export const NOTION_BLOCKS_PER_REQUEST = 100;

type RichText = { type: "text"; text: { content: string }; annotations?: { bold?: boolean; code?: boolean } };

/** Découpe un texte en segments rich_text de 2 000 caractères maximum. */
export function richText(content: string, annotations?: RichText["annotations"]): RichText[] {
  const text = content.replace(/\r\n/g, "\n");
  if (!text) return [];
  const parts: RichText[] = [];
  for (let i = 0; i < text.length; i += NOTION_TEXT_LIMIT) {
    parts.push({ type: "text", text: { content: text.slice(i, i + NOTION_TEXT_LIMIT) }, ...(annotations ? { annotations } : {}) });
  }
  return parts;
}

export const heading2 = (text: string): BlockObjectRequest => ({
  object: "block",
  type: "heading_2",
  heading_2: { rich_text: richText(text) },
});

export const heading3 = (text: string): BlockObjectRequest => ({
  object: "block",
  type: "heading_3",
  heading_3: { rich_text: richText(text) },
});

export const paragraph = (text: string): BlockObjectRequest => ({
  object: "block",
  type: "paragraph",
  paragraph: { rich_text: richText(text) },
});

export const bullet = (text: string, label?: string): BlockObjectRequest => ({
  object: "block",
  type: "bulleted_list_item",
  bulleted_list_item: {
    rich_text: label ? [...richText(`${label} : `, { bold: true }), ...richText(text)] : richText(text),
  },
});

export const callout = (text: string, icon = "📌", color: "gray_background" | "blue_background" | "yellow_background" = "gray_background"): BlockObjectRequest => ({
  object: "block",
  type: "callout",
  callout: { rich_text: richText(text), icon: { type: "emoji", emoji: icon as "📌" }, color },
});

export const divider = (): BlockObjectRequest => ({ object: "block", type: "divider", divider: {} });

function reportBlocks(report: EventReport): BlockObjectRequest[] {
  const list = (title: string, items: string[]) =>
    items.length ? [heading3(title), ...items.map((t) => bullet(t))] : [];
  return [
    heading2("Bilan de l'événement"),
    callout(report.syntheseExecutive, "🧭", "blue_background"),
    ...(report.chiffresCles.length
      ? [heading3("Chiffres clés"), ...report.chiffresCles.map((k) => bullet(k.valeur, k.libelle))]
      : []),
    ...list("Points forts", report.pointsForts),
    ...list("Axes d'amélioration", report.axesAmelioration),
    ...list("Retombées pour les partenaires", report.retombeesPartenaires),
    ...list("Recommandations", report.recommandations),
  ];
}

/** Contenu complet d'une fiche événement sous forme de blocs Notion. */
export function eventToNotionBlocks(event: Event, communities: Community[] = []): BlockObjectRequest[] {
  const partners = communities.filter((c) => event.communityIds.includes(c.id)).map((c) => c.name);
  const blocks: BlockObjectRequest[] = [
    callout(
      `${EVENT_STATUS[event.status].label} · ${CATEGORY_LABELS[event.category]} · ${formatDateRange(event.startDate, event.endDate)}`,
      "🗓️",
    ),
    heading2("Fiche"),
    bullet(event.venue ? `${SPACES[event.space].label} — ${event.venue}` : SPACES[event.space].label, "Espace"),
    ...(typeof event.actualAttendees === "number"
      ? [
          bullet(
            typeof event.expectedAttendees === "number"
              ? `${formatNumber(event.actualAttendees)} (objectif : ${formatNumber(event.expectedAttendees)})`
              : formatNumber(event.actualAttendees),
            "Participants",
          ),
        ]
      : typeof event.expectedAttendees === "number"
        ? [bullet(`${formatNumber(event.expectedAttendees)} attendus`, "Participants")]
        : []),
    ...(typeof event.budgetFcfa === "number" ? [bullet(formatFcfa(event.budgetFcfa), "Budget")] : []),
    ...(partners.length ? [bullet(partners.join(", "), "Communautés partenaires")] : []),
    bullet(event.id, "Référence"),
  ];
  if (event.summary) blocks.push(heading2("Présentation"), paragraph(event.summary));
  if (event.notes) blocks.push(heading2("Notes de l'équipe"), paragraph(event.notes));
  blocks.push(divider());
  blocks.push(...(event.report ? reportBlocks(event.report) : [paragraph("Le bilan de cet événement n'a pas encore été rédigé.")]));
  if (event.report) {
    blocks.push(
      divider(),
      paragraph(
        `Bilan ${event.report.source === "manuel" ? "rédigé par l'équipe" : "généré automatiquement puis relu"} — exporté depuis Repères.`,
      ),
    );
  }
  return blocks;
}

/** Découpe une liste de blocs en lots compatibles avec l'API. */
export function chunkBlocks<T>(blocks: T[], size = NOTION_BLOCKS_PER_REQUEST): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < blocks.length; i += size) out.push(blocks.slice(i, i + size));
  return out;
}

/** Représentation lisible d'un bloc, pour l'aperçu dans l'interface. */
export interface BlockPreview {
  type: string;
  text: string;
  icon?: string;
}

export function previewBlocks(blocks: BlockObjectRequest[]): BlockPreview[] {
  return blocks.map((block) => {
    const b = block as unknown as Record<string, unknown> & { type: string };
    const body = b[b.type] as { rich_text?: RichText[]; icon?: { emoji?: string } } | undefined;
    return {
      type: b.type,
      text: (body?.rich_text ?? []).map((r) => r.text.content).join(""),
      icon: body?.icon?.emoji,
    };
  });
}
