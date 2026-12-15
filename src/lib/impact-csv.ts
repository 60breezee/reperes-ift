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
 * Un seul tableau CSV : événements puis totaux par communauté, mêmes colonnes.
 * Séparateur point-virgule, UTF-8 avec BOM, fins CRLF, pour Excel en français.
 * Les effectifs non relevés restent vides : aucun chiffre n'est ajouté.
 */
export function renderImpactCsv(impact: Impact, events: Event[], communities: Community[]): string {
  const names = new Map(communities.map((c) => [c.id, c.name]));
  const ids = new Map(events.map((e) => [e.id, e.communityIds]));
  const lines = [
    row(["Type", "Date", "Nom", "Communautés", "Participants", "Compte rendu", "Note d'impact", "Événements", "Événements avec participants relevés"]),
    ...impact.events.map((event) => {
      const partners = (ids.get(event.id) ?? []).map((id) => names.get(id)).filter((name): name is string => Boolean(name));
      return row([
        "Événement",
        event.startDate,
        event.title,
        partners.join(", "),
        event.attendees,
        event.documented ? "Documenté" : "À documenter",
        event.impactNote,
        "",
        "",
      ]);
    }),
    ...impact.byCommunity.map((community) =>
      row(["Communauté", "", community.label, "", community.measured ? community.attendees : "", "", "", community.events, community.measured]),
    ),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
