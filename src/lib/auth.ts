import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { can, PERMISSIONS, type Permission } from "./access/policy";
import { ANONYMOUS_SESSION, type Actor, type SessionInfo } from "./access/roles";
import { ScopedData } from "./access/scope";
import { AccessService, SESSION_HOURS, type AuditInput, type ResolvedSession } from "./access/service";
import { csrfTokenFor, verifyCsrfToken } from "./access/tokens";
import { clientIp } from "./rate-limit";
import { getRepository } from "./repository";
import { getAccessRepository } from "./repository/access";

/**
 * Authentification et autorisation côté serveur.
 *
 * Chaque compte ouvre une session individuelle : un jeton opaque dans un cookie HttpOnly, dont seule
 * l'empreinte est conservée en base (expiration, inactivité, révocation). Le rôle est relu à chaque
 * requête : un changement de droits s'applique immédiatement. Toute route passe par `authorize`.
 */
export const SESSION_COOKIE = "reperes_session";
export const CSRF_HEADER = "x-csrf-token";

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  };
}

export async function getAccess(): Promise<AccessService> {
  return new AccessService(await getAccessRepository());
}

async function readSessionToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value || undefined;
}

/** Session de la requête courante (mémorisée pour la durée d'un rendu de page). */
export const getSession = cache(async (): Promise<ResolvedSession & { token: string | undefined }> => {
  const token = await readSessionToken();
  const access = await getAccess();
  return { ...(await access.resolve(token)), token };
});

export async function getActor(): Promise<Actor> {
  return (await getSession()).actor;
}

/** Ce que l'interface peut connaître de la session. */
export async function getSessionInfo(): Promise<SessionInfo> {
  const { user, token, actor } = await getSession();
  if (!user || !token) return ANONYMOUS_SESSION;
  return {
    user: { id: user.id, name: user.name, email: user.email, role: user.role, communityIds: user.role === "COMMUNITY_MANAGER" ? user.communityIds : [] },
    pending: actor.pending,
    csrfToken: csrfTokenFor(token),
  };
}

/** Données lisibles par le demandeur. À utiliser dans toute page et toute route, à la place du dépôt brut. */
export async function getScopedData(actor?: Actor): Promise<ScopedData> {
  return new ScopedData(await getRepository(), actor ?? (await getActor()));
}

/* Journal d'audit */

export async function audit(actor: Actor, input: AuditInput): Promise<void> {
  await (await getAccess()).record(actor, input);
}

const deniedLog = new Map<string, number>();

/** Un refus opposé à un visiteur anonyme n'est consigné qu'une fois par minute, par adresse et par action. */
function anonymousDenialLogged(source: { headers: Pick<Headers, "get"> }, action: string, now = Date.now()): boolean {
  const key = `${clientIp(source)}:${action}`;
  const last = deniedLog.get(key);
  if (last !== undefined && now - last < 60_000) return true;
  if (deniedLog.size > 2000) for (const [k, t] of deniedLog) if (now - t >= 60_000) deniedLog.delete(k);
  deniedLog.set(key, now);
  return false;
}

/* Réponses de refus */

export const AUTH_REQUIRED_MESSAGE = "Connectez-vous avec un compte autorisé pour effectuer cette action.";
export const FORBIDDEN_MESSAGE = "Votre compte n'a pas accès à cette ressource.";
export const ADMIN_ONLY_MESSAGE = "Cette action est réservée à l'administration de l'IFT.";

const json = (status: number, error: string, code: string) => NextResponse.json({ error, code }, { status, headers: { "Cache-Control": "no-store" } });

/** Réponse de refus adaptée à l'identité : 401 pour un visiteur, 403 pour un compte hors périmètre ou en attente. */
export function refusal(actor: Actor, message?: string): NextResponse {
  if (actor.pending === "consent") return json(403, "Acceptez d'abord les conditions d'utilisation de votre compte.", "CONSENT_REQUIRED");
  if (actor.pending === "password") return json(403, "Remplacez d'abord votre mot de passe provisoire.", "PASSWORD_CHANGE_REQUIRED");
  if (!actor.userId) return json(401, AUTH_REQUIRED_MESSAGE, "AUTH_REQUIRED");
  return json(403, message ?? FORBIDDEN_MESSAGE, "FORBIDDEN");
}

/** Consigne un refus puis renvoie la réponse correspondante. */
export async function deny(request: Request, actor: Actor, input: AuditInput, message?: string): Promise<NextResponse> {
  await recordDenial(request, actor, input);
  return refusal(actor, message);
}

async function recordDenial(source: { headers: Pick<Headers, "get"> }, actor: Actor, input: AuditInput): Promise<void> {
  if (actor.userId || !anonymousDenialLogged(source, input.action)) await audit(actor, { ...input, outcome: "refuse" });
}

/* Protection CSRF */

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function hostOf(value: string | null | undefined): string {
  return value?.split(",")[0]?.trim().toLowerCase() ?? "";
}

/** Vrai si la requête provient du portail lui-même (en-têtes Origin et Sec-Fetch-Site du navigateur). */
export function sameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = request.headers.get("origin");
  // Sans en-tête Origin (client hors navigateur), le jeton CSRF reste exigé pour toute session.
  if (!origin) return true;
  let host: string;
  try {
    host = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const allowed = new Set([hostOf(request.headers.get("x-forwarded-host")), hostOf(request.headers.get("host"))]);
  try {
    allowed.add(new URL(request.url).host.toLowerCase());
    if (process.env.NEXT_PUBLIC_SITE_URL) allowed.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).host.toLowerCase());
  } catch {
    /* adresse non analysable : ignorée */
  }
  return allowed.has(host);
}

/** Refus CSRF éventuel pour une requête d'écriture : origine étrangère, ou jeton absent d'une session ouverte. */
export function csrfRefusal(request: Request, session: { token: string | undefined; actor: Actor }): NextResponse | null {
  if (!UNSAFE.has(request.method.toUpperCase())) return null;
  if (!sameOrigin(request)) return json(403, "Requête refusée : origine non reconnue.", "CSRF_ORIGIN");
  if (!session.actor.userId || !session.token) return null;
  if (verifyCsrfToken(session.token, request.headers.get(CSRF_HEADER))) return null;
  return json(403, "Session à actualiser : rechargez la page puis réessayez.", "CSRF_INVALID");
}

/* Autorisation */

export interface AuthorizeTarget {
  /** Action consignée en cas de refus, par exemple « convention.read ». */
  action: string;
  resourceType: string;
  resourceId?: string | null;
}

export type Authorized = { actor: Actor; denied?: undefined } | { actor?: undefined; denied: NextResponse };

/**
 * À appeler en tête de chaque route : vérifie la protection CSRF, résout la session et contrôle la
 * permission demandée. Tout refus est consigné au journal d'audit.
 */
export async function authorize(request: Request, permission: Permission, target: AuthorizeTarget): Promise<Authorized> {
  const session = await getSession();
  const csrf = csrfRefusal(request, session);
  if (csrf) {
    await deny(request, session.actor, { ...target, detail: { motif: "csrf" } });
    return { denied: csrf };
  }
  const { actor } = session;
  if (!can(actor, permission)) {
    const adminOnly = PERMISSIONS[permission].length === 1;
    return { denied: await deny(request, actor, target, adminOnly ? ADMIN_ONLY_MESSAGE : undefined) };
  }
  return { actor };
}

/**
 * Garde d'une page : même contrôle que `authorize`, pour un rendu côté serveur. La page affiche
 * son contenu si `granted` est vrai, un panneau « Accès réservé » sinon ; le refus est consigné.
 */
export async function authorizePage(permission: Permission, target: AuthorizeTarget): Promise<{ actor: Actor; granted: boolean }> {
  const actor = await getActor();
  const granted = can(actor, permission);
  if (!granted) await recordDenial({ headers: await headers() }, actor, target);
  return { actor, granted };
}

/** Consigne le refus d'une fiche hors du périmètre du compte (page d'un événement ou d'une communauté). */
export async function recordPageDenial(actor: Actor, target: AuthorizeTarget): Promise<void> {
  await recordDenial({ headers: await headers() }, actor, target);
}
