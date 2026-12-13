import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

/**
 * Session administrateur : un code d'accès (ADMIN_ACCESS_CODE) échangé contre un cookie
 * HttpOnly signé (HMAC-SHA256 avec SESSION_SECRET). La lecture du portail reste publique ;
 * toute écriture exige cette session.
 */
export const ADMIN_COOKIE = "reperes_admin";
export const ADMIN_SESSION_HOURS = 12;

const globalForKey = globalThis as unknown as { __reperesAdminKey?: Buffer };

function signingKey(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) return createHash("sha256").update("admin:" + secret).digest();
  // Sans secret (développement local) : clé éphémère, la session expire au redémarrage.
  globalForKey.__reperesAdminKey ??= randomBytes(32);
  return globalForKey.__reperesAdminKey;
}

const sign = (payload: string) => createHmac("sha256", signingKey()).update(payload).digest("base64url");

export function createAdminToken(now = Date.now()): string {
  const payload = `v1.${now + ADMIN_SESSION_HOURS * 3600_000}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyAdminToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < now) return false;
  const expected = Buffer.from(sign(`${parts[0]}.${parts[1]}`));
  const given = Buffer.from(parts[2]);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Compare le code saisi au code configuré, en temps constant. */
export function checkAccessCode(input: string, configured = process.env.ADMIN_ACCESS_CODE): boolean {
  if (!configured) return false;
  const norm = (s: string) => createHash("sha256").update(s.trim().toUpperCase().replace(/\s+/g, "")).digest();
  return timingSafeEqual(norm(input), norm(configured));
}

export function adminConfigured() {
  return Boolean(process.env.ADMIN_ACCESS_CODE);
}

export async function isAdmin(): Promise<boolean> {
  const store = await cookies();
  return verifyAdminToken(store.get(ADMIN_COOKIE)?.value);
}

export const ADMIN_REQUIRED_MESSAGE = "Connectez-vous en tant qu'administrateur pour effectuer cette action.";

/** À appeler en tête de chaque route d'écriture : renvoie une réponse 401 si la session manque. */
export async function requireAdmin(): Promise<NextResponse | null> {
  if (await isAdmin()) return null;
  return NextResponse.json({ error: ADMIN_REQUIRED_MESSAGE, code: "ADMIN_REQUIRED" }, { status: 401 });
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: ADMIN_SESSION_HOURS * 3600,
  };
}
