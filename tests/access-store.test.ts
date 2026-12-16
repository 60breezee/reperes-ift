import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, describe, expect, it } from "vitest";
import { MemoryAccessRepository } from "@/lib/repository/access-memory";
import { PostgresAccessRepository, type AccessSql } from "@/lib/repository/access-postgres";
import type { AccessRepository, AuditEntry, UserRecord } from "@/lib/repository/access-types";

/**
 * Contrat du dépôt des comptes, sessions et journal : les mêmes essais sont exécutés sur
 * l'implémentation mémoire et sur l'implémentation Postgres (PGlite, un vrai Postgres embarqué,
 * exécute le SQL de production sans réseau).
 */
const db = new PGlite();
const sql: AccessSql = (strings, ...values) =>
  db.query(strings.reduce((text, part, i) => text + part + (i < values.length ? `$${i + 1}` : ""), ""), values).then((r) => r.rows);

afterAll(() => db.close());

const user = (n: number, extra: Partial<UserRecord> = {}): UserRecord => ({
  id: `USR-${n}`,
  email: `compte${n}@exemple.tg`,
  name: `Compte ${n}`,
  role: "COMMUNITY_MANAGER",
  communityIds: ["com-lpt"],
  passwordHash: "scrypt$16384$8$1$c2Vs$ZW1wcmVpbnRl",
  active: true,
  mustChangePassword: true,
  consentAt: null,
  consentVersion: null,
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-01T08:00:00.000Z",
  lastLoginAt: null,
  ...extra,
});

const entry = (n: number, extra: Partial<AuditEntry> = {}): AuditEntry => ({
  id: `AUD-${String(n).padStart(3, "0")}`,
  at: `2026-12-01T08:00:${String(n).padStart(2, "0")}.000Z`,
  userId: "USR-1",
  role: "ADMIN_IFT",
  action: "convention.read",
  resourceType: "convention",
  resourceId: "CONV-2026-001",
  outcome: "succes",
  ...extra,
});

const stores: [string, () => AccessRepository][] = [
  ["mémoire", () => new MemoryAccessRepository()],
  ["Postgres", () => new PostgresAccessRepository(sql, `test-${Math.random().toString(36).slice(2, 10)}`)],
];

describe.each(stores)("dépôt d'accès — %s", (_name, create) => {
  it("crée, relit, modifie et supprime un compte ; l'adresse e-mail est unique", async () => {
    const repo = create();
    await repo.createUser(user(1));
    await repo.createUser(user(2, { role: "ADMIN_IFT", communityIds: [], name: "Afi" }));
    await expect(repo.createUser(user(3, { email: "compte1@exemple.tg" }))).rejects.toThrow("EMAIL_TAKEN");
    expect((await repo.listUsers()).map((u) => u.id)).toEqual(["USR-2", "USR-1"]);
    expect(await repo.getUserByEmail("  COMPTE1@exemple.tg ")).toMatchObject({ id: "USR-1", communityIds: ["com-lpt"], mustChangePassword: true, consentAt: null });
    const updated = await repo.updateUser("USR-1", { consentAt: "2026-12-02T09:30:00.000Z", consentVersion: "2026-12", mustChangePassword: false, communityIds: ["com-lpt", "com-plume"] });
    expect(updated).toMatchObject({ consentAt: "2026-12-02T09:30:00.000Z", mustChangePassword: false, communityIds: ["com-lpt", "com-plume"] });
    expect(await repo.getUser("USR-1")).toEqual(updated);
    expect(await repo.updateUser("USR-INCONNU", { name: "x" })).toBeNull();
    expect(await repo.deleteUser("USR-1")).toBe(true);
    expect(await repo.deleteUser("USR-1")).toBe(false);
    expect(await repo.getUser("USR-1")).toBeNull();
  });

  it("gère les sessions : lecture avec le compte, révocation, purge", async () => {
    const repo = create();
    await repo.createUser(user(1));
    const base = { userId: "USR-1", createdAt: "2026-12-01T08:00:00.000Z", expiresAt: "2026-12-01T20:00:00.000Z", lastSeenAt: "2026-12-01T08:00:00.000Z", revokedAt: null };
    await repo.createSession({ id: "s1", ...base });
    await repo.createSession({ id: "s2", ...base });
    await repo.createSession({ id: "s3", ...base });
    const found = await repo.findSession("s1");
    expect(found?.session).toEqual({ id: "s1", ...base });
    expect(found?.user).toMatchObject({ id: "USR-1", email: "compte1@exemple.tg", createdAt: "2026-12-01T08:00:00.000Z" });
    expect(await repo.findSession("inconnue")).toBeNull();

    await repo.touchSession("s1", "2026-12-01T09:00:00.000Z");
    expect((await repo.findSession("s1"))?.session.lastSeenAt).toBe("2026-12-01T09:00:00.000Z");
    await repo.revokeSession("s1", "2026-12-01T09:05:00.000Z");
    expect((await repo.findSession("s1"))?.session.revokedAt).toBe("2026-12-01T09:05:00.000Z");
    expect(await repo.revokeUserSessions("USR-1", "2026-12-01T09:10:00.000Z", "s2")).toBe(1);
    expect((await repo.findSession("s2"))?.session.revokedAt).toBeNull();
    expect((await repo.findSession("s3"))?.session.revokedAt).toBe("2026-12-01T09:10:00.000Z");

    await repo.purgeExpired("2026-12-03T00:00:00.000Z");
    expect(await repo.findSession("s2")).toBeNull();
    // Supprimer un compte ferme ses sessions.
    await repo.createSession({ id: "s4", ...base, expiresAt: "2027-01-01T00:00:00.000Z" });
    await repo.deleteUser("USR-1");
    expect(await repo.findSession("s4")).toBeNull();
  });

  it("compte les échecs de connexion par adresse", async () => {
    const repo = create();
    expect(await repo.getLoginAttempt("k")).toBeNull();
    await repo.saveLoginAttempt({ key: "k", count: 1, firstAt: "2026-12-01T08:00:00.000Z", lockedUntil: null });
    await repo.saveLoginAttempt({ key: "k", count: 5, firstAt: "2026-12-01T08:00:00.000Z", lockedUntil: "2026-12-01T08:20:00.000Z" });
    expect(await repo.getLoginAttempt("k")).toEqual({ key: "k", count: 5, firstAt: "2026-12-01T08:00:00.000Z", lockedUntil: "2026-12-01T08:20:00.000Z" });
    await repo.purgeExpired("2026-12-01T08:10:00.000Z");
    expect(await repo.getLoginAttempt("k")).not.toBeNull();
    await repo.purgeExpired("2026-12-02T00:00:00.000Z");
    expect(await repo.getLoginAttempt("k")).toBeNull();
    await repo.saveLoginAttempt({ key: "k", count: 2, firstAt: "2026-12-03T08:00:00.000Z", lockedUntil: null });
    await repo.clearLoginAttempt("k");
    expect(await repo.getLoginAttempt("k")).toBeNull();
  });

  it("ajoute au journal et le relit du plus récent au plus ancien, avec filtres", async () => {
    const repo = create();
    await repo.appendAudit(entry(1));
    await repo.appendAudit(entry(2, { action: "auth.login", resourceType: "session", resourceId: null, outcome: "echec", userId: null, role: "PUBLIC" }));
    await repo.appendAudit(entry(3, { outcome: "refuse", userId: "USR-2", role: "COMMUNITY_MANAGER", detail: { motif: "csrf", total: 3, ok: false } }));
    const all = await repo.listAudit();
    expect(all.map((e) => e.id)).toEqual(["AUD-003", "AUD-002", "AUD-001"]);
    expect(all[0]).toEqual(entry(3, { outcome: "refuse", userId: "USR-2", role: "COMMUNITY_MANAGER", detail: { motif: "csrf", total: 3, ok: false } }));
    expect(all[2]).toEqual(entry(1));
    expect((await repo.listAudit({ action: "convention.read" })).map((e) => e.id)).toEqual(["AUD-003", "AUD-001"]);
    expect((await repo.listAudit({ outcome: "refuse" })).map((e) => e.id)).toEqual(["AUD-003"]);
    expect((await repo.listAudit({ userId: "USR-1" })).map((e) => e.id)).toEqual(["AUD-001"]);
    expect((await repo.listAudit({ resourceType: "session" })).map((e) => e.id)).toEqual(["AUD-002"]);
    expect((await repo.listAudit({ before: "2026-12-01T08:00:03.000Z", limit: 1 })).map((e) => e.id)).toEqual(["AUD-002"]);
  });

  it("départage les entrées de même date par leur ordre d'écriture", async () => {
    const repo = create();
    const at = "2026-12-01T08:00:00.000Z";
    for (const id of ["AUD-m", "AUD-a", "AUD-z", "AUD-b"]) await repo.appendAudit(entry(1, { id, at }));
    expect((await repo.listAudit()).map((e) => e.id)).toEqual(["AUD-b", "AUD-z", "AUD-a", "AUD-m"]);
  });

  it("n'offre aucune opération de modification ou de suppression du journal", () => {
    const repo = create() as unknown as Record<string, unknown>;
    const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(repo)).filter((name) => /audit/i.test(name));
    expect(methods.sort()).toEqual(["appendAudit", "listAudit"]);
  });
});

describe("journal d'audit sur Postgres", () => {
  it("refuse dans la base toute modification, suppression ou vidage", async () => {
    const ns = "audit-immuable";
    const repo = new PostgresAccessRepository(sql, ns);
    await repo.appendAudit(entry(1));
    await expect(db.query("update reperes_audit set outcome = 'refuse' where ns = $1", [ns])).rejects.toThrow(/ajout seul/);
    await expect(db.query("delete from reperes_audit where ns = $1", [ns])).rejects.toThrow(/ajout seul/);
    await expect(db.query("truncate reperes_audit")).rejects.toThrow(/ajout seul/);
    expect(await repo.listAudit()).toEqual([entry(1)]);
  });

  it("isole les espaces de noms et ne stocke aucun mot de passe en clair", async () => {
    const a = new PostgresAccessRepository(sql, "espace-a");
    const b = new PostgresAccessRepository(sql, "espace-b");
    await a.createUser(user(1));
    expect(await b.listUsers()).toEqual([]);
    await b.createUser(user(1));
    const columns = (await db.query<{ column_name: string }>("select column_name from information_schema.columns where table_name = 'reperes_users'")).rows.map((r) => r.column_name);
    expect(columns).toContain("password_hash");
    expect(columns.filter((c) => /password/.test(c)).sort()).toEqual(["must_change_password", "password_hash"]);
  });
});

describe("stockage fichier (développement)", () => {
  it("persiste dans un fichier réservé au propriétaire et le recharge", async () => {
    const path = join(mkdtempSync(join(tmpdir(), "reperes-acces-")), "acces.json");
    const first = await new MemoryAccessRepository(path).init();
    await first.createUser(user(1));
    await first.appendAudit(entry(1));
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(JSON.parse(readFileSync(path, "utf8")).version).toBe(1);
    const second = await new MemoryAccessRepository(path).init();
    expect((await second.listUsers()).map((u) => u.email)).toEqual(["compte1@exemple.tg"]);
    expect(await second.listAudit()).toEqual([entry(1)]);
  });
});
