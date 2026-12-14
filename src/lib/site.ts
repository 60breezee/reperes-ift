/**
 * Origine publique du portail.
 * Une adresse explicite (NEXT_PUBLIC_SITE_URL) prime. Sinon, l'hôte de la requête
 * (aperçu, essai local), puis l'adresse de production.
 */
const DEFAULT_ORIGIN = "https://reperes-ift.vercel.app";

function withProtocol(value: string): string {
  const trimmed = value.trim().replace(/\/$/, "");
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function configuredOrigin(): string | null {
  const explicit = withProtocol(process.env.NEXT_PUBLIC_SITE_URL ?? "");
  if (explicit) return explicit;
  if (process.env.VERCEL_ENV === "production") {
    const production = withProtocol(process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "");
    if (production) return production;
  }
  const vercel = withProtocol(process.env.VERCEL_URL ?? "");
  return vercel || null;
}

function firstHeader(value: string | null | undefined): string {
  return value?.split(",")[0]?.trim() ?? "";
}

/** Origine à utiliser pour les liens absolus (flux, sitemap, métadonnées). */
export function siteOrigin(request?: Request): string {
  if (request) return originFromHeaders((name) => request.headers.get(name));
  return configuredOrigin() ?? DEFAULT_ORIGIN;
}

export function originFromHeaders(get: (name: string) => string | null): string {
  const host = firstHeader(get("x-forwarded-host")) || firstHeader(get("host"));
  if (host) {
    const forwarded = firstHeader(get("x-forwarded-proto"));
    const proto = forwarded || (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return configuredOrigin() ?? DEFAULT_ORIGIN;
}
