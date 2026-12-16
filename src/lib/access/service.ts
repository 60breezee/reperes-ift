import type { AccessRepository, AuditEntry, AuditFilters, AuditOutcome, PublicUser, SessionRecord, UserRecord } from "../repository/access-types";
import { toPublicUser } from "../repository/access-types";
import { burnPasswordCheck, hashPassword, passwordIssue, verifyPassword } from "./password";
import { CONSENT_VERSION, PUBLIC_ACTOR, type AccountRole, type Actor, type PendingStep } from "./roles";
import { loginAttemptKey, newId, newSessionToken, sessionIdOf } from "./tokens";

/** Durée maximale d'une session, quelle que soit l'activité. */
export const SESSION_HOURS = 12;
/** Une session inactive plus longtemps expire. */
export const SESSION_IDLE_MINUTES = 120;
/** L'heure de dernière activité n'est réécrite qu'à cet intervalle. */
const SESSION_TOUCH_MINUTES = 5;
/** Échecs de connexion tolérés sur un même compte avant verrouillage. */
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MINUTES = 15;
export const LOGIN_LOCK_MINUTES = 15;

const MINUTE = 60_000;

export class AccessError extends Error {
  constructor(
    readonly code: "EMAIL_TAKEN" | "WEAK_PASSWORD" | "LAST_ADMIN" | "SELF" | "NOT_FOUND" | "WRONG_PASSWORD" | "SAME_PASSWORD" | "INVALID",
    message: string,
  ) {
    super(message);
  }
}

export type LoginResult =
  | { status: "ok"; token: string; user: UserRecord; expiresAt: string }
  | { status: "invalid" }
  | { status: "locked"; retryAfterSeconds: number };

export interface ResolvedSession {
  actor: Actor;
  user: UserRecord | null;
  session: SessionRecord | null;
}

export interface UserInput {
  email: string;
  name: string;
  role: AccountRole;
  communityIds: string[];
  password: string;
}

export interface UserPatch {
  name?: string;
  role?: AccountRole;
  communityIds?: string[];
  active?: boolean;
  /** Nouveau mot de passe provisoire : le titulaire devra le remplacer à sa prochaine connexion. */
  password?: string;
}

export interface AuditInput {
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome?: AuditOutcome;
  detail?: AuditEntry["detail"];
}

export function pendingStepOf(user: Pick<UserRecord, "consentVersion" | "consentAt" | "mustChangePassword">): PendingStep | null {
  if (!user.consentAt || user.consentVersion !== CONSENT_VERSION) return "consent";
  if (user.mustChangePassword) return "password";
  return null;
}

export function actorOf(user: UserRecord): Actor {
  const pending = pendingStepOf(user);
  return {
    role: pending ? "PUBLIC" : user.role,
    userId: user.id,
    name: user.name,
    email: user.email,
    communityIds: !pending && user.role === "COMMUNITY_MANAGER" ? [...user.communityIds] : [],
    accountRole: user.role,
    pending,
  };
}

/** Règles de gestion des comptes, des sessions et du journal, indépendantes du transport HTTP. */
export class AccessService {
  constructor(
    private readonly repo: AccessRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private iso(offsetMs = 0) {
    return new Date(this.now().getTime() + offsetMs).toISOString();
  }

  /* Compte initial */

  /**
   * Crée le premier compte ADMIN_IFT à partir de ADMIN_EMAIL et ADMIN_INITIAL_PASSWORD, uniquement
   * s'il n'existe encore aucun administrateur. Le mot de passe initial devra être remplacé.
   */
  async ensureBootstrapAdmin(env: Record<string, string | undefined> = process.env): Promise<"exists" | "created" | "missing" | "invalid"> {
    const users = await this.repo.listUsers();
    if (users.some((u) => u.role === "ADMIN_IFT")) return "exists";
    const email = env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = env.ADMIN_INITIAL_PASSWORD;
    if (!email || !password) return "missing";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || passwordIssue(password, { email })) {
      console.error("Compte administrateur initial refusé : ADMIN_EMAIL invalide ou ADMIN_INITIAL_PASSWORD trop faible (12 caractères au moins).");
      return "invalid";
    }
    const at = this.iso();
    const id = newId("USR");
    try {
      await this.repo.createUser({
        id,
        email,
        name: env.ADMIN_NAME?.trim() || "Administration IFT",
        role: "ADMIN_IFT",
        communityIds: [],
        passwordHash: await hashPassword(password),
        active: true,
        mustChangePassword: true,
        consentAt: null,
        consentVersion: null,
        createdAt: at,
        updatedAt: at,
        lastLoginAt: null,
      });
    } catch (error) {
      // Deux instances ont pu créer le compte en même temps : la seconde le trouve déjà là.
      if (error instanceof Error && error.message === "EMAIL_TAKEN") return "exists";
      throw error;
    }
    await this.record(PUBLIC_ACTOR, { action: "user.bootstrap", resourceType: "user", resourceId: id, outcome: "succes" });
    return "created";
  }

  /* Connexion et sessions */

  private async registerFailure(key: string): Promise<void> {
    const now = this.now().getTime();
    const current = await this.repo.getLoginAttempt(key);
    const inWindow = current && now - new Date(current.firstAt).getTime() < LOGIN_WINDOW_MINUTES * MINUTE;
    const count = inWindow ? current.count + 1 : 1;
    await this.repo.saveLoginAttempt({
      key,
      count,
      firstAt: inWindow ? current.firstAt : new Date(now).toISOString(),
      lockedUntil: count >= LOGIN_MAX_FAILURES ? new Date(now + LOGIN_LOCK_MINUTES * MINUTE).toISOString() : null,
    });
  }

  async login(email: string, password: string): Promise<LoginResult> {
    const normalized = email.trim().toLowerCase();
    const key = loginAttemptKey(normalized);
    const now = this.now().getTime();
    const attempt = await this.repo.getLoginAttempt(key);
    if (attempt?.lockedUntil && new Date(attempt.lockedUntil).getTime() > now) {
      await this.record(PUBLIC_ACTOR, { action: "auth.login", resourceType: "session", outcome: "refuse", detail: { motif: "compte verrouillé" } });
      return { status: "locked", retryAfterSeconds: Math.ceil((new Date(attempt.lockedUntil).getTime() - now) / 1000) };
    }
    const user = await this.repo.getUserByEmail(normalized);
    // Compte inconnu ou désactivé : même durée de calcul et même réponse qu'un mot de passe erroné.
    const valid = user && user.active ? await verifyPassword(password, user.passwordHash) : (await burnPasswordCheck(password), false);
    if (!user || !valid) {
      await this.registerFailure(key);
      await this.record(PUBLIC_ACTOR, { action: "auth.login", resourceType: "session", resourceId: user?.id ?? null, outcome: "echec" });
      return { status: "invalid" };
    }
    await this.repo.clearLoginAttempt(key);
    const token = newSessionToken();
    const at = this.iso();
    const expiresAt = this.iso(SESSION_HOURS * 60 * MINUTE);
    await this.repo.createSession({ id: sessionIdOf(token), userId: user.id, createdAt: at, expiresAt, lastSeenAt: at, revokedAt: null });
    const updated = (await this.repo.updateUser(user.id, { lastLoginAt: at })) ?? user;
    await this.repo.purgeExpired(this.iso(-24 * 60 * MINUTE));
    await this.record(actorOf(updated), { action: "auth.login", resourceType: "session", resourceId: user.id, outcome: "succes" });
    return { status: "ok", token, user: updated, expiresAt };
  }

  /** Identité portée par un jeton de session ; PUBLIC si le jeton est absent, expiré, révoqué ou d'un compte désactivé. */
  async resolve(token: string | undefined | null): Promise<ResolvedSession> {
    const anonymous: ResolvedSession = { actor: PUBLIC_ACTOR, user: null, session: null };
    if (!token) return anonymous;
    const found = await this.repo.findSession(sessionIdOf(token));
    if (!found) return anonymous;
    const { session, user } = found;
    const now = this.now().getTime();
    if (session.revokedAt || !user.active) return anonymous;
    if (new Date(session.expiresAt).getTime() <= now) return anonymous;
    const idle = now - new Date(session.lastSeenAt).getTime();
    if (idle >= SESSION_IDLE_MINUTES * MINUTE) return anonymous;
    if (idle >= SESSION_TOUCH_MINUTES * MINUTE) await this.repo.touchSession(session.id, new Date(now).toISOString());
    return { actor: actorOf(user), user, session };
  }

  async logout(token: string | undefined | null): Promise<void> {
    if (!token) return;
    const resolved = await this.resolve(token);
    await this.repo.revokeSession(sessionIdOf(token), this.iso());
    if (resolved.user) await this.record(resolved.actor, { action: "auth.logout", resourceType: "session", resourceId: resolved.user.id });
  }

  /* Démarches du titulaire */

  async acceptConsent(userId: string): Promise<UserRecord> {
    const at = this.iso();
    const user = await this.repo.updateUser(userId, { consentAt: at, consentVersion: CONSENT_VERSION, updatedAt: at });
    if (!user) throw new AccessError("NOT_FOUND", "Compte introuvable.");
    await this.record(actorOf(user), { action: "auth.consent", resourceType: "user", resourceId: user.id, detail: { version: CONSENT_VERSION } });
    return user;
  }

  /** Change le mot de passe du titulaire et révoque ses autres sessions. */
  async changePassword(userId: string, current: string, next: string, keepSessionId?: string): Promise<UserRecord> {
    const user = await this.repo.getUser(userId);
    if (!user) throw new AccessError("NOT_FOUND", "Compte introuvable.");
    if (!(await verifyPassword(current, user.passwordHash))) {
      await this.record(actorOf(user), { action: "auth.password", resourceType: "user", resourceId: user.id, outcome: "echec" });
      throw new AccessError("WRONG_PASSWORD", "Mot de passe actuel incorrect.");
    }
    if (current === next) throw new AccessError("SAME_PASSWORD", "Le nouveau mot de passe doit différer de l'actuel.");
    const issue = passwordIssue(next, user);
    if (issue) throw new AccessError("WEAK_PASSWORD", issue);
    const at = this.iso();
    const updated = await this.repo.updateUser(userId, { passwordHash: await hashPassword(next), mustChangePassword: false, updatedAt: at });
    if (!updated) throw new AccessError("NOT_FOUND", "Compte introuvable.");
    await this.repo.revokeUserSessions(userId, at, keepSessionId);
    await this.record(actorOf(updated), { action: "auth.password", resourceType: "user", resourceId: userId });
    return updated;
  }

  /* Gestion des comptes (ADMIN_IFT) */

  async listUsers(): Promise<PublicUser[]> {
    return (await this.repo.listUsers()).map(toPublicUser);
  }

  async createUser(input: UserInput): Promise<PublicUser> {
    const email = input.email.trim().toLowerCase();
    const issue = passwordIssue(input.password, { email, name: input.name });
    if (issue) throw new AccessError("WEAK_PASSWORD", issue);
    const at = this.iso();
    try {
      const user = await this.repo.createUser({
        id: newId("USR"),
        email,
        name: input.name.trim(),
        role: input.role,
        communityIds: input.role === "COMMUNITY_MANAGER" ? [...new Set(input.communityIds)] : [],
        passwordHash: await hashPassword(input.password),
        active: true,
        mustChangePassword: true,
        consentAt: null,
        consentVersion: null,
        createdAt: at,
        updatedAt: at,
        lastLoginAt: null,
      });
      return toPublicUser(user);
    } catch (error) {
      if (error instanceof Error && error.message === "EMAIL_TAKEN") throw new AccessError("EMAIL_TAKEN", "Un compte utilise déjà cette adresse e-mail.");
      throw error;
    }
  }

  private async assertNotLastAdmin(user: UserRecord) {
    if (user.role !== "ADMIN_IFT" || !user.active) return;
    const admins = (await this.repo.listUsers()).filter((u) => u.role === "ADMIN_IFT" && u.active);
    if (admins.length <= 1) throw new AccessError("LAST_ADMIN", "Ce compte est le dernier administrateur actif : il ne peut être ni retiré ni désactivé.");
  }

  async updateUser(id: string, patch: UserPatch, actingUserId: string | null): Promise<PublicUser> {
    const user = await this.repo.getUser(id);
    if (!user) throw new AccessError("NOT_FOUND", "Compte introuvable.");
    const role = patch.role ?? user.role;
    const active = patch.active ?? user.active;
    const loses = user.role === "ADMIN_IFT" && user.active && (role !== "ADMIN_IFT" || !active);
    if (loses) {
      if (id === actingUserId) throw new AccessError("SELF", "Vous ne pouvez pas retirer vos propres droits d'administration.");
      await this.assertNotLastAdmin(user);
    }
    const at = this.iso();
    const next: Partial<UserRecord> = { updatedAt: at, role, active };
    if (patch.name !== undefined) next.name = patch.name.trim();
    next.communityIds = role === "COMMUNITY_MANAGER" ? [...new Set(patch.communityIds ?? user.communityIds)] : [];
    if (patch.password !== undefined) {
      const issue = passwordIssue(patch.password, { email: user.email, name: next.name ?? user.name });
      if (issue) throw new AccessError("WEAK_PASSWORD", issue);
      next.passwordHash = await hashPassword(patch.password);
      next.mustChangePassword = true;
    }
    const updated = await this.repo.updateUser(id, next);
    if (!updated) throw new AccessError("NOT_FOUND", "Compte introuvable.");
    // Rôle, activation ou mot de passe modifiés : les sessions ouvertes ne valent plus.
    if (role !== user.role || active !== user.active || patch.password !== undefined) await this.repo.revokeUserSessions(id, at);
    return toPublicUser(updated);
  }

  async revokeSessions(userId: string): Promise<number> {
    return this.repo.revokeUserSessions(userId, this.iso());
  }

  async deleteUser(id: string, actingUserId: string | null): Promise<void> {
    const user = await this.repo.getUser(id);
    if (!user) throw new AccessError("NOT_FOUND", "Compte introuvable.");
    if (id === actingUserId) throw new AccessError("SELF", "Vous ne pouvez pas supprimer votre propre compte.");
    await this.assertNotLastAdmin(user);
    await this.repo.deleteUser(id);
  }

  /** Retire une communauté supprimée des attributions de tous les comptes. */
  async detachCommunity(communityId: string): Promise<void> {
    const at = this.iso();
    for (const user of await this.repo.listUsers()) {
      if (!user.communityIds.includes(communityId)) continue;
      await this.repo.updateUser(user.id, { communityIds: user.communityIds.filter((id) => id !== communityId), updatedAt: at });
    }
  }

  /* Journal d'audit */

  async record(actor: Pick<Actor, "userId" | "role" | "accountRole">, input: AuditInput): Promise<AuditEntry> {
    const entry: AuditEntry = {
      id: newId("AUD"),
      at: this.iso(),
      userId: actor.userId,
      // Rôle du compte, même si une étape en attente le suspend : le journal dit qui a agi.
      role: actor.accountRole ?? actor.role,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      outcome: input.outcome ?? "succes",
      ...(input.detail ? { detail: input.detail } : {}),
    };
    await this.repo.appendAudit(entry);
    return entry;
  }

  listAudit(filters?: AuditFilters): Promise<AuditEntry[]> {
    return this.repo.listAudit(filters);
  }
}
