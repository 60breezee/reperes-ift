import { describe, expect, it } from "vitest";
import { COMMUNITY_VISUALS } from "@/lib/community-images";

describe("légendes des visuels de communautés", () => {
  it("n'emploie pas le mot illustration dans une légende visible", () => {
    for (const [slug, visual] of Object.entries(COMMUNITY_VISUALS)) {
      expect(visual.credit, slug).not.toMatch(/illustration/i);
    }
  });

  it("crédite sobrement les visuels officiels des Pros de la Tech et de Notion Togo", () => {
    expect(COMMUNITY_VISUALS["les-pros-de-la-tech"]?.credit).toBe("Visuel du site officiel Les Pros de la Tech");
    expect(COMMUNITY_VISUALS["notion-togo"]?.credit).toBe("Visuel « Notion Brief » publié par Notion Togo");
  });
});
