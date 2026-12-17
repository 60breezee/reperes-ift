import { auditActionLabel } from "./access/audit-labels";
import { REPORT_TYPES } from "./impact";
import type { AuditEntry } from "./repository/access-types";
import type { DocumentRecord, Event } from "./types";

/** Tableau de bord : ce qui reste à faire, le rythme des événements et l'activité récente. */

export interface DashboardTask {
  key: "a-valider" | "sans-participants" | "sans-compte-rendu" | "conventions" | "comptes";
  count: number;
  label: string;
  detail: string;
  href: string;
  tone: "warn" | "info";
}

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

/** Événements qui comptent dans le suivi : ni fiche à valider, ni brouillon, ni annulation. */
const tracked = (e: Event) => e.status !== "a-valider" && e.status !== "brouillon" && e.status !== "annule";

/**
 * Tâches en attente, calculées sur les fiches du périmètre du demandeur.
 * `conventionAlerts` et `pendingAccounts` ne sont fournis qu'à l'administration.
 */
export function dashboardTasks(input: {
  events: Event[];
  documents: DocumentRecord[];
  today: string;
  /** Vrai pour l'administration, qui valide les fiches ; un responsable de communauté attend cette validation. */
  canValidate: boolean;
  conventionAlerts?: number;
  pendingAccounts?: number;
}): DashboardTask[] {
  const { events, documents, today } = input;
  const toValidate = events.filter((e) => e.status === "a-valider");
  const past = events.filter((e) => tracked(e) && e.endDate < today);
  const documented = new Set(documents.filter((d) => REPORT_TYPES.includes(d.type) && d.eventId).map((d) => d.eventId));
  const withoutAttendance = past.filter((e) => typeof e.actualAttendees !== "number");
  const withoutReport = past.filter((e) => !e.report && !documented.has(e.id));
  // Le plus ancien d'abord : c'est la fiche à compléter en priorité.
  const oldest = (list: Event[]) => [...list].sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const tasks: DashboardTask[] = [];
  if (toValidate.length) {
    tasks.push({
      key: "a-valider",
      count: toValidate.length,
      label: input.canValidate
        ? plural(toValidate.length, "fiche à valider", "fiches à valider")
        : plural(toValidate.length, "fiche en attente de validation", "fiches en attente de validation"),
      detail: input.canValidate
        ? "Proposées par une communauté ou issues d'un compte rendu : à relire avant publication."
        : "L'Institut doit les relire avant leur publication.",
      href: "/evenements?programme=tout&statut=a-valider",
      tone: input.canValidate ? "warn" : "info",
    });
  }
  if (input.conventionAlerts) {
    tasks.push({
      key: "conventions",
      count: input.conventionAlerts,
      label: plural(input.conventionAlerts, "convention arrive à échéance", "conventions arrivent à échéance"),
      detail: "À renouveler ou à clore avant la date d'échéance.",
      href: "/conventions",
      tone: "warn",
    });
  }
  if (withoutAttendance.length) {
    tasks.push({
      key: "sans-participants",
      count: withoutAttendance.length,
      label: plural(withoutAttendance.length, "événement passé sans participants relevés", "événements passés sans participants relevés"),
      detail: `À compléter en premier : ${oldest(withoutAttendance)!.title}.`,
      href: `/evenements/${oldest(withoutAttendance)!.slug}`,
      tone: "info",
    });
  }
  if (withoutReport.length) {
    tasks.push({
      key: "sans-compte-rendu",
      count: withoutReport.length,
      label: plural(withoutReport.length, "événement passé sans compte rendu", "événements passés sans compte rendu"),
      detail: `À documenter en premier : ${oldest(withoutReport)!.title}.`,
      href: "/impact?depot=1",
      tone: "info",
    });
  }
  if (input.pendingAccounts) {
    tasks.push({
      key: "comptes",
      count: input.pendingAccounts,
      label: plural(input.pendingAccounts, "compte en attente d'activation", "comptes en attente d'activation"),
      detail: "Le titulaire doit encore donner son accord et choisir son mot de passe.",
      href: "/comptes",
      tone: "info",
    });
  }
  return tasks;
}

export interface MonthActivity {
  /** « 2026-12 » */
  month: string;
  /** « déc. » */
  label: string;
  /** « décembre 2026 » */
  longLabel: string;
  events: number;
  attendees: number;
  current: boolean;
  upcoming: boolean;
}

const MONTH_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MONTH_LONG = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function shiftMonth(month: string, delta: number): string {
  const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

/** Événements et participants par mois de début, autour du mois en cours. */
export function monthlyActivity(events: Event[], today: string, window: { before?: number; after?: number } = {}): MonthActivity[] {
  const current = today.slice(0, 7);
  const before = window.before ?? 4;
  const after = window.after ?? 1;
  const counted = events.filter(tracked);
  return Array.from({ length: before + after + 1 }, (_, i) => {
    const month = shiftMonth(current, i - before);
    const inMonth = counted.filter((e) => e.startDate.startsWith(month));
    const index = Number(month.slice(5, 7)) - 1;
    return {
      month,
      label: MONTH_SHORT[index],
      longLabel: `${MONTH_LONG[index]} ${month.slice(0, 4)}`,
      events: inMonth.length,
      attendees: inMonth.reduce((sum, e) => sum + (e.actualAttendees ?? 0), 0),
      current: month === current,
      upcoming: month > current,
    };
  });
}

/** « à l'instant », « il y a 12 min », « il y a 3 h », « hier », « il y a 4 j ». */
export function relativeTime(at: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(at).getTime()) / 60_000));
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "hier" : `il y a ${days} j`;
}

export interface ActivityLine {
  id: string;
  at: string;
  when: string;
  who: string;
  what: string;
  /** Titre de la fiche concernée, quand elle existe encore et que son nom n'est pas confidentiel. */
  subject: string | null;
  href: string | null;
  refused: boolean;
}

/** Lectures, vérifications et connexions réussies : elles restent au journal, pas dans le fil d'activité. */
const ROUTINE = /\.(list|read|alerts|status|records|preview|extract-text)$|^(ai\.ask|stats\.read|export\.impact|auth\.login|auth\.logout)$/;

/**
 * Fil d'activité de l'administration : dernières écritures, échecs et refus du journal d'audit.
 * Une ligne ne reprend ni le détail consigné, ni le nom d'une convention ou d'un document.
 */
export function recentActivity(
  entries: AuditEntry[],
  lookup: { users: Map<string, string>; events: Map<string, { title: string; slug: string }>; communities: Map<string, { name: string; slug: string }> },
  now: Date,
  limit = 5,
): ActivityLine[] {
  return entries
    .filter((e) => e.outcome !== "succes" || !ROUTINE.test(e.action))
    .slice(0, limit)
    .map((e) => {
      // Une fiche supprimée n'a plus de titre : son identifiant peut avoir été repris par une fiche plus récente.
      const named = e.resourceId && !e.action.endsWith(".delete") ? e.resourceId : null;
      const event = e.resourceType === "event" && named ? lookup.events.get(named) : undefined;
      const community = e.resourceType === "community" && named ? lookup.communities.get(named) : undefined;
      return {
        id: e.id,
        at: e.at,
        when: relativeTime(e.at, now),
        who: e.userId ? (lookup.users.get(e.userId) ?? "Compte supprimé") : e.action === "user.bootstrap" ? "Serveur" : "Visiteur",
        what: auditActionLabel(e.action),
        subject: event?.title ?? community?.name ?? null,
        href: event ? `/evenements/${event.slug}` : community ? `/communautes/${community.slug}` : null,
        refused: e.outcome !== "succes",
      };
    });
}
