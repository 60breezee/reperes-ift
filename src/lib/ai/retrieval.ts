import { CATEGORY_LABELS, CONVENTION_STATUS, DOCUMENT_TYPE_LABELS, EVENT_STATUS, SPACES } from "../labels";
import { normalize, tokenize, truncate } from "../text";
import type { Citation, Community, DocumentRecord, Event } from "../types";

export interface CorpusItem {
  type: Citation["type"];
  id: string;
  title: string;
  href: string;
  date: string | null;
  text: string;
  /** Texte normalisé (sans accents) utilisé pour le score. */
  index: string;
  titleIndex: string;
}

export function buildCorpus(events: Event[], communities: Community[], documents: DocumentRecord[]): CorpusItem[] {
  const communityName = new Map(communities.map((c) => [c.id, c.name]));
  const items: Omit<CorpusItem, "index" | "titleIndex">[] = [
    ...events.map((e) => ({
      type: "evenement" as const,
      id: e.id,
      title: e.title,
      href: `/evenements/${e.slug}`,
      date: e.startDate,
      text: [
        `${e.title}. ${CATEGORY_LABELS[e.category]}, ${SPACES[e.space].label} (${e.venue}), du ${e.startDate} au ${e.endDate}.`,
        `Statut : ${EVENT_STATUS[e.status].label}.`,
        e.actualAttendees !== null ? `Participants : ${e.actualAttendees} pour ${e.expectedAttendees} attendus.` : `Participants attendus : ${e.expectedAttendees}.`,
        `Budget : ${e.budgetFcfa} FCFA.`,
        e.communityIds.length ? `Partenaires : ${e.communityIds.map((id) => communityName.get(id) ?? id).join(", ")}.` : "",
        e.summary,
        e.notes,
        e.report ? `Bilan : ${e.report.syntheseExecutive} Recommandations : ${e.report.recommandations.join(" ")}` : "",
      ]
        .filter(Boolean)
        .join(" "),
    })),
    ...communities.map((c) => ({
      type: "communaute" as const,
      id: c.id,
      title: c.name,
      href: `/communautes/${c.slug}`,
      date: c.conventionEndDate,
      text: `${c.name} (${c.domain}). ${c.description} Convention : ${CONVENTION_STATUS[c.conventionStatus].label}${c.conventionEndDate ? `, échéance le ${c.conventionEndDate}` : ""}. Référent : ${c.contactName}, ${c.contactRole}.`,
    })),
    ...documents.map((d) => ({
      type: "document" as const,
      id: d.id,
      title: d.title,
      href: `/documents#${d.id}`,
      date: d.date,
      text: `${DOCUMENT_TYPE_LABELS[d.type]}. ${d.rawText}`,
    })),
  ];
  return items.map((i) => ({ ...i, index: normalize(i.text), titleIndex: normalize(i.title) }));
}

export interface SearchHit {
  item: CorpusItem;
  score: number;
  snippet: string;
}

/** Extrait le passage le plus pertinent autour du premier terme trouvé. */
export function snippetFor(item: CorpusItem, terms: string[], size = 220): string {
  const positions = terms.map((t) => item.index.indexOf(t)).filter((p) => p >= 0);
  if (!positions.length) return truncate(item.text, size);
  const start = Math.max(0, Math.min(...positions) - 60);
  const raw = item.text.slice(start, start + size).trim();
  return `${start > 0 ? "…" : ""}${raw}${start + size < item.text.length ? "…" : ""}`;
}

/** Recherche lexicale pondérée (titre × 3), insensible aux accents. */
export function searchCorpus(query: string, corpus: CorpusItem[], limit = 6): SearchHit[] {
  const terms = [...new Set(tokenize(query))];
  if (!terms.length) return [];
  return corpus
    .map((item) => {
      let score = 0;
      for (const t of terms) {
        const stem = t.length > 5 ? t.slice(0, t.length - 1) : t;
        if (item.titleIndex.includes(stem)) score += 3;
        if (item.index.includes(stem)) score += 1 + Math.min(2, item.index.split(stem).length - 2) * 0.25;
      }
      return { item, score, snippet: "" };
    })
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score || (b.item.date ?? "").localeCompare(a.item.date ?? ""))
    .slice(0, limit)
    .map((h) => ({ ...h, snippet: snippetFor(h.item, terms) }));
}

export function toCitation(hit: SearchHit): Citation {
  return { type: hit.item.type, id: hit.item.id, title: hit.item.title, href: hit.item.href, extrait: hit.snippet };
}
