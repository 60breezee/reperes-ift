import "server-only";
import { NextResponse } from "next/server";

/**
 * Limite de débit des routes de génération et de la connexion (fenêtre fixe d'une minute par adresse IP).
 * En production, le compteur est partagé par toutes les instances via Postgres ;
 * en local, un compteur en mémoire suffit.
 */
const memory = new Map<string, { window: number; count: number }>();

export const AI_LIMITS = { ask: 20, bilan: 6, extract: 8, login: 10 } as const;

export function clientIp(request: { headers: Pick<Headers, "get"> }) {
  const fwd = request.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "local").trim();
}

async function hit(key: string, window: number): Promise<number> {
  const url = process.env.DATABASE_URL;
  if (url && process.env.VERCEL) {
    try {
      const { neon } = await import("@neondatabase/serverless");
      const sql = neon(url);
      await sql`create table if not exists reperes_rate (key text not null, win bigint not null, count int not null default 0, primary key (key, win))`;
      const rows = (await sql`insert into reperes_rate (key, win, count) values (${key}, ${window}, 1)
        on conflict (key, win) do update set count = reperes_rate.count + 1 returning count`) as { count: number }[];
      if (Math.random() < 0.02) await sql`delete from reperes_rate where win < ${window - 60}`;
      return rows[0]?.count ?? 1;
    } catch (error) {
      console.error("Limite de débit : compteur partagé indisponible.", error);
    }
  }
  const entry = memory.get(key);
  if (!entry || entry.window !== window) {
    memory.set(key, { window, count: 1 });
    return 1;
  }
  entry.count += 1;
  return entry.count;
}

/** Renvoie une réponse 429 si la limite est dépassée, sinon null. */
export async function rateLimit(request: Request, bucket: keyof typeof AI_LIMITS, now = Date.now()): Promise<NextResponse | null> {
  if (process.env.REPERES_RATE_LIMIT === "off") return null;
  const window = Math.floor(now / 60_000);
  const count = await hit(`${bucket}:${clientIp(request)}`, window);
  if (count <= AI_LIMITS[bucket]) return null;
  const retry = 60 - Math.floor((now / 1000) % 60);
  return NextResponse.json(
    { error: "Trop de demandes en une minute. Patientez quelques secondes puis réessayez.", code: "RATE_LIMITED" },
    { status: 429, headers: { "Retry-After": String(retry) } },
  );
}
