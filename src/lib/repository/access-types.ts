import type { AccountRole, Role } from "../access/roles";

/** Compte individuel. Le mot de passe n'existe que sous forme d'empreinte scrypt. */
export interface UserRecord {
  id: string;
  /** Adresse e-mail en minuscules : identifiant de connexion, unique. */
  email: string;
  name: string;
  role: AccountRole;
  /** Communautés attribuées (COMMUNITY_MANAGER). */
  communityIds: string[];
  passwordHash: string;
  active: boolean;
  /** Vrai tant que le mot de passe a été fixé par un tiers (compte initial, création, réinitialisation). */
  mustChangePassword: boolean;
  consentAt: string | null;
  consentVersion: string | null;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

/** Compte tel qu'il peut sortir d'une API : sans l'empreinte du mot de passe. */
export type PublicUser = Omit<UserRecord, "passwordHash">;

export interface SessionRecord {
  /** Empreinte SHA-256 du jeton de session (le jeton lui-même n'est jamais enregistré). */
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
}

export interface LoginAttempt {
  /** Empreinte de l'adresse e-mail visée. */
  key: string;
  count: number;
  firstAt: string;
  lockedUntil: string | null;
}

export type AuditOutcome = "succes" | "refuse" | "echec";

/** Ligne du journal d'audit. Aucune donnée personnelle au-delà de l'identifiant du compte. */
export interface AuditEntry {
  id: string;
  at: string;
  userId: string | null;
  role: Role;
  action: string;
  resourceType: string;
  resourceId: string | null;
  outcome: AuditOutcome;
  detail?: Record<string, string | number | boolean | null>;
}

export interface AuditFilters {
  limit?: number;
  /** Entrées strictement antérieures à cet horodatage (pagination). */
  before?: string;
  action?: string;
  userId?: string;
  outcome?: AuditOutcome;
  resourceType?: string;
}

/**
 * Contrat d'accès aux comptes, sessions et journal d'audit, sur le modèle de `Repository`.
 * Le journal est en ajout seul : le contrat n'offre ni modification ni suppression d'une entrée.
 */
export interface AccessRepository {
  readonly kind: "memoire" | "postgres";

  listUsers(): Promise<UserRecord[]>;
  getUser(id: string): Promise<UserRecord | null>;
  getUserByEmail(email: string): Promise<UserRecord | null>;
  /** Lève « EMAIL_TAKEN » si l'adresse est déjà utilisée. */
  createUser(user: UserRecord): Promise<UserRecord>;
  updateUser(id: string, patch: Partial<Omit<UserRecord, "id" | "createdAt">>): Promise<UserRecord | null>;
  deleteUser(id: string): Promise<boolean>;

  createSession(session: SessionRecord): Promise<void>;
  /** Session et compte associés, en une seule lecture. */
  findSession(id: string): Promise<{ session: SessionRecord; user: UserRecord } | null>;
  touchSession(id: string, lastSeenAt: string): Promise<void>;
  revokeSession(id: string, at: string): Promise<void>;
  /** Révoque toutes les sessions actives d'un compte, sauf éventuellement une. Renvoie leur nombre. */
  revokeUserSessions(userId: string, at: string, exceptId?: string): Promise<number>;
  /** Supprime les sessions expirées ou révoquées, et les tentatives de connexion échues, avant la date donnée. */
  purgeExpired(before: string): Promise<void>;

  getLoginAttempt(key: string): Promise<LoginAttempt | null>;
  saveLoginAttempt(attempt: LoginAttempt): Promise<void>;
  clearLoginAttempt(key: string): Promise<void>;

  appendAudit(entry: AuditEntry): Promise<void>;
  listAudit(filters?: AuditFilters): Promise<AuditEntry[]>;
}

export function toPublicUser(user: UserRecord): PublicUser {
  const { passwordHash, ...rest } = user;
  void passwordHash;
  return rest;
}
