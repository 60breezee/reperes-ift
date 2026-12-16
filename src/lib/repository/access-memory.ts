import type { AccessRepository, AuditEntry, AuditFilters, LoginAttempt, SessionRecord, UserRecord } from "./access-types";

/** Version du fichier des comptes : un fichier d'une autre version est ignoré. */
const ACCESS_VERSION = 1;
/** Nombre d'entrées d'audit conservées par le stockage fichier (développement et tests). */
const AUDIT_FILE_LIMIT = 5000;

interface AccessState {
  users: UserRecord[];
  sessions: SessionRecord[];
  attempts: LoginAttempt[];
  audit: AuditEntry[];
}

type FsModule = typeof import("node:fs");

const emptyState = (): AccessState => ({ users: [], sessions: [], attempts: [], audit: [] });

export function matchesAudit(entry: AuditEntry, filters: AuditFilters): boolean {
  if (filters.before && entry.at >= filters.before) return false;
  if (filters.action && entry.action !== filters.action) return false;
  if (filters.userId && entry.userId !== filters.userId) return false;
  if (filters.outcome && entry.outcome !== filters.outcome) return false;
  if (filters.resourceType && entry.resourceType !== filters.resourceType) return false;
  return true;
}

/**
 * Comptes, sessions et journal en mémoire, persistés dans un fichier JSON local (droits 600).
 * Réservé au développement et aux tests : la production utilise Postgres.
 */
export class MemoryAccessRepository implements AccessRepository {
  readonly kind = "memoire" as const;
  private state: AccessState = emptyState();
  private fs: FsModule | null = null;

  constructor(private readonly filePath?: string) {}

  async init(): Promise<this> {
    if (!this.filePath) return this;
    this.fs = await import("node:fs");
    try {
      const raw = JSON.parse(this.fs.readFileSync(this.filePath, "utf8")) as Partial<AccessState> & { version?: number };
      if (raw.version !== ACCESS_VERSION) throw new Error("version");
      this.state = { users: raw.users ?? [], sessions: raw.sessions ?? [], attempts: raw.attempts ?? [], audit: raw.audit ?? [] };
    } catch {
      this.persist();
    }
    return this;
  }

  private persist() {
    if (!this.filePath || !this.fs) return;
    try {
      const tmp = `${this.filePath}.tmp`;
      this.fs.writeFileSync(tmp, JSON.stringify({ version: ACCESS_VERSION, ...this.state }), { mode: 0o600 });
      this.fs.renameSync(tmp, this.filePath);
    } catch (error) {
      console.error("Persistance des comptes impossible :", error);
    }
  }

  async listUsers() {
    return structuredClone([...this.state.users].sort((a, b) => a.name.localeCompare(b.name, "fr")));
  }

  async getUser(id: string) {
    const user = this.state.users.find((u) => u.id === id);
    return user ? structuredClone(user) : null;
  }

  async getUserByEmail(email: string) {
    const key = email.trim().toLowerCase();
    const user = this.state.users.find((u) => u.email === key);
    return user ? structuredClone(user) : null;
  }

  async createUser(user: UserRecord) {
    if (this.state.users.some((u) => u.email === user.email || u.id === user.id)) throw new Error("EMAIL_TAKEN");
    this.state.users.push(structuredClone(user));
    this.persist();
    return structuredClone(user);
  }

  async updateUser(id: string, patch: Partial<Omit<UserRecord, "id" | "createdAt">>) {
    const i = this.state.users.findIndex((u) => u.id === id);
    if (i < 0) return null;
    if (patch.email && this.state.users.some((u) => u.email === patch.email && u.id !== id)) throw new Error("EMAIL_TAKEN");
    this.state.users[i] = { ...this.state.users[i], ...structuredClone(patch), id };
    this.persist();
    return structuredClone(this.state.users[i]);
  }

  async deleteUser(id: string) {
    const before = this.state.users.length;
    this.state.users = this.state.users.filter((u) => u.id !== id);
    if (before === this.state.users.length) return false;
    this.state.sessions = this.state.sessions.filter((s) => s.userId !== id);
    this.persist();
    return true;
  }

  async createSession(session: SessionRecord) {
    this.state.sessions.push({ ...session });
    this.persist();
  }

  async findSession(id: string) {
    const session = this.state.sessions.find((s) => s.id === id);
    if (!session) return null;
    const user = this.state.users.find((u) => u.id === session.userId);
    return user ? structuredClone({ session, user }) : null;
  }

  async touchSession(id: string, lastSeenAt: string) {
    const session = this.state.sessions.find((s) => s.id === id);
    if (!session) return;
    session.lastSeenAt = lastSeenAt;
    this.persist();
  }

  async revokeSession(id: string, at: string) {
    const session = this.state.sessions.find((s) => s.id === id);
    if (!session || session.revokedAt) return;
    session.revokedAt = at;
    this.persist();
  }

  async revokeUserSessions(userId: string, at: string, exceptId?: string) {
    let count = 0;
    for (const session of this.state.sessions) {
      if (session.userId !== userId || session.revokedAt || session.id === exceptId) continue;
      session.revokedAt = at;
      count++;
    }
    if (count) this.persist();
    return count;
  }

  async purgeExpired(before: string) {
    const sessions = this.state.sessions.filter((s) => s.expiresAt >= before && (!s.revokedAt || s.revokedAt >= before));
    const attempts = this.state.attempts.filter((a) => a.firstAt >= before || (a.lockedUntil !== null && a.lockedUntil >= before));
    if (sessions.length === this.state.sessions.length && attempts.length === this.state.attempts.length) return;
    this.state.sessions = sessions;
    this.state.attempts = attempts;
    this.persist();
  }

  async getLoginAttempt(key: string) {
    const attempt = this.state.attempts.find((a) => a.key === key);
    return attempt ? { ...attempt } : null;
  }

  async saveLoginAttempt(attempt: LoginAttempt) {
    this.state.attempts = [...this.state.attempts.filter((a) => a.key !== attempt.key), { ...attempt }];
    this.persist();
  }

  async clearLoginAttempt(key: string) {
    const before = this.state.attempts.length;
    this.state.attempts = this.state.attempts.filter((a) => a.key !== key);
    if (before !== this.state.attempts.length) this.persist();
  }

  async appendAudit(entry: AuditEntry) {
    this.state.audit.push(structuredClone(entry));
    if (this.state.audit.length > AUDIT_FILE_LIMIT) this.state.audit = this.state.audit.slice(-AUDIT_FILE_LIMIT);
    this.persist();
  }

  async listAudit(filters: AuditFilters = {}) {
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 500);
    return structuredClone(
      // À date égale, l'ordre d'écriture départage : la dernière entrée écrite vient en premier.
      this.state.audit
        .map((entry, index) => ({ entry, index }))
        .filter(({ entry }) => matchesAudit(entry, filters))
        .sort((a, b) => b.entry.at.localeCompare(a.entry.at) || b.index - a.index)
        .slice(0, limit)
        .map(({ entry }) => entry),
    );
  }
}
