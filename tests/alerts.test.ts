import { describe, expect, it } from "vitest";
import { getExpiringConventions } from "@/lib/alerts";
import { daysBetween, parseFrenchDates } from "@/lib/dates";
import { FIXTURE_COMMUNITIES, FIXTURE_CONVENTIONS } from "./fixtures";
import type { Convention } from "@/lib/types";

describe("veille des conventions (< 60 jours)", () => {
  it("signale les conventions du jeu de test qui arrivent à échéance au 12 décembre 2026", () => {
    const alerts = getExpiringConventions(FIXTURE_CONVENTIONS, FIXTURE_COMMUNITIES, { today: "2026-12-12" });
    expect(alerts.map((a) => [a.communityId, a.daysLeft])).toEqual([
      ["com-fia", 19],
      ["com-univ-lome", 34],
      ["com-orchestre", 55],
    ]);
    expect(alerts[0]).toMatchObject({ severity: "critique", conventionId: "CONV-2026-004", communityName: "Forum Femmes et IA" });
    expect(alerts[1].severity).toBe("attention");
    expect(alerts[1].message).toBe("Échéance dans 34 jours.");
  });

  it("respecte la fenêtre demandée", () => {
    expect(getExpiringConventions(FIXTURE_CONVENTIONS, FIXTURE_COMMUNITIES, { today: "2026-12-12", withinDays: 30 }).length).toBe(1);
  });

  it("garde les échéances dépassées depuis moins de 30 jours et ignore les plus anciennes", () => {
    const base = FIXTURE_CONVENTIONS[0];
    const make = (id: string, end: string): Convention => ({ ...base, id, endDate: end, status: "expiree" });
    const alerts = getExpiringConventions([make("a", "2026-12-01"), make("b", "2026-10-01")], FIXTURE_COMMUNITIES, { today: "2026-12-12" });
    expect(alerts.map((a) => a.conventionId)).toEqual(["a"]);
    expect(alerts[0].message).toBe("Échéance dépassée depuis 11 jours.");
  });

  it("ignore les conventions sans échéance", () => {
    expect(getExpiringConventions([{ ...FIXTURE_CONVENTIONS[1] }], FIXTURE_COMMUNITIES, { today: "2026-12-12" })).toEqual([]);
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
