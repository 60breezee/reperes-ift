import { afterAll, describe, expect, it } from "vitest";
import { createSql, dropNamespace, ensureSeeded, loadSnapshot, PostgresRepository } from "@/lib/repository/postgres";
import { createSeedSnapshot } from "@/lib/seed";

/**
 * Contrat de persistance sur la vraie base Postgres, dans un espace de noms dédié et jetable.
 * Ignoré sans DATABASE_URL (les tests unitaires restent hors ligne).
 */
const url = process.env.DATABASE_URL;
const ns = `test-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

describe.skipIf(!url)("Persistance Postgres (espace de test)", () => {
  const sql = url ? createSql(url) : (null as never);
  afterAll(async () => {
    if (url) await dropNamespace(sql, ns);
  });

  it("insère le jeu initial une seule fois (idempotent)", async () => {
    const first = await ensureSeeded(sql, ns);
    const second = await ensureSeeded(sql, ns);
    expect(first.seeded).toBe(true);
    expect(second.seeded).toBe(false);
    const snap = await loadSnapshot(sql, ns);
    const seed = createSeedSnapshot();
    expect(snap.events).toHaveLength(seed.events.length);
    expect(snap.communities).toHaveLength(seed.communities.length);
  }, 60_000);

  it("crée, relit 20 fois, modifie puis supprime une fiche", async () => {
    const created = await new PostgresRepository(sql, ns).createEvent({
      title: "Fiche de test de persistance",
      category: "numerique",
      startDate: "2030-01-01",
      endDate: "2030-01-01",
      space: "ift",
      venue: "",
      status: "brouillon",
      expectedAttendees: null,
      actualAttendees: null,
      summary: "Contrôle automatique.",
      notes: "",
      communityIds: [],
    });
    for (let i = 0; i < 20; i++) {
      const found = await new PostgresRepository(sql, ns).getEvent(created.id);
      expect(found?.title).toBe("Fiche de test de persistance");
    }
    await new PostgresRepository(sql, ns).updateEvent(created.id, { title: "Fiche de test modifiée" });
    expect((await new PostgresRepository(sql, ns).getEvent(created.id))?.title).toBe("Fiche de test modifiée");
    expect(await new PostgresRepository(sql, ns).deleteEvent(created.id)).toBe(true);
    for (let i = 0; i < 20; i++) expect(await new PostgresRepository(sql, ns).getEvent(created.id)).toBeNull();
  }, 120_000);
});
