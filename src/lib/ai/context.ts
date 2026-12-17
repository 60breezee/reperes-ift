import { formatDate } from "../dates";
import { CATEGORY_LABELS, CONVENTION_STATUS, DOCUMENT_TYPE_LABELS } from "../labels";
import { normalize } from "../text";
import { isTechCommunity, isTechEvent, techCommunityIds } from "../tech";
import type { ConventionAlert } from "../alerts";
import type { Community, Convention, DocumentRecord, Event } from "../types";
import { monthEventHits, monthOfQuestion } from "./month";
import { searchCorpus, snippetFor, type CorpusItem, type SearchHit } from "./retrieval";

export interface AskData {
  events: Event[];
  communities: Community[];
  documents: DocumentRecord[];
  /** null : les conventions ne font pas partie des données transmises. */
  conventions: Convention[] | null;
  alerts: ConventionAlert[];
}

/** Nombre de fiches issues de la recherche lexicale transmises au modèle. */
export const SEARCH_LIMIT = 8;
/** Plafond de fiches numérotées transmises au modèle (hors liste complète demandée). */
export const MAX_SOURCES = 24;
/** Longueur maximale du texte de chaque fiche dans le contexte. */
export const CONTEXT_CHARS = 900;
/** Lignes d'événements au plus dans la vue d'ensemble. */
const OVERVIEW_EVENTS = 80;

type ListKind = "communaute" | "convention" | "document";

/** Vrai si la question porte sur les conventions, leurs échéances ou leurs engagements. */
export function asksAboutConventions(question: string): boolean {
  return /convention|contrat|accord de partenariat|accord.?cadre/.test(normalize(question));
}

/** Collections entières visées par une question de liste ou de comptage. */
export function listKinds(question: string): Set<ListKind> {
  const q = normalize(question);
  const kinds = new Set<ListKind>();
  if (/communaut|partenaire|organisation|association|collectif|club/.test(q)) kinds.add("communaute");
  if (/convention|contrat|accord/.test(q)) kinds.add("convention");
  if (/compte.?rendu|rapport|document|archive/.test(q)) kinds.add("document");
  return kinds;
}

/**
 * Vue d'ensemble complète et compacte de toutes les collections : le modèle s'y appuie pour compter et énumérer,
 * au lieu de déduire un total des seules fiches trouvées par la recherche.
 */
export function buildOverview(data: AskData, today: string): string {
  const techIds = techCommunityIds(data.communities);
  const names = new Map(data.communities.map((c) => [c.id, c.name]));
  const events = [...data.events].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = events.filter((e) => e.endDate < today).length;
  const techEvents = events.filter((e) => isTechEvent(e, techIds)).length;
  const techCommunities = data.communities.filter(isTechCommunity);
  const lines: string[] = [];

  lines.push(`Communautés partenaires : ${data.communities.length} au total, dont ${techCommunities.length} communautés tech.`);
  for (const c of data.communities) lines.push(`- ${c.name} (${c.domain}${isTechCommunity(c) ? ", communauté tech" : ", partenaire hors tech"})`);

  if (!data.conventions) {
    // Conventions hors périmètre : la vue d'ensemble n'en dit rien, pas même leur nombre.
  } else if (data.conventions.length) {
    lines.push(`Conventions : ${data.conventions.length} enregistrée${data.conventions.length > 1 ? "s" : ""}.`);
    for (const c of data.conventions)
      lines.push(`- ${c.title} avec ${names.get(c.communityId) ?? "une communauté"} : ${CONVENTION_STATUS[c.status].label.toLowerCase()}${c.endDate ? `, échéance le ${formatDate(c.endDate)}` : ""}`);
  } else {
    lines.push("Conventions : aucune convention n'est encore enregistrée.");
  }

  if (data.documents.length) {
    lines.push(`Comptes rendus et documents archivés : ${data.documents.length}.`);
    for (const d of data.documents) lines.push(`- ${d.title} (${DOCUMENT_TYPE_LABELS[d.type]}, ${formatDate(d.date)})`);
  } else {
    lines.push("Comptes rendus et documents archivés : aucun pour le moment.");
  }

  lines.push(`Événements : ${events.length} au total (${past} passés, ${events.length - past} à venir), dont ${techEvents} liés au numérique ou à une communauté tech.`);
  for (const e of events.slice(0, OVERVIEW_EVENTS)) {
    const partners = e.communityIds.map((id) => names.get(id)).filter(Boolean).join(", ");
    const people = typeof e.actualAttendees === "number" ? `${e.actualAttendees} participants` : "participants non relevés";
    lines.push(
      `- ${formatDate(e.startDate)} · ${e.title} · ${CATEGORY_LABELS[e.category]}${isTechEvent(e, techIds) ? " · tech" : ""} · ${e.status === "annule" ? "annulé" : e.endDate < today ? "passé" : "à venir"} · ${people}${partners ? ` · avec ${partners}` : ""}`,
    );
  }
  if (events.length > OVERVIEW_EVENTS) lines.push(`- … et ${events.length - OVERVIEW_EVENTS} autres événements.`);
  return lines.join("\n");
}

/** Sources numérotées : liste complète demandée, mois demandé, puis recherche lexicale. */
export function selectSources(question: string, corpus: CorpusItem[], hits: SearchHit[], events: Event[], today: string): SearchHit[] {
  const kinds = listKinds(question);
  const full: SearchHit[] = corpus.filter((i) => kinds.has(i.type as ListKind)).map((item) => ({ item, score: 1, snippet: snippetFor(item, []) }));
  const monthHits = monthEventHits(question, events, corpus, today);
  const seen = new Set<string>();
  const out: SearchHit[] = [];
  for (const h of [...full, ...monthHits]) {
    if (seen.has(h.item.id)) continue;
    seen.add(h.item.id);
    out.push(h);
  }
  const base = hits.length ? hits : searchCorpus("événement", corpus, 6);
  const room = Math.max(0, (out.length ? Math.max(MAX_SOURCES, out.length) : MAX_SOURCES) - out.length);
  const extra = monthHits.length || full.length ? Math.min(4, room) : Math.min(SEARCH_LIMIT, room);
  let added = 0;
  for (const h of base) {
    if (added >= extra) break;
    if (seen.has(h.item.id)) continue;
    seen.add(h.item.id);
    out.push(h);
    added++;
  }
  return out;
}

export function formatSources(sources: SearchHit[]): string {
  return sources.map((h, i) => "[" + (i + 1) + "] (" + h.item.type + ") " + h.item.title + "\n" + h.item.text.slice(0, CONTEXT_CHARS)).join("\n\n");
}

/** « 2026-12 » → « décembre 2026 ». */
function monthLabel(month: string): string {
  return new Date(month + "-01T00:00:00Z").toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * Consignes de réponse (texte brut, renvois, listes complètes, réponses négatives sans renvoi).
 * Les conventions ne sont jamais transmises au modèle : il doit le dire plutôt que les supposer absentes.
 */
export function askInstructions(today: string, question = ""): string {
  const month = monthOfQuestion(question, today);
  return [
    "Réponds à la question en texte brut (ni Markdown, ni gras), de façon concise.",
    "La « vue d'ensemble » est complète et exacte pour les données fournies : utilise-la pour tout comptage ou toute énumération (communautés, comptes rendus, événements). Un total se lit dans la vue d'ensemble, jamais dans le seul nombre de fiches numérotées.",
    "Pour une question de liste, énumère TOUS les éléments correspondants de la vue d'ensemble, une ligne par élément, par ordre chronologique pour les événements (titre et date écrite comme « 12 décembre 2026 », jamais au format AAAA-MM-JJ), sans en omettre et sans détail superflu.",
    "Quand une collection est vide, dis-le simplement (par exemple « Aucun compte rendu n'est archivé pour le moment. ») sans aucun renvoi ; n'écris jamais « au nombre de 0 ».",
    "Les conventions et les documents confidentiels ne figurent pas dans les données fournies : si la question les concerne, réponds que cette information n'est pas disponible ici, sans rien supposer ni affirmer qu'il n'en existe pas.",
    "Cite par son numéro entre crochets, par exemple [2], seulement une fiche numérotée qui appuie réellement la phrase ; un seul numéro par crochet, placé en fin de phrase ou d'élément (jamais en début de ligne). Ne cite pas de fiche hors sujet.",
    "Si les données ne permettent pas de répondre, dis-le simplement.",
    ...(month
      ? [`La question porte sur ${monthLabel(month)} : ne retiens que les événements dont la date tombe dans ce mois, et écarte ceux d'un autre mois même s'ils figurent dans les données.`]
      : []),
    "Nous sommes le " + formatDate(today) + ".",
  ].join(" ");
}
