import type { AccountRole } from "@/lib/access/roles";
import { AccessService } from "@/lib/access/service";
import { csrfTokenFor } from "@/lib/access/tokens";
import { MemoryAccessRepository } from "@/lib/repository/access-memory";
import type { AccessRepository, AuditEntry } from "@/lib/repository/access-types";
import { MemoryRepository } from "@/lib/repository/memory";
import type { Repository } from "@/lib/repository/types";
import { createFixtureSnapshot } from "../fixtures";

/**
 * Outils des tests de contrôle d'accès : faux `next/headers` (cookies et en-têtes de la requête),
 * dépôts en mémoire, comptes de chaque rôle et requêtes signées (cookie de session + jeton CSRF).
 *
 * Dans le fichier de test :
 *   vi.mock("next/headers", async () => (await import("./helpers/session")).nextHeadersMock);
 */
const jar = new Map<string, string>();
const requestHeaders = new Headers({ "x-forwarded-for": "198.51.100.10" });

export const SESSION_COOKIE = "reperes_session";

export const nextHeadersMock = {
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => requestHeaders,
};

const globals = globalThis as unknown as { __reperesRepo?: Promise<Repository>; __reperesAccessRepo?: Promise<AccessRepository> };

export interface World {
  repo: MemoryRepository;
  accessRepo: MemoryAccessRepository;
  access: AccessService;
}

/** Repart de dépôts neufs (jeu de test riche par défaut) et d'un visiteur sans session. */
export async function resetWorld(options: { seed?: "fixtures" | "portail"; now?: () => Date } = {}): Promise<World> {
  jar.clear();
  process.env.REPERES_STORE = "file";
  const repo = await new MemoryRepository({ ...(options.seed === "portail" ? {} : { seed: createFixtureSnapshot }), now: options.now }).init();
  const accessRepo = new MemoryAccessRepository();
  globals.__reperesRepo = Promise.resolve(repo);
  globals.__reperesAccessRepo = Promise.resolve(accessRepo);
  return { repo, accessRepo, access: new AccessService(accessRepo, options.now) };
}

export interface Account {
  id: string;
  email: string;
  password: string;
  token: string;
  csrf: string;
}

let seq = 0;
const INITIAL = "Provisoire-Depart-2026";

/** Crée un compte, puis lui fait franchir l'activation réelle : connexion, accord, remplacement du mot de passe. */
export async function createAccount(world: World, role: AccountRole, communityIds: string[] = [], options: { activate?: boolean } = {}): Promise<Account> {
  const n = ++seq;
  const email = `${role === "ADMIN_IFT" ? "admin" : "responsable"}${n}@exemple.tg`;
  const user = await world.access.createUser({ email, name: `${role === "ADMIN_IFT" ? "Afi Administratrice" : "Kossi Responsable"} ${n}`, role, communityIds, password: INITIAL });
  const login = await world.access.login(email, INITIAL);
  if (login.status !== "ok") throw new Error("Connexion du compte de test impossible.");
  let password = INITIAL;
  if (options.activate !== false) {
    await world.access.acceptConsent(user.id);
    password = `Phrase-Personnelle-${n}-Lome`;
    const { session } = await world.access.resolve(login.token);
    await world.access.changePassword(user.id, INITIAL, password, session?.id);
  }
  return { id: user.id, email, password, token: login.token, csrf: csrfTokenFor(login.token) };
}

/** La requête suivante est émise par ce compte (ou par un visiteur si `null`). */
export function actAs(account: Account | null) {
  jar.clear();
  if (account) jar.set(SESSION_COOKIE, account.token);
}

export const sessionCookie = () => jar.get(SESSION_COOKIE);

type Init = { method?: string; body?: unknown; csrf?: string | null; headers?: Record<string, string> };

/** Requête vers une route. Pour une écriture, le jeton CSRF du compte courant est joint, sauf `csrf: null`. */
export function request(path: string, init: Init = {}, account: Account | null = null): Request {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers({ "x-forwarded-for": "198.51.100.10", ...init.headers });
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  const csrf = init.csrf === undefined ? account?.csrf : init.csrf;
  if (method !== "GET" && csrf) headers.set("X-CSRF-Token", csrf);
  return new Request(`http://localhost${path}`, { method, headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
}

/** Paramètres dynamiques d'une route (`[id]`). */
export const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) });

export async function auditTrail(world: World, filters: { action?: string; outcome?: AuditEntry["outcome"]; userId?: string } = {}): Promise<AuditEntry[]> {
  return world.accessRepo.listAudit({ ...filters, limit: 500 });
}
