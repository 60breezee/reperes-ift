import { describe, expect, it } from "vitest";
import { getExpiringConventions } from "@/lib/alerts";
import { daysBetween, parseFrenchDates } from "@/lib/dates";
import { FIXTURE_COMMUNITIES, FIXTURE_DOCUMENTS } from "./fixtures";
import type { Community } from "@/lib/types";

describe("veille des conventions (< 60 jours)", () => {
  it("signale au moins deux conventions du jeu de démonstration au 12 décembre 2026", () => {
    const alerts = getExpiringConventions(FIXTURE_COMMUNITIES, FIXTURE_DOCUMENTS, { today: "2026-12-12" });
    expect(alerts.map((a) => [a.communityId, a.daysLeft])).toEqual([
      ["com-fia", 19],
      ["com-univ-lome", 34],
      ["com-orchestre", 55],
    ]);
    expect(alerts[0]).toMatchObject({ severity: "critique", documentId: "DOC-2026-019" });
    expect(alerts[1].severity).toBe("attention");
    expect(alerts[1].message).toBe("La convention expire dans 34 jours.");
  });

  it("respecte la fenêtre demandée", () => {
    expect(getExpiringConventions(FIXTURE_COMMUNITIES, [], { today: "2026-12-12", withinDays: 30 }).length).toBe(1);
  });

  it("garde les conventions expirées depuis moins de 30 jours et ignore les plus anciennes", () => {
    const base = FIXTURE_COMMUNITIES[0];
    const make = (id: string, end: string): Community => ({ ...base, id, conventionEndDate: end, conventionStatus: "expiree" });
    const alerts = getExpiringConventions([make("a", "2026-12-01"), make("b", "2026-10-01")], [], { today: "2026-12-12" });
    expect(alerts.map((a) => a.communityId)).toEqual(["a"]);
    expect(alerts[0].message).toBe("Convention expirée depuis 11 jours.");
  });

  it("ignore les communautés sans convention", () => {
    const c: Community = { ...FIXTURE_COMMUNITIES[0], conventionStatus: "aucune", conventionEndDate: "2026-12-20" };
    expect(getExpiringConventions([c], [], { today: "2026-12-12" })).toEqual([]);
  });
});

describe("dates", () => {
  it("compte les jours calendaires", () => {
    expect(daysBetween("2026-12-12", "2027-01-15")).toBe(34);
    expect(daysBetween("2026-12-12", "2026-12-01")).toBe(-11);
  });

  it("reconnaît les dates françaises", () => {
    expect(parseFrenchDates("du 1er février 2026 au 30 juin 2027, puis le 05/03/2027").map((d) => d.iso)).toEqual([
      "2026-02-01",
      "2027-06-30",
      "2027-03-05",
    ]);
  });
});
