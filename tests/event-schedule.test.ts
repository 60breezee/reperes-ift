import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<typeof import("@/lib/auth")>()), requireAdmin: async () => null, isAdmin: async () => true }));

process.env.REPERES_STORE = "file";
process.env.REPERES_DATA_FILE = join(mkdtempSync(join(tmpdir(), "reperes-horaires-")), "data.json");

import { MemoryRepository } from "@/lib/repository/memory";
import { EVENT_TIME_ERROR, sameDayEndFollowsStart } from "@/lib/schedule";
import { eventInputSchema } from "@/lib/schemas";

const base = {
  title: "Soirée de clôture",
  category: "numerique" as const,
  startDate: "2026-06-01",
  endDate: "2026-06-01",
  startTime: "18:00",
  endTime: "17:00",
  space: "salle-conference" as const,
  venue: "",
  status: "planifie" as const,
  summary: "",
  notes: "",
  communityIds: [] as string[],
};

describe("horaires d'un événement", () => {
  it("refuse une fin antérieure ou égale au début, le même jour", () => {
    expect(sameDayEndFollowsStart({ startDate: "2026-06-01", endDate: "2026-06-01", startTime: "18:00", endTime: "17:00" })).toBe(false);
    expect(sameDayEndFollowsStart({ startDate: "2026-06-01", endDate: "", startTime: "18:00", endTime: "18:00" })).toBe(false);
    expect(sameDayEndFollowsStart({ startDate: "2026-06-01", endDate: "2026-06-02", startTime: "18:00", endTime: "17:00" })).toBe(true);
    expect(sameDayEndFollowsStart({ startDate: "2026-06-01", startTime: "18:00", endTime: "" })).toBe(true);
    expect(eventInputSchema.safeParse(base).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...base, endTime: "18:00" }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...base, endTime: "19:00" }).success).toBe(true);
    expect(eventInputSchema.safeParse({ ...base, endDate: "2026-06-02", endTime: "17:00" }).success).toBe(true);
    const parsed = eventInputSchema.safeParse(base);
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0]?.message).toBe(EVENT_TIME_ERROR);
  });

  it("refuse l'enregistrement et une mise à jour incohérente", async () => {
    const { POST } = await import("@/app/api/events/route");
    const item = await import("@/app/api/events/[id]/route");
    const send = (body: unknown, method = "POST") =>
      new Request("http://localhost/api/events", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

    const refused = await POST(send(base));
    expect(refused.status).toBe(400);
    expect((await refused.json()).error).toMatch(/heure de fin/i);

    const created = await POST(send({ ...base, title: "Soirée valide", endTime: "19:30" }));
    expect(created.status).toBe(201);

    const patched = await item.PATCH(send({ startDate: "2026-12-12", endDate: "2026-12-12", startTime: "18:00", endTime: "17:00" }, "PATCH"), {
      params: Promise.resolve({ id: "EVT-2026-0001" }),
    });
    expect(patched.status).toBe(400);
    expect((await patched.json()).error).toMatch(/heure de fin/i);

    const repo = await new MemoryRepository().init();
    await expect(repo.updateEvent("EVT-2026-0001", { endTime: "08:00" })).rejects.toThrow(EVENT_TIME_ERROR);
  });
});
