import { describe, expect, it } from "vitest";
import { dashboardTasks, monthlyActivity, recentActivity, relativeTime } from "@/lib/dashboard";
import type { AuditEntry } from "@/lib/repository/access-types";
import type { DocumentRecord, Event } from "@/lib/types";

/** Tableau de bord vivant : tâches en attente, rythme mensuel et fil d'activité, calculés sur les fiches fournies. */
const TODAY = "2026-12-17";

const event = (id: string, patch: Partial<Event>): Event => ({
  id,
  slug: id.toLowerCase(),
  title: `Événement ${id}`,
  category: "numerique",
  startDate: "2026-11-10",
  endDate: "2026-11-10",
  space: "salle-conference",
  venue: "",
  status: "termine",
  summary: "",
  notes: "",
  report: null,
  communityIds: ["com-lpt"],
  notionPageId: null,
  syncedAt: null,
  ...patch,
});

const report = (eventId: string): DocumentRecord => ({ id: `doc-${eventId}`, type: "compte-rendu", eventId }) as DocumentRecord;

const entry = (id: string, patch: Partial<AuditEntry>): AuditEntry => ({
  id,
  at: "2026-12-17T09:00:00.000Z",
  userId: "USR-1",
  role: "ADMIN_IFT",
  action: "event.update",
  resourceType: "event",
  resourceId: "E1",
  outcome: "succes",
  ...patch,
});

describe("tâches à traiter", () => {
  const events = [
    event("E1", { title: "Atelier ancien", startDate: "2026-10-02", endDate: "2026-10-02" }),
    event("E2", { title: "Atelier relevé", actualAttendees: 40 }),
    event("E3", { title: "Proposition", status: "a-valider" }),
    event("E4", { title: "Brouillon passé", status: "brouillon" }),
    event("E5", { title: "Annulé", status: "annule" }),
    event("E6", { title: "À venir", startDate: "2026-12-20", endDate: "2026-12-20", status: "confirme" }),
  ];

  it("compte les fiches à valider, les relevés et les comptes rendus manquants des seuls événements passés suivis", () => {
    const tasks = dashboardTasks({ events, documents: [report("E2")], today: TODAY, canValidate: true });
    expect(tasks.map((t) => [t.key, t.count])).toEqual([
      ["a-valider", 1],
      ["sans-participants", 1],
      ["sans-compte-rendu", 1],
    ]);
    expect(tasks[1]).toMatchObject({ href: "/evenements/e1", detail: "À compléter en premier : Atelier ancien." });
    expect(tasks[0].label).toBe("fiche à valider");
  });

  it("tient un bilan généré pour un compte rendu", () => {
    const withReport = [event("E1", { report: { syntheseExecutive: "Bilan." } as Event["report"], actualAttendees: 12 })];
    expect(dashboardTasks({ events: withReport, documents: [], today: TODAY, canValidate: true })).toEqual([]);
  });

  it("n'annonce les échéances de conventions et les comptes en attente que si le serveur les fournit", () => {
    const admin = dashboardTasks({ events: [], documents: [], today: TODAY, canValidate: true, conventionAlerts: 2, pendingAccounts: 1 });
    expect(admin.map((t) => t.key)).toEqual(["conventions", "comptes"]);
    expect(admin[0].label).toBe("conventions arrivent à échéance");
    const manager = dashboardTasks({ events: [], documents: [], today: TODAY, canValidate: false, conventionAlerts: undefined, pendingAccounts: 0 });
    expect(manager).toEqual([]);
  });

  it("présente au responsable de communauté une attente, non une validation à faire", () => {
    const [task] = dashboardTasks({ events, documents: [], today: TODAY, canValidate: false });
    expect(task).toMatchObject({ key: "a-valider", label: "fiche en attente de validation", tone: "info" });
  });
});

describe("rythme mensuel", () => {
  it("couvre quatre mois passés, le mois en cours et le suivant, sans compter brouillons, propositions ni annulations", () => {
    const months = monthlyActivity(
      [
        event("E1", { startDate: "2026-11-10", actualAttendees: 40 }),
        event("E2", { startDate: "2026-11-28", actualAttendees: 25 }),
        event("E3", { startDate: "2026-12-19", status: "confirme" }),
        event("E4", { startDate: "2026-12-05", status: "a-valider" }),
        event("E5", { startDate: "2026-12-06", status: "annule" }),
        event("E6", { startDate: "2027-01-15", status: "planifie" }),
        event("E7", { startDate: "2026-03-01" }),
      ],
      TODAY,
    );
    expect(months.map((m) => m.month)).toEqual(["2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01"]);
    expect(months.map((m) => m.events)).toEqual([0, 0, 0, 2, 1, 1]);
    expect(months[3]).toMatchObject({ label: "nov.", longLabel: "novembre 2026", attendees: 65, current: false, upcoming: false });
    expect(months[4]).toMatchObject({ current: true, upcoming: false });
    expect(months[5]).toMatchObject({ label: "janv.", longLabel: "janvier 2027", upcoming: true });
  });
});

describe("fil d'activité", () => {
  const now = new Date("2026-12-17T10:00:00.000Z");
  const lookup = {
    users: new Map([["USR-1", "Administration IFT"]]),
    events: new Map([["E1", { title: "Tech Meet Up", slug: "tech-meet-up" }]]),
    communities: new Map([["com-lpt", { name: "Les Pros de la Tech", slug: "les-pros-de-la-tech" }]]),
  };

  it("exprime l'ancienneté d'une opération", () => {
    expect(relativeTime("2026-12-17T09:59:40.000Z", now)).toBe("à l'instant");
    expect(relativeTime("2026-12-17T09:48:00.000Z", now)).toBe("il y a 12 min");
    expect(relativeTime("2026-12-17T07:00:00.000Z", now)).toBe("il y a 3 h");
    expect(relativeTime("2026-12-16T08:00:00.000Z", now)).toBe("hier");
    expect(relativeTime("2026-12-13T08:00:00.000Z", now)).toBe("il y a 4 j");
  });

  it("retient les écritures, les échecs et les refus, pas les consultations ni les connexions réussies", () => {
    const lines = recentActivity(
      [
        entry("1", { action: "event.update" }),
        entry("2", { action: "event.read" }),
        entry("3", { action: "auth.login", resourceType: "session", resourceId: null }),
        entry("4", { action: "auth.login", resourceType: "session", resourceId: null, userId: null, role: "PUBLIC", outcome: "echec" }),
        entry("5", { action: "convention.list", resourceType: "convention", resourceId: null, userId: null, role: "PUBLIC", outcome: "refuse" }),
        entry("6", { action: "community.update", resourceType: "community", resourceId: "com-lpt" }),
      ],
      lookup,
      now,
    );
    expect(lines.map((l) => l.id)).toEqual(["1", "4", "5", "6"]);
    expect(lines[0]).toMatchObject({ who: "Administration IFT", what: "Modification d'un événement", subject: "Tech Meet Up", href: "/evenements/tech-meet-up", refused: false, when: "il y a 1 h" });
    expect(lines[1]).toMatchObject({ who: "Visiteur", what: "Connexion", refused: true, subject: null });
    expect(lines[3]).toMatchObject({ subject: "Les Pros de la Tech", href: "/communautes/les-pros-de-la-tech" });
  });

  it("ne reprend ni le détail consigné ni le nom d'une convention ou d'un compte", () => {
    const lines = recentActivity(
      [
        entry("1", { action: "convention.create", resourceType: "convention", resourceId: "CNV-1", detail: { titre: "Convention secrète" } }),
        entry("2", { action: "user.create", resourceType: "user", resourceId: "USR-9", detail: { email: "nouvelle@exemple.tg" } }),
      ],
      lookup,
      now,
    );
    expect(JSON.stringify(lines)).not.toMatch(/secrète|CNV-1|nouvelle@exemple|USR-9/);
    expect(lines.every((l) => l.subject === null && l.href === null)).toBe(true);
  });

  it("ne rattache pas une suppression à une fiche qui aurait repris le même identifiant", () => {
    const [line] = recentActivity([entry("1", { action: "event.delete" })], lookup, now);
    expect(line).toMatchObject({ what: "Suppression d'un événement", subject: null, href: null });
  });

  it("se limite aux dernières lignes demandées", () => {
    const many = Array.from({ length: 12 }, (_, i) => entry(String(i), {}));
    expect(recentActivity(many, lookup, now)).toHaveLength(5);
    expect(recentActivity(many, lookup, now, 3)).toHaveLength(3);
  });
});
