import type { SessionInfo } from "./access/roles";

/**
 * Appels de l'interface vers l'API. Toute requête d'écriture porte le jeton CSRF de la session
 * dans l'en-tête X-CSRF-Token ; le serveur la refuse sinon.
 */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
export const CSRF_HEADER = "X-CSRF-Token";

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  csrfToken = token;
}

/** Relit la session auprès du serveur (jeton CSRF compris). */
export async function fetchSession(): Promise<SessionInfo> {
  const res = await fetch("/api/auth/session", { cache: "no-store" });
  const session = (await res.json()) as SessionInfo;
  csrfToken = session.csrfToken ?? null;
  return session;
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  if (SAFE_METHODS.has((init.method ?? "GET").toUpperCase())) return fetch(input, init);
  const send = () => {
    const headers = new Headers(init.headers);
    if (csrfToken) headers.set(CSRF_HEADER, csrfToken);
    return fetch(input, { ...init, headers });
  };
  const res = await send();
  if (res.status !== 403) return res;
  // Jeton périmé (session rouverte dans un autre onglet) : on le relit une fois, puis on renvoie la requête.
  const body = (await res.clone().json().catch(() => null)) as { code?: string } | null;
  if (body?.code !== "CSRF_INVALID") return res;
  await fetchSession();
  return send();
}
