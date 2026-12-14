import { describe, expect, it } from "vitest";
import { addIsoDays, buildCalendar, CALENDAR_TZID, escapeIcsText, eventLocation, foldLine } from "@/lib/calendar";
import { SEED_COMMUNITIES } from "@/lib/data/communities";
import { SEED_EVENTS } from "@/lib/data/events";
import type { Event } from "@/lib/types";

const BANNED = ["Mode démonstration", "Données de démonstration", "Illustration", "Projet étudiant", "Hackathon", "Auditorium", "FEF Création", "non affilié", "Insérer un exemple", "Données JSON", "FCFA", "F CFA", "budgetFcfa", "Nous écrire"];

const NOW = new Date("2026-12-14T22:00:00.000Z");
const ORIGIN = "https://reperes-ift.vercel.app";

function unfold(ics: string): string {
  return ics.replace(/\r\n[ \t]/g, "");
}

function event(partial: Partial<Event> & Pick<Event, "id" | "slug" | "title" | "startDate" | "endDate">): Event {
  return {
    category: "numerique",
    space: "mediatheque",
    venue: "",
    status: "confirme",
    summary: "",
    notes: "",
    report: null,
    communityIds: [],
    notionPageId: null,
    syncedAt: null,
    ...partial,
  };
}

describe("génération iCal", () => {
  const ics = buildCalendar({ events: SEED_EVENTS, communities: SEED_COMMUNITIES, origin: ORIGIN, now: NOW });
  const flat = unfold(ics);

  it("respecte RFC 5545 : CRLF, 75 octets, fuseau Africa/Lome", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toContain("\n");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(flat).toContain("VERSION:2.0");
    expect(flat).toContain("CALSCALE:GREGORIAN");
    expect(flat).toContain("METHOD:PUBLISH");
    expect(flat).toContain(`TZID:${CALENDAR_TZID}`);
    expect(flat).toContain("TZOFFSETFROM:+0000");
    expect(flat).toContain("TZOFFSETTO:+0000");
    expect(flat.match(/BEGIN:VTIMEZONE/g)).toHaveLength(1);
    expect(flat.match(/BEGIN:VEVENT/g)).toHaveLength(SEED_EVENTS.length);
    for (const word of BANNED) expect(ics).not.toContain(word);
  });

  it("date un événement horaire et n'invente pas une heure de fin", () => {
    expect(flat).toContain("DTSTART;TZID=Africa/Lome:20261114T090000");
    expect(flat).toContain("DTEND;TZID=Africa/Lome:20261114T110000");
    const film = SEED_EVENTS.find((e) => e.slug === "intouchables");
    expect(film?.startTime).toBe("19:00");
    expect(film?.endTime ?? null).toBeNull();
    expect(flat).toContain("DTSTART;TZID=Africa/Lome:20261219T190000");
    expect(flat).toContain("DTEND;TZID=Africa/Lome:20261219T190000");
    expect(flat).toContain("UID:EVT-2026-0001@reperes.institutfrancais-togo.com");
    expect(flat).toContain("DTSTAMP:20261214T220000Z");
    expect(flat).toContain("URL:https://reperes-ift.vercel.app/evenements/atelier-design-for-kids");
  });

  it("traite une journée entière et une période de plusieurs jours", () => {
    const body = unfold(
      buildCalendar({
        events: [
          event({ id: "J1", slug: "journee", title: "Journée portes ouvertes", startDate: "2026-03-01", endDate: "2026-03-01" }),
          event({ id: "J2", slug: "semaine", title: "Résidence", startDate: "2026-04-02", endDate: "2026-04-05", status: "annule", summary: "Ligne 1\nLigne, avec ; point-virgule" }),
        ],
        communities: [],
        origin: ORIGIN,
        now: NOW,
      }),
    );
    expect(body).toContain("DTSTART;VALUE=DATE:20260301");
    expect(body).toContain("DTEND;VALUE=DATE:20260302");
    expect(body).toContain("DTSTART;VALUE=DATE:20260402");
    expect(body).toContain("DTEND;VALUE=DATE:20260406");
    expect(body).toContain("STATUS:CANCELLED");
    expect(body).toContain("DESCRIPTION:Ligne 1\\nLigne\\, avec \\; point-virgule");
    expect(addIsoDays("2026-04-05", 1)).toBe("2026-04-06");
  });

  it("replie les lignes longues sans couper un caractère", () => {
    const long = `SUMMARY:${"é".repeat(80)}`;
    const folded = foldLine(long);
    expect(folded).toContain("\r\n ");
    for (const line of folded.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(unfold(folded)).toBe(long);
    expect(escapeIcsText("a,b;c\\d\n")).toBe("a\\,b\\;c\\\\d\\n");
  });

  it("compose le lieu à partir des seuls champs saisis", () => {
    expect(eventLocation({ space: "ift", venue: "Institut Français du Togo" })).toBe("Institut Français du Togo");
    expect(eventLocation({ space: "mediatheque", venue: "" })).toBe("Médiathèque");
    expect(eventLocation({ space: "mediatheque", venue: "Médiathèque, Institut Français du Togo" })).toBe("Médiathèque, Institut Français du Togo");
    expect(eventLocation({ space: "hors-les-murs", venue: "Espace Culturel Neva Eme, Tsévié" })).toBe("Hors les murs, Espace Culturel Neva Eme, Tsévié");
  });
});
