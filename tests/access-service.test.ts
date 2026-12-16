import { beforeEach, describe, expect, it } from "vitest";
import { hashPassword, passwordIssue, verifyPassword } from "@/lib/access/password";
import { CONSENT_VERSION } from "@/lib/access/roles";
import { AccessError, AccessService, LOGIN_LOCK_MINUTES, LOGIN_MAX_FAILURES, SESSION_HOURS, SESSION_IDLE_MINUTES } from "@/lib/access/service";
import { csrfTokenFor, loginAttemptKey, sessionIdOf, verifyCsrfToken } from "@/lib/access/tokens";
import { MemoryAccessRepository } from "@/lib/repository/access-memory";

const MINUTE = 60_000;
let clock: number;
let repo: MemoryAccessRepository;
let service: AccessService;
const advance = (minutes: number) => (clock += minutes * MINUTE);

const PASSWORD = "Provisoire-Depart-2026";
const NEXT = "une phrase longue et personnelle";

beforeEach(() => {
  clock = Date.parse("2026-12-16T09:00:00.000Z");
  repo = new MemoryAccessRepository();
  service = new AccessService(repo, () => new Date(clock));
});

async function activeUser(role: "ADMIN_IFT" | "COMMUNITY_MANAGER" = "ADMIN_IFT", email = "afi@exemple.tg") {
  const user = await service.createUser({ email, name: "Afi Mensah", role, communityIds: role === "COMMUNITY_MANAGER" ? ["com-lpt"] : [], password: PASSWORD });
  await service.acceptConsent(user.id);
  await service.changePassword(user.id, PASSWORD, NEXT);
  return user;
}

describe("mots de passe", () => {
  it("ne conserve qu'une empreinte scrypt salée, jamais le mot de passe", async () => {
    const hash = await hashPassword(PASSWORD);
    expect(hash).toMatch(/^scrypt\$\d+\$\d+\$\d+\$[\w-]+\$[\w-]+$/);
    expect(hash).not.toContain(PASSWORD);
    expect(await hashPassword(PASSWORD)).not.toBe(hash);
    expect(await verifyPassword(PASSWORD, hash)).toBe(true);
    expect(await verifyPassword(`${PASSWORD}x`, hash)).toBe(false);
    expect(await verifyPassword(PASSWORD, "scrypt$abc")).toBe(false);
    expect(await verifyPassword(PASSWORD, PASSWORD)).toBe(false);

    const user = await service.createUser({ email: "kossi@exemple.tg", name: "Kossi", role: "COMMUNITY_MANAGER", communityIds: ["com-lpt"], password: PASSWORD });
    expect(user).not.toHaveProperty("passwordHash");
    const stored = await repo.getUser(user.id);
    expect(stored?.passwordHash).toMatch(/^scrypt\$/);
    expect(JSON.stringify(await repo.listUsers())).not.toContain(PASSWORD);
    expect(JSON.stringify(await service.listUsers())).not.toMatch(/scrypt|passwordHash/);
  });

  it("refuse un mot de passe trop court, répétitif ou calqué sur le compte", async () => {
    expect(passwordIssue("court")).toMatch(/12 caractères/);
    expect(passwordIssue("aaaaaaaaaaaaaaaa")).toMatch(/répétitif/);
    expect(passwordIssue("afi.mensah@exemple.tg", { email: "afi.mensah@exemple.tg" })).toMatch(/adresse e-mail/);
    expect(passwordIssue(NEXT)).toBeNull();
    await expect(service.createUser({ email: "x@exemple.tg", name: "X Y", role: "ADMIN_IFT", communityIds: [], password: "court" })).rejects.toMatchObject({ code: "WEAK_PASSWORD" });
  });
});

describe("connexion et sessions", () => {
  it("ouvre une session dont seule l'empreinte du jeton est enregistrée", async () => {
    const user = await activeUser();
    const login = await service.login("  AFI@exemple.tg ", NEXT);
    expect(login.status).toBe("ok");
    if (login.status !== "ok") return;
    expect(login.token.length).toBeGreaterThanOrEqual(43);
    const stored = await repo.findSession(sessionIdOf(login.token));
    expect(stored?.session.id).not.toBe(login.token);
    expect(await repo.findSession(login.token)).toBeNull();
    expect(new Date(login.expiresAt).getTime() - clock).toBe(SESSION_HOURS * 60 * MINUTE);
    const resolved = await service.resolve(login.token);
    expect(resolved.actor).toMatchObject({ role: "ADMIN_IFT", userId: user.id, pending: null });
    expect((await service.resolve("jeton-invente")).actor.role).toBe("PUBLIC");
    expect((await service.resolve(undefined)).actor.role).toBe("PUBLIC");
  });

  it("répond de la même façon à un compte inconnu, désactivé ou à un mauvais mot de passe", async () => {
    const user = await activeUser();
    expect(await service.login("afi@exemple.tg", "mauvais mot de passe")).toEqual({ status: "invalid" });
    expect(await service.login("inconnu@exemple.tg", NEXT)).toEqual({ status: "invalid" });
    const other = await service.createUser({ email: "admin2@exemple.tg", name: "Second Admin", role: "ADMIN_IFT", communityIds: [], password: PASSWORD });
    await service.updateUser(user.id, { active: false }, other.id);
    expect(await service.login("afi@exemple.tg", NEXT)).toEqual({ status: "invalid" });
  });

  it("expire une session inactive, puis au terme de sa durée maximale", async () => {
    await activeUser();
    const login = await service.login("afi@exemple.tg", NEXT);
    if (login.status !== "ok") throw new Error("connexion");
    advance(SESSION_IDLE_MINUTES - 1);
    expect((await service.resolve(login.token)).actor.role).toBe("ADMIN_IFT");
    advance(SESSION_IDLE_MINUTES);
    expect((await service.resolve(login.token)).actor.role).toBe("PUBLIC");

    const second = await service.login("afi@exemple.tg", NEXT);
    if (second.status !== "ok") throw new Error("connexion");
    // Activité régulière : la session reste ouverte, mais pas au-delà de sa durée maximale.
    for (let i = 0; i < SESSION_HOURS - 1; i++) {
      advance(60);
      expect((await service.resolve(second.token)).actor.role).toBe("ADMIN_IFT");
    }
    advance(60);
    expect((await service.resolve(second.token)).actor.role).toBe("PUBLIC");
  });

  it("révoque la session à la déconnexion, et toutes les sessions sur décision de l'administration", async () => {
    const user = await activeUser();
    const a = await service.login("afi@exemple.tg", NEXT);
    const b = await service.login("afi@exemple.tg", NEXT);
    if (a.status !== "ok" || b.status !== "ok") throw new Error("connexion");
    await service.logout(a.token);
    expect((await service.resolve(a.token)).actor.role).toBe("PUBLIC");
    expect((await service.resolve(b.token)).actor.role).toBe("ADMIN_IFT");
    expect(await service.revokeSessions(user.id)).toBe(1);
    expect((await service.resolve(b.token)).actor.role).toBe("PUBLIC");
  });

  it("ferme les autres sessions au changement de mot de passe, et toutes à la désactivation ou au changement de rôle", async () => {
    const admin = await activeUser();
    const manager = await activeUser("COMMUNITY_MANAGER", "kossi@exemple.tg");
    const a = await service.login("kossi@exemple.tg", NEXT);
    const b = await service.login("kossi@exemple.tg", NEXT);
    if (a.status !== "ok" || b.status !== "ok") throw new Error("connexion");
    const kept = (await service.resolve(a.token)).session!.id;
    await service.changePassword(manager.id, NEXT, "un autre secret bien long", kept);
    expect((await service.resolve(a.token)).actor.role).toBe("COMMUNITY_MANAGER");
    expect((await service.resolve(b.token)).actor.role).toBe("PUBLIC");

    await service.updateUser(manager.id, { communityIds: ["com-plume"] }, admin.id);
    // Le périmètre est relu à chaque requête : la session ouverte suit aussitôt les nouvelles attributions.
    expect((await service.resolve(a.token)).actor.communityIds).toEqual(["com-plume"]);
    await service.updateUser(manager.id, { active: false }, admin.id);
    expect((await service.resolve(a.token)).actor.role).toBe("PUBLIC");
  });

  it(`verrouille le compte après ${LOGIN_MAX_FAILURES} échecs, même avec le bon mot de passe, puis le libère`, async () => {
    await activeUser();
    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) expect(await service.login("afi@exemple.tg", `essai numéro ${i}`)).toEqual({ status: "invalid" });
    const locked = await service.login("afi@exemple.tg", NEXT);
    expect(locked.status).toBe("locked");
    if (locked.status === "locked") expect(locked.retryAfterSeconds).toBe(LOGIN_LOCK_MINUTES * 60);
    // L'adresse visée n'est pas conservée en clair dans le suivi des tentatives.
    expect((await repo.getLoginAttempt(loginAttemptKey("afi@exemple.tg")))?.key).not.toContain("afi");
    advance(LOGIN_LOCK_MINUTES + 1);
    expect((await service.login("afi@exemple.tg", NEXT)).status).toBe("ok");
    expect(await repo.getLoginAttempt(loginAttemptKey("afi@exemple.tg"))).toBeNull();
  });

  it("protège aussi une adresse inconnue contre les essais répétés", async () => {
    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) await service.login("personne@exemple.tg", "essai quelconque");
    expect((await service.login("personne@exemple.tg", "essai quelconque")).status).toBe("locked");
  });
});

describe("activation du compte : consentement, puis mot de passe personnel", () => {
  it("laisse le rôle effectif à PUBLIC tant que les deux étapes ne sont pas franchies", async () => {
    const user = await service.createUser({ email: "kossi@exemple.tg", name: "Kossi", role: "COMMUNITY_MANAGER", communityIds: ["com-lpt"], password: PASSWORD });
    const login = await service.login("kossi@exemple.tg", PASSWORD);
    if (login.status !== "ok") throw new Error("connexion");
    expect((await service.resolve(login.token)).actor).toMatchObject({ role: "PUBLIC", accountRole: "COMMUNITY_MANAGER", pending: "consent", communityIds: [] });

    const consented = await service.acceptConsent(user.id);
    expect(consented).toMatchObject({ consentVersion: CONSENT_VERSION, consentAt: new Date(clock).toISOString() });
    expect((await service.resolve(login.token)).actor).toMatchObject({ role: "PUBLIC", pending: "password" });

    await expect(service.changePassword(user.id, "pas le bon", NEXT)).rejects.toMatchObject({ code: "WRONG_PASSWORD" });
    await expect(service.changePassword(user.id, PASSWORD, PASSWORD)).rejects.toMatchObject({ code: "SAME_PASSWORD" });
    await expect(service.changePassword(user.id, PASSWORD, "court")).rejects.toMatchObject({ code: "WEAK_PASSWORD" });
    await service.changePassword(user.id, PASSWORD, NEXT, (await service.resolve(login.token)).session!.id);
    expect((await service.resolve(login.token)).actor).toMatchObject({ role: "COMMUNITY_MANAGER", pending: null, communityIds: ["com-lpt"] });
  });

  it("redemande le mot de passe personnel après une réinitialisation par l'administration", async () => {
    const admin = await activeUser();
    const manager = await activeUser("COMMUNITY_MANAGER", "kossi@exemple.tg");
    const before = await service.login("kossi@exemple.tg", NEXT);
    await service.updateUser(manager.id, { password: "Nouveau-Provisoire-77" }, admin.id);
    if (before.status === "ok") expect((await service.resolve(before.token)).actor.role).toBe("PUBLIC");
    expect((await service.login("kossi@exemple.tg", NEXT)).status).toBe("invalid");
    const login = await service.login("kossi@exemple.tg", "Nouveau-Provisoire-77");
    if (login.status !== "ok") throw new Error("connexion");
    expect((await service.resolve(login.token)).actor).toMatchObject({ role: "PUBLIC", pending: "password" });
  });
});

describe("compte administrateur initial", () => {
  const env = { ADMIN_EMAIL: "Direction@exemple.tg", ADMIN_INITIAL_PASSWORD: PASSWORD, ADMIN_NAME: "Direction IFT" };

  it("n'est créé qu'une fois, avec un mot de passe à remplacer", async () => {
    expect(await service.ensureBootstrapAdmin({})).toBe("missing");
    expect(await service.ensureBootstrapAdmin({ ...env, ADMIN_INITIAL_PASSWORD: "court" })).toBe("invalid");
    expect(await service.ensureBootstrapAdmin(env)).toBe("created");
    expect(await service.ensureBootstrapAdmin({ ...env, ADMIN_EMAIL: "autre@exemple.tg" })).toBe("exists");
    const users = await service.listUsers();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ email: "direction@exemple.tg", name: "Direction IFT", role: "ADMIN_IFT", mustChangePassword: true, consentAt: null });
    expect(await service.listAudit({ action: "user.bootstrap" })).toMatchObject([{ userId: null, resourceType: "user", resourceId: users[0].id, outcome: "succes" }]);
  });
});

describe("gestion des comptes", () => {
  it("garde toujours un administrateur actif et interdit de se retirer ses propres droits", async () => {
    const admin = await activeUser();
    await expect(service.updateUser(admin.id, { role: "COMMUNITY_MANAGER", communityIds: ["com-lpt"] }, admin.id)).rejects.toMatchObject({ code: "SELF" });
    await expect(service.deleteUser(admin.id, admin.id)).rejects.toMatchObject({ code: "SELF" });
    await expect(service.updateUser(admin.id, { active: false }, "USR-AUTRE")).rejects.toMatchObject({ code: "LAST_ADMIN" });
    await expect(service.deleteUser(admin.id, "USR-AUTRE")).rejects.toMatchObject({ code: "LAST_ADMIN" });
    const second = await service.createUser({ email: "second@exemple.tg", name: "Second Admin", role: "ADMIN_IFT", communityIds: [], password: PASSWORD });
    await service.deleteUser(admin.id, second.id);
    expect((await service.listUsers()).map((u) => u.id)).toEqual([second.id]);
  });

  it("refuse une adresse déjà utilisée et retire une communauté supprimée des attributions", async () => {
    const manager = await activeUser("COMMUNITY_MANAGER", "kossi@exemple.tg");
    await expect(service.createUser({ email: "KOSSI@exemple.tg", name: "Doublon", role: "ADMIN_IFT", communityIds: [], password: PASSWORD })).rejects.toBeInstanceOf(AccessError);
    await service.detachCommunity("com-lpt");
    expect((await repo.getUser(manager.id))?.communityIds).toEqual([]);
  });
});

describe("journal d'audit", () => {
  it("consigne connexions réussies, échouées et refusées, avec compte, rôle, action, ressource, date et résultat", async () => {
    const user = await activeUser();
    await service.login("afi@exemple.tg", "mauvais mot de passe");
    const login = await service.login("afi@exemple.tg", NEXT);
    if (login.status === "ok") await service.logout(login.token);
    const trail = await service.listAudit({});
    const byAction = (action: string) => trail.filter((e) => e.action === action);
    expect(byAction("auth.login").map((e) => e.outcome).sort()).toEqual(["echec", "succes"]);
    expect(byAction("auth.logout")).toHaveLength(1);
    expect(byAction("auth.consent")).toHaveLength(1);
    expect(byAction("auth.password")).toHaveLength(1);
    const success = byAction("auth.login").find((e) => e.outcome === "succes")!;
    expect(success).toMatchObject({ userId: user.id, role: "ADMIN_IFT", action: "auth.login", resourceType: "session", resourceId: user.id, outcome: "succes" });
    expect(success.at).toBe(new Date(clock).toISOString());
    expect(success.id).toMatch(/^AUD-/);
    // Ni mot de passe, ni jeton de session dans le journal.
    const raw = JSON.stringify(trail);
    expect(raw).not.toContain(NEXT);
    expect(raw).not.toContain(PASSWORD);
    if (login.status === "ok") expect(raw).not.toContain(login.token);
  });
});

describe("jeton CSRF", () => {
  it("est lié à la session et ne se devine pas d'une session à l'autre", () => {
    const token = csrfTokenFor("jeton-de-session-a");
    expect(verifyCsrfToken("jeton-de-session-a", token)).toBe(true);
    expect(verifyCsrfToken("jeton-de-session-b", token)).toBe(false);
    expect(verifyCsrfToken("jeton-de-session-a", "")).toBe(false);
    expect(verifyCsrfToken("jeton-de-session-a", null)).toBe(false);
    expect(token).not.toContain("jeton-de-session-a");
  });
});
