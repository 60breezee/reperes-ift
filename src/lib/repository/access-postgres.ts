import type { AccessRepository, AuditEntry, AuditFilters, LoginAttempt, SessionRecord, UserRecord } from "./access-types";

/**
 * Comptes, sessions et journal d'audit sur Postgres (Neon).
 * Le journal est protégé dans la base elle-même : un déclencheur refuse toute modification,
 * suppression ou vidage de la table, quel que soit le code appelant.
 */

/** Fonction SQL à gabarit étiqueté : celle de Neon en production, un adaptateur PGlite dans les tests. */
export type AccessSql = (strings: TemplateStringsArray, ...values: unknown[]) => PromiseLike<unknown>;

type Row = Record<string, unknown>;

/** Schéma vérifié une seule fois par processus et par espace de noms (une fonction SQL est créée à chaque requête). */
const globalForAccess = globalThis as unknown as { __reperesAccessReady?: Map<string, Promise<void>> };

export async function ensureAccessSchema(sql: AccessSql): Promise<void> {
  await sql`create table if not exists reperes_users (
    ns text not null,
    id text not null,
    email text not null,
    name text not null,
    role text not null check (role in ('ADMIN_IFT', 'COMMUNITY_MANAGER')),
    community_ids jsonb not null default '[]'::jsonb,
    password_hash text not null,
    active boolean not null default true,
    must_change_password boolean not null default false,
    consent_at timestamptz,
    consent_version text,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    last_login_at timestamptz,
    primary key (ns, id),
    unique (ns, email)
  )`;
  await sql`create table if not exists reperes_sessions (
    ns text not null,
    id text not null,
    user_id text not null,
    created_at timestamptz not null,
    expires_at timestamptz not null,
    last_seen_at timestamptz not null,
    revoked_at timestamptz,
    primary key (ns, id)
  )`;
  await sql`create index if not exists reperes_sessions_user on reperes_sessions (ns, user_id)`;
  await sql`create table if not exists reperes_login_attempts (
    ns text not null,
    key text not null,
    count int not null,
    first_at timestamptz not null,
    locked_until timestamptz,
    primary key (ns, key)
  )`;
  await sql`create table if not exists reperes_audit (
    ns text not null,
    id text not null,
    seq bigserial,
    at timestamptz not null,
    user_id text,
    role text not null,
    action text not null,
    resource_type text not null,
    resource_id text,
    outcome text not null check (outcome in ('succes', 'refuse', 'echec')),
    detail jsonb,
    primary key (ns, id)
  )`;
  await sql`create index if not exists reperes_audit_at on reperes_audit (ns, at desc)`;
  await sql`create or replace function reperes_audit_append_only() returns trigger language plpgsql as $$
    begin
      raise exception 'reperes_audit est en ajout seul : % refusé', tg_op;
    end $$`;
  await sql`create or replace trigger reperes_audit_no_change before update or delete on reperes_audit
    for each row execute function reperes_audit_append_only()`;
  await sql`create or replace trigger reperes_audit_no_truncate before truncate on reperes_audit
    for each statement execute function reperes_audit_append_only()`;
}

function ready(sql: AccessSql, key: string): Promise<void> {
  globalForAccess.__reperesAccessReady ??= new Map();
  const cache = globalForAccess.__reperesAccessReady;
  let p = cache.get(key);
  if (!p) {
    p = ensureAccessSchema(sql);
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

const iso = (value: unknown): string => (value instanceof Date ? value : new Date(String(value))).toISOString();
const isoOrNull = (value: unknown): string | null => (value === null || value === undefined ? null : iso(value));
const json = <T>(value: unknown, fallback: T): T => {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
};

function toUser(row: Row): UserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    role: row.role === "ADMIN_IFT" ? "ADMIN_IFT" : "COMMUNITY_MANAGER",
    communityIds: json<string[]>(row.community_ids, []),
    passwordHash: String(row.password_hash),
    active: Boolean(row.active),
    mustChangePassword: Boolean(row.must_change_password),
    consentAt: isoOrNull(row.consent_at),
    consentVersion: row.consent_version === null || row.consent_version === undefined ? null : String(row.consent_version),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    lastLoginAt: isoOrNull(row.last_login_at),
  };
}

function toSession(row: Row): SessionRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    createdAt: iso(row.created_at),
    expiresAt: iso(row.expires_at),
    lastSeenAt: iso(row.last_seen_at),
    revokedAt: isoOrNull(row.revoked_at),
  };
}

function toAudit(row: Row): AuditEntry {
  const detail = json<AuditEntry["detail"] | null>(row.detail, null);
  return {
    id: String(row.id),
    at: iso(row.at),
    userId: row.user_id === null || row.user_id === undefined ? null : String(row.user_id),
    role: row.role as AuditEntry["role"],
    action: String(row.action),
    resourceType: String(row.resource_type),
    resourceId: row.resource_id === null || row.resource_id === undefined ? null : String(row.resource_id),
    outcome: row.outcome as AuditEntry["outcome"],
    ...(detail ? { detail } : {}),
  };
}

const isUniqueViolation = (error: unknown) =>
  (error as { code?: string })?.code === "23505" || /duplicate key|unique constraint/i.test(String((error as Error)?.message ?? ""));

export class PostgresAccessRepository implements AccessRepository {
  readonly kind = "postgres" as const;

  constructor(
    private readonly sql: AccessSql,
    private readonly ns: string,
  ) {}

  private async rows(run: (sql: AccessSql) => PromiseLike<unknown>): Promise<Row[]> {
    await ready(this.sql, this.ns);
    return (await run(this.sql)) as Row[];
  }

  async listUsers() {
    return (await this.rows((sql) => sql`select * from reperes_users where ns = ${this.ns} order by lower(name), id`)).map(toUser);
  }

  async getUser(id: string) {
    const rows = await this.rows((sql) => sql`select * from reperes_users where ns = ${this.ns} and id = ${id}`);
    return rows[0] ? toUser(rows[0]) : null;
  }

  async getUserByEmail(email: string) {
    const key = email.trim().toLowerCase();
    const rows = await this.rows((sql) => sql`select * from reperes_users where ns = ${this.ns} and email = ${key}`);
    return rows[0] ? toUser(rows[0]) : null;
  }

  async createUser(user: UserRecord) {
    try {
      await this.rows(
        (sql) => sql`insert into reperes_users
          (ns, id, email, name, role, community_ids, password_hash, active, must_change_password, consent_at, consent_version, created_at, updated_at, last_login_at)
          values (${this.ns}, ${user.id}, ${user.email}, ${user.name}, ${user.role}, ${JSON.stringify(user.communityIds)}::jsonb, ${user.passwordHash},
            ${user.active}, ${user.mustChangePassword}, ${user.consentAt}, ${user.consentVersion}, ${user.createdAt}, ${user.updatedAt}, ${user.lastLoginAt})`,
      );
    } catch (error) {
      if (isUniqueViolation(error)) throw new Error("EMAIL_TAKEN");
      throw error;
    }
    return structuredClone(user);
  }

  async updateUser(id: string, patch: Partial<Omit<UserRecord, "id" | "createdAt">>) {
    const current = await this.getUser(id);
    if (!current) return null;
    const next: UserRecord = { ...current, ...patch, id };
    try {
      await this.rows(
        (sql) => sql`update reperes_users set
          email = ${next.email}, name = ${next.name}, role = ${next.role}, community_ids = ${JSON.stringify(next.communityIds)}::jsonb,
          password_hash = ${next.passwordHash}, active = ${next.active}, must_change_password = ${next.mustChangePassword},
          consent_at = ${next.consentAt}, consent_version = ${next.consentVersion}, updated_at = ${next.updatedAt}, last_login_at = ${next.lastLoginAt}
          where ns = ${this.ns} and id = ${id}`,
      );
    } catch (error) {
      if (isUniqueViolation(error)) throw new Error("EMAIL_TAKEN");
      throw error;
    }
    return next;
  }

  async deleteUser(id: string) {
    const rows = await this.rows((sql) => sql`delete from reperes_users where ns = ${this.ns} and id = ${id} returning id`);
    if (!rows.length) return false;
    await this.rows((sql) => sql`delete from reperes_sessions where ns = ${this.ns} and user_id = ${id}`);
    return true;
  }

  async createSession(session: SessionRecord) {
    await this.rows(
      (sql) => sql`insert into reperes_sessions (ns, id, user_id, created_at, expires_at, last_seen_at, revoked_at)
        values (${this.ns}, ${session.id}, ${session.userId}, ${session.createdAt}, ${session.expiresAt}, ${session.lastSeenAt}, ${session.revokedAt})`,
    );
  }

  async findSession(id: string) {
    const rows = await this.rows(
      (sql) => sql`select s.id as session_id, s.user_id, s.created_at as session_created_at, s.expires_at, s.last_seen_at, s.revoked_at, u.*
        from reperes_sessions s join reperes_users u on u.ns = s.ns and u.id = s.user_id
        where s.ns = ${this.ns} and s.id = ${id}`,
    );
    const row = rows[0];
    if (!row) return null;
    return {
      session: toSession({ ...row, id: row.session_id, created_at: row.session_created_at }),
      user: toUser(row),
    };
  }

  async touchSession(id: string, lastSeenAt: string) {
    await this.rows((sql) => sql`update reperes_sessions set last_seen_at = ${lastSeenAt} where ns = ${this.ns} and id = ${id}`);
  }

  async revokeSession(id: string, at: string) {
    await this.rows((sql) => sql`update reperes_sessions set revoked_at = ${at} where ns = ${this.ns} and id = ${id} and revoked_at is null`);
  }

  async revokeUserSessions(userId: string, at: string, exceptId?: string) {
    const rows = await this.rows(
      (sql) => sql`update reperes_sessions set revoked_at = ${at}
        where ns = ${this.ns} and user_id = ${userId} and revoked_at is null and id <> ${exceptId ?? ""} returning id`,
    );
    return rows.length;
  }

  async purgeExpired(before: string) {
    await this.rows(
      (sql) => sql`delete from reperes_sessions where ns = ${this.ns} and (expires_at < ${before} or (revoked_at is not null and revoked_at < ${before}))`,
    );
    await this.rows(
      (sql) => sql`delete from reperes_login_attempts where ns = ${this.ns} and first_at < ${before} and (locked_until is null or locked_until < ${before})`,
    );
  }

  async getLoginAttempt(key: string): Promise<LoginAttempt | null> {
    const rows = await this.rows((sql) => sql`select * from reperes_login_attempts where ns = ${this.ns} and key = ${key}`);
    const row = rows[0];
    return row ? { key: String(row.key), count: Number(row.count), firstAt: iso(row.first_at), lockedUntil: isoOrNull(row.locked_until) } : null;
  }

  async saveLoginAttempt(attempt: LoginAttempt) {
    await this.rows(
      (sql) => sql`insert into reperes_login_attempts (ns, key, count, first_at, locked_until)
        values (${this.ns}, ${attempt.key}, ${attempt.count}, ${attempt.firstAt}, ${attempt.lockedUntil})
        on conflict (ns, key) do update set count = excluded.count, first_at = excluded.first_at, locked_until = excluded.locked_until`,
    );
  }

  async clearLoginAttempt(key: string) {
    await this.rows((sql) => sql`delete from reperes_login_attempts where ns = ${this.ns} and key = ${key}`);
  }

  async appendAudit(entry: AuditEntry) {
    await this.rows(
      (sql) => sql`insert into reperes_audit (ns, id, at, user_id, role, action, resource_type, resource_id, outcome, detail)
        values (${this.ns}, ${entry.id}, ${entry.at}, ${entry.userId}, ${entry.role}, ${entry.action}, ${entry.resourceType}, ${entry.resourceId},
          ${entry.outcome}, ${entry.detail ? JSON.stringify(entry.detail) : null}::jsonb)`,
    );
  }

  async listAudit(filters: AuditFilters = {}) {
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 500);
    const rows = await this.rows(
      (sql) => sql`select * from reperes_audit
        where ns = ${this.ns}
          and (${filters.before ?? null}::timestamptz is null or at < ${filters.before ?? null}::timestamptz)
          and (${filters.action ?? null}::text is null or action = ${filters.action ?? null}::text)
          and (${filters.userId ?? null}::text is null or user_id = ${filters.userId ?? null}::text)
          and (${filters.outcome ?? null}::text is null or outcome = ${filters.outcome ?? null}::text)
          and (${filters.resourceType ?? null}::text is null or resource_type = ${filters.resourceType ?? null}::text)
        order by at desc, seq desc
        limit ${limit}`,
    );
    return rows.map(toAudit);
  }
}
