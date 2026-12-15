import type { Impact } from "./impact";
import type { Community, Event } from "./types";

function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (text === "") return "";
  if (/[;"\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function row(values: (string | number | null | undefined)[]): string {
  return values.map(cell).join(";");
}

/**
 * Tableau d'impact au format CSV (séparateur point-virgule, UTF-8 avec BOM, fins CRLF).
 * Les effectifs non relevés restent vides : aucun chiffre n'est ajouté.
 */
export function renderImpactCsv(impact: Impact, events: Event[], communities: Community[]): string {
  const names = new Map(communities.map((c) => [c.id, c.name]));
  const ids = new Map(events.map((e) => [e.id, e.communityIds]));
  const lines = [
    row(["Date", "Événement", "Communautés", "Participants", "Compte rendu", "Note d'impact"]),
    ...impact.events.map((event) => {
      const partners = (ids.get(event.id) ?? []).map((id) => names.get(id)).filter((name): name is string => Boolean(name));
      return row([
        event.startDate,
        event.title,
        partners.join(", "),
        event.attendees,
        event.documented ? "Documenté" : "À documenter",
        event.impactNote,
      ]);
    }),
    "",
    row(["Communautés"]),
    row(["Communauté", "Événements", "Événements avec participants relevés", "Participants"]),
    ...impact.byCommunity.map((community) =>
      row([community.label, community.events, community.measured, community.measured ? community.attendees : ""]),
    ),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
