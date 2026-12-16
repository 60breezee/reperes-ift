import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", async () => (await import("./helpers/session")).nextHeadersMock);

import { PUBLIC_ACTOR, type Actor } from "@/lib/access/roles";
import { csrfTokenFor } from "@/lib/access/tokens";
import { authorize, csrfRefusal, getActor, getSessionInfo, refusal, sameOrigin, sessionCookieOptions } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { actAs, createAccount, request, resetWorld, type World } from "./helpers/session";

let world: World;

beforeEach(async () => {
  world = await resetWorld({ seed: "portail" });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("cookie de session", () => {
  it("est HttpOnly, SameSite=Lax, limité à 12 heures et Secure en production", () => {
    expect(sessionCookieOptions()).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 12 * 3600, secure: false });
    vi.stubEnv("NODE_ENV", "production");
    expect(sessionCookieOptions().secure).toBe(true);
  });
});

describe("identité de la requête", () => {
  it("est PUBLIC sans cookie, avec un cookie inventé ou un ancien jeton signé", async () => {
    actAs(null);
    expect(await getActor()).toEqual(PUBLIC_ACTOR);
    for (const token of ["jeton-invente", "v1.1765500000000.signature", ""]) {
      actAs({ id: "x", email: "x", password: "x", token, csrf: "x" });
      expect((await getActor()).role).toBe("PUBLIC");
      expect(await getSessionInfo()).toEqual({ user: null, pending: null, csrfToken: null });
    }
  });

  it("porte le rôle et les communautés du compte, relus à chaque requête", async () => {
    const manager = await createAccount(world, "COMMUNITY_MANAGER", ["com-lpt"]);
    actAs(manager);
    expect(await getActor()).toMatchObject({ role: "COMMUNITY_MANAGER", userId: manager.id, communityIds: ["com-lpt"], pending: null });
    expect(await getSessionInfo()).toMatchObject({ user: { id: manager.id, role: "COMMUNITY_MANAGER", communityIds: ["com-lpt"] }, csrfToken: manager.csrf });
    const admin = await createAccount(world, "ADMIN_IFT");
    await world.access.updateUser(manager.id, { active: false }, admin.id);
    actAs(manager);
    expect((await getActor()).role).toBe("PUBLIC");
  });
});

describe("réponses de refus", () => {
  const actor = (extra: Partial<Actor>): Actor => ({ ...PUBLIC_ACTOR, ...extra });

  it("distingue visiteur (401), compte hors périmètre (403) et compte à activer", async () => {
    const anonymous = refusal(PUBLIC_ACTOR);
    expect(anonymous.status).toBe(401);
    expect(anonymous.headers.get("Cache-Control")).toBe("no-store");
    expect(await anonymous.json()).toEqual({ error: expect.stringMatching(/Connectez-vous/), code: "AUTH_REQUIRED" });
    const forbidden = refusal(actor({ role: "COMMUNITY_MANAGER", accountRole: "COMMUNITY_MANAGER", userId: "USR-1" }));
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).code).toBe("FORBIDDEN");
    expect((await refusal(actor({ userId: "USR-1", accountRole: "ADMIN_IFT", pending: "consent" })).json()).code).toBe("CONSENT_REQUIRED");
    expect((await refusal(actor({ userId: "USR-1", accountRole: "ADMIN_IFT", pending: "password" })).json()).code).toBe("PASSWORD_CHANGE_REQUIRED");
  });
});

describe("protection CSRF", () => {
  const post = (headers: Record<string, string> = {}) => new Request("https://reperes.example/api/events", { method: "POST", headers });

  it("reconnaît l'origine du portail et refuse les autres", () => {
    expect(sameOrigin(post())).toBe(true);
    expect(sameOrigin(post({ Origin: "https://reperes.example" }))).toBe(true);
    expect(sameOrigin(post({ Origin: "https://reperes.example", "Sec-Fetch-Site": "same-origin" }))).toBe(true);
    expect(sameOrigin(post({ Origin: "https://public.example", "X-Forwarded-Host": "public.example" }))).toBe(true);
    expect(sameOrigin(post({ Origin: "https://attaquant.example" }))).toBe(false);
    expect(sameOrigin(post({ Origin: "null" }))).toBe(false);
    expect(sameOrigin(post({ "Sec-Fetch-Site": "cross-site" }))).toBe(false);
    expect(sameOrigin(post({ "Sec-Fetch-Site": "same-site" }))).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://portail.example");
    expect(sameOrigin(post({ Origin: "https://portail.example" }))).toBe(true);
  });

  it("exige le jeton lié à la session pour toute écriture authentifiée, jamais pour une lecture", async () => {
    const admin = await createAccount(world, "ADMIN_IFT");
    actAs(admin);
    const session = { token: admin.token, actor: await getActor() };
    expect(csrfRefusal(new Request("https://reperes.example/api/events"), session)).toBeNull();
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(csrfRefusal(new Request("https://reperes.example/x", { method }), session)?.status).toBe(403);
      expect(csrfRefusal(new Request("https://reperes.example/x", { method, headers: { "X-CSRF-Token": csrfTokenFor("autre-session") } }), session)?.status).toBe(403);
      expect(csrfRefusal(new Request("https://reperes.example/x", { method, headers: { "X-CSRF-Token": admin.csrf } }), session)).toBeNull();
    }
    // Sans session, il n'y a rien à détourner : la permission décide.
    expect(csrfRefusal(post(), { token: undefined, actor: PUBLIC_ACTOR })).toBeNull();
  });
});

describe("garde des routes", () => {
  it("refuse sans session toute écriture et toute lecture réservée (401, message en français)", async () => {
    actAs(null);
    const denied = await authorize(request("/api/events", { method: "POST", body: {} }), "events:create", { action: "event.create", resourceType: "event" });
    expect(denied.denied?.status).toBe(401);
    expect(await denied.denied!.json()).toEqual({ error: expect.stringMatching(/Connectez-vous/), code: "AUTH_REQUIRED" });

    const ctx = { params: Promise.resolve({ id: "EVT-2026-0001" }) };
    const calls: Promise<Response>[] = [
      (await import("@/app/api/events/route")).POST(request("/api/events", { method: "POST", body: {} })),
      (await import("@/app/api/events/[id]/route")).DELETE(request("/api/events/EVT-2026-0001", { method: "DELETE" }), ctx),
      (await import("@/app/api/events/[id]/route")).PATCH(request("/api/events/EVT-2026-0001", { method: "PATCH", body: {} }), ctx),
      (await import("@/app/api/notion/import/route")).POST(request("/api/notion/import", { method: "POST" })),
      (await import("@/app/api/notion/export/route")).POST(request("/api/notion/export", { method: "POST", body: {} })),
      (await import("@/app/api/ai/bilan/route")).POST(request("/api/ai/bilan", { method: "POST", body: {} })),
      (await import("@/app/api/ai/extract/route")).POST(request("/api/ai/extract", { method: "POST", body: {} })),
      (await import("@/app/api/notion/records/route")).GET(request("/api/notion/records")),
      (await import("@/app/api/notion/status/route")).GET(request("/api/notion/status")),
      (await import("@/app/api/notion/status/route")).GET(request("/api/notion/status?check=1")),
    ];
    for (const res of await Promise.all(calls)) expect(res.status).toBe(401);
  });

  it("autorise la lecture Notion avec une session ADMIN_IFT", async () => {
    delete process.env.NOTION_API_KEY;
    delete process.env.NOTION_EVENTS_DB_ID;
    delete process.env.NOTION_EVENTS_DATA_SOURCE_ID;
    const admin = await createAccount(world, "ADMIN_IFT");
    actAs(admin);
    const notionStatus = await import("@/app/api/notion/status/route");
    expect((await notionStatus.GET(request("/api/notion/status"))).status).toBe(200);
    const checked = await notionStatus.GET(request("/api/notion/status?check=1"));
    expect(checked.status).toBe(200);
    expect(await checked.json()).toMatchObject({ connected: false, mode: "local" });
    const records = await import("@/app/api/notion/records/route");
    expect((await records.GET(request("/api/notion/records"))).status).toBe(409);
  });
});

describe("limitation de débit", () => {
  it("renvoie 429 avec Retry-After au-delà du quota par minute", async () => {
    const now = Date.now();
    const req = () => new Request("http://localhost/api/ai/ask", { headers: { "x-forwarded-for": "203.0.113.7" } });
    for (let i = 0; i < 20; i++) expect(await rateLimit(req(), "ask", now)).toBeNull();
    const limited = await rateLimit(req(), "ask", now);
    expect(limited?.status).toBe(429);
    expect(limited?.headers.get("Retry-After")).toBeTruthy();
    expect((await limited!.json()).error).toMatch(/minute|patientez|Trop/i);
  });
});
