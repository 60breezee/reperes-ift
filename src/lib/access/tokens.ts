import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Jetons de session et jetons CSRF.
 * Le jeton de session est opaque et aléatoire ; la base ne conserve que son empreinte SHA-256 :
 * une fuite de la table des sessions ne permet pas de reprendre une session.
 */
export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sessionIdOf(token: string): string {
  return createHash("sha256").update(`session:${token}`).digest("hex");
}

/** Jeton CSRF lié à la session : dérivé du jeton de session, il n'a besoin d'aucun stockage. */
export function csrfTokenFor(sessionToken: string): string {
  return createHmac("sha256", sessionToken).update("reperes-csrf-v1").digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

export function verifyCsrfToken(sessionToken: string, given: string | null | undefined): boolean {
  return Boolean(given) && safeEqual(csrfTokenFor(sessionToken), given as string);
}

/** Clé de suivi des tentatives de connexion : l'adresse e-mail n'est pas conservée en clair. */
export function loginAttemptKey(email: string): string {
  return createHash("sha256").update(`login:${email.trim().toLowerCase()}`).digest("hex");
}

export function newId(prefix: string): string {
  return `${prefix}-${randomBytes(9).toString("base64url")}`;
}
