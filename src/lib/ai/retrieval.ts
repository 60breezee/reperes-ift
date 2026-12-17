import { CATEGORY_LABELS, CONVENTION_STATUS, DOCUMENT_TYPE_LABELS, EVENT_STATUS, OFFICIAL_SPACES, SPACES } from "../labels";
import { timeLabelOf } from "../views";
import { normalize, tokenize } from "../text";
import { computeImpact, describeImpact } from "../impact";
import type { Citation, Community, Convention, DocumentRecord, Event } from "../types";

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

/**
 * Index de recherche. `conventions` à null : les conventions sont hors du périmètre du demandeur
 * (ou du destinataire), aucune fiche ni aucun décompte de convention n'est alors produit.
 */
export function buildCorpus(events: Event[], communities: Community[], documents: DocumentRecord[], conventions: Convention[] | null = []): CorpusItem[] {
  const communityName = new Map(communities.map((c) => [c.id, c.name]));
  const items: Omit<CorpusItem, "index" | "titleIndex">[] = [
    ...events.map((e) => ({
      type: "evenement" as const,
      id: e.id,
      title: e.title,
      href: `/evenements/${e.slug}`,
      date: e.startDate,
      text: [
        `${e.title}. ${CATEGORY_LABELS[e.category]}, ${SPACES[e.space].label}${e.venue ? ` (${e.venue})` : ""}, du ${e.startDate} au ${e.endDate}${e.startTime ? `, de ${timeLabelOf(e.startTime, e.endTime)}` : ""}.`,
        `Statut : ${EVENT_STATUS[e.status].label}.`,
        typeof e.actualAttendees === "number"
          ? `Participants : ${e.actualAttendees}${typeof e.expectedAttendees === "number" ? ` pour ${e.expectedAttendees} attendus` : ""}.`
          : typeof e.expectedAttendees === "number"
            ? `Participants attendus : ${e.expectedAttendees}.`
            : "",
        e.communityIds.length ? `Partenaires : ${e.communityIds.map((id) => communityName.get(id) ?? id).join(", ")}.` : "",
        e.impactNote ? `Impact jeunesse : ${e.impactNote}` : "",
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
      date: null,
      text: [
        `${c.name} (${c.domain}). ${c.description}`,
        c.themes?.length ? `Thématiques : ${c.themes.join(", ")}.` : "",
        conventions ? `Conventions enregistrées : ${conventions.filter((x) => x.communityId === c.id).length}.` : "",
        c.contactName ? `Référent : ${c.contactName}${c.contactRole ? `, ${c.contactRole}` : ""}.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    })),
    ...OFFICIAL_SPACES.map((s) => ({
      type: "espace" as const,
      id: s,
      title: SPACES[s].label,
      href: `/evenements?espace=${s}`,
      date: null,
      text: `Espace de l'IFT : ${SPACES[s].label}. Capacité : ${SPACES[s].detail}.`,
    })),
    ...documents.map((d) => ({
      type: "document" as const,
      id: d.id,
      title: d.title,
      href: `/impact#${d.id}`,
      date: d.date,
      text: `${DOCUMENT_TYPE_LABELS[d.type]}. ${d.rawText}`,
    })),
    ...(conventions ?? []).map((c) => ({
      type: "convention" as const,
      id: c.id,
      title: c.title,
      href: `/conventions#${c.id}`,
      date: c.endDate,
      text: [
        `Convention « ${c.title} » avec ${communityName.get(c.communityId) ?? "une communauté"}.`,
        `Statut : ${CONVENTION_STATUS[c.status].label}.`,
        c.signedAt ? `Signée le ${c.signedAt}.` : "",
        c.endDate ? `Échéance le ${c.endDate}.` : "",
        c.summary,
      ]
        .filter(Boolean)
        .join(" "),
    })),
    {
      type: "indicateur" as const,
      id: "impact",
      title: "Indicateurs d'impact jeunesse",
      href: "/impact",
      date: null,
      text: describeImpact(computeImpact(events, communities, documents)),
    },
  ];
  return items.map((i) => ({ ...i, index: normalize(i.text), titleIndex: normalize(i.title) }));
}

export interface SearchHit {
  item: CorpusItem;
  score: number;
  snippet: string;
}

const isWordChar = (ch: string | undefined) => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);

/** Recale une borne sur le début du mot suivant (ou la fin du texte). */
function snapStartToWord(text: string, index: number): number {
  let i = Math.max(0, Math.min(index, text.length));
  if (!(i > 0 && isWordChar(text[i - 1]) && isWordChar(text[i]))) return i;
  while (i < text.length && isWordChar(text[i])) i++;
  // Ponctuation collée au mot suivant (« Deo »,) : on la saute aussi.
  while (i < text.length && !isWordChar(text[i]) && !/\s/.test(text[i]) && !isWordChar(text[i + 1])) i++;
  while (i < text.length && /\s/.test(text[i])) i++;
  return i;
}

/** Recale une borne sur la fin du mot précédent. */
function snapEndToWord(text: string, index: number): number {
  let i = Math.max(0, Math.min(index, text.length));
  if (!(i < text.length && isWordChar(text[i]) && isWordChar(text[i - 1]))) return i;
  while (i > 0 && isWordChar(text[i - 1])) i--;
  while (i > 0 && /\s/.test(text[i - 1])) i--;
  return i;
}

/**
 * Extrait le passage le plus pertinent autour du premier terme trouvé.
 * Les bornes sont recalées sur des limites de mots : jamais de mot coupé.
 */
export function snippetFor(item: CorpusItem, terms: string[], size = 220): string {
  const positions = terms.map((t) => item.index.indexOf(t)).filter((p) => p >= 0);
  if (!positions.length) {
    if (item.text.length <= size) return item.text;
    const end = snapEndToWord(item.text, size - 1);
    return `${item.text.slice(0, end > 0 ? end : size - 1).trimEnd()}…`;
  }
  // La normalisation conserve la longueur (accents décomposés puis retirés, apostrophes remplacées),
  // l'indice trouvé dans item.index correspond donc à item.text.
  const hit = Math.min(...positions);
  let start = Math.max(0, hit - 60);
  if (start > 0) start = snapStartToWord(item.text, start);
  // Pas de ponctuation orpheline en tête d'extrait (« …: l'Institut »).
  while (start < item.text.length && /[\s:;,.—–-]/.test(item.text[start])) start++;
  let end = Math.min(item.text.length, start + size);
  if (end < item.text.length) end = snapEndToWord(item.text, end);
  const raw = item.text.slice(start, end).trim();
  return `${start > 0 ? "…" : ""}${raw}${end < item.text.length ? "…" : ""}`;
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
