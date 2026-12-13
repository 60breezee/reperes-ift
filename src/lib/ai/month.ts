import { normalize } from "../text";
import type { Event } from "../types";
import { snippetFor, type CorpusItem, type SearchHit } from "./retrieval";

const MONTH_NAMES = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

/**
 * Mois visé par une question (« en décembre 2026 », « ce mois »), au format AAAA-MM, ou null.
 * L'année par défaut est celle de la date du jour.
 */
export function monthOfQuestion(question: string, today: string): string | null {
  const q = normalize(question);
  const index = MONTH_NAMES.findIndex((m) => new RegExp("\\b" + m + "\\b").test(q));
  const thisMonth = /\bce mois\b/.test(q);
  if (index < 0 && !thisMonth) return null;
  const month = index >= 0 ? index + 1 : Number(today.slice(5, 7));
  const year = q.match(/\b(20\d{2})\b/)?.[1] ?? today.slice(0, 4);
  return year + "-" + String(month).padStart(2, "0");
}

/**
 * Toutes les fiches événement d'un mois (hors annulés), par ordre chronologique : pour une question
 * de programmation, la recherche lexicale ne doit en laisser aucune de côté.
 */
export function monthEventHits(question: string, events: Event[], corpus: CorpusItem[], today: string): SearchHit[] {
  const prefix = monthOfQuestion(question, today);
  if (!prefix) return [];
  const byId = new Map(corpus.filter((i) => i.type === "evenement").map((i) => [i.id, i]));
  return events
    .filter((e) => (e.startDate.startsWith(prefix) || e.endDate.startsWith(prefix)) && e.status !== "annule")
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || (a.startTime ?? "").localeCompare(b.startTime ?? ""))
    .flatMap((e) => {
      const item = byId.get(e.id);
      return item ? [{ item, score: 1, snippet: snippetFor(item, []) }] : [];
    });
}
