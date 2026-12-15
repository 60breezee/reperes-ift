import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined) }),
}));

import { ADMIN_COOKIE, checkAccessCode, createAdminToken, requireAdmin, verifyAdminToken } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

beforeEach(() => {
  jar.clear();
  process.env.SESSION_SECRET = "secret-de-test-suffisamment-long-pour-signer";
  process.env.ADMIN_ACCESS_CODE = "REPERES-TEST-2026";
});

describe("jeton administrateur", () => {
  it("accepte un jeton signé et refuse un jeton modifié ou expiré", () => {
    const now = Date.now();
    const token = createAdminToken(now);
    expect(verifyAdminToken(token, now)).toBe(true);
    expect(verifyAdminToken(token.slice(0, -2) + "xx", now)).toBe(false);
    expect(verifyAdminToken(token, now + 13 * 3600_000)).toBe(false);
    expect(verifyAdminToken(undefined, now)).toBe(false);
    expect(verifyAdminToken("v1.abc.def", now)).toBe(false);
  });

  it("compare le code d'accès sans tenir compte des espaces ni de la casse", () => {
    expect(checkAccessCode("reperes-test-2026")).toBe(true);
    expect(checkAccessCode("  REPERES-TEST-2026 ")).toBe(true);
    expect(checkAccessCode("REPERES-TEST-2025")).toBe(false);
    expect(checkAccessCode("")).toBe(false);
    expect(checkAccessCode("REPERES-TEST-2026", "")).toBe(false);
  });
});

describe("routes d'écriture", () => {
  it("refusent toute écriture sans session (401, message en français)", async () => {
    const denied = await requireAdmin();
    expect(denied?.status).toBe(401);
    const body = await denied!.json();
    expect(body.code).toBe("ADMIN_REQUIRED");
    expect(body.error).toMatch(/administrateur/);

    const { POST } = await import("@/app/api/events/route");
    const res = await POST(new Request("http://localhost/api/events", { method: "POST", body: "{}" }));
    expect(res.status).toBe(401);
  });

  it("acceptent une session valide", async () => {
    jar.set(ADMIN_COOKIE, createAdminToken());
    expect(await requireAdmin()).toBeNull();
  });

  it("protègent suppression, import, export et bilan", async () => {
    const del = await import("@/app/api/events/[id]/route");
    const ctx = { params: Promise.resolve({ id: "EVT-2026-0001" }) };
    expect((await del.DELETE(new Request("http://localhost/x", { method: "DELETE" }), ctx)).status).toBe(401);
    const imp = await import("@/app/api/notion/import/route");
    expect((await imp.POST()).status).toBe(401);
    const exp = await import("@/app/api/notion/export/route");
    expect((await exp.POST(new Request("http://localhost/x", { method: "POST", body: "{}" }))).status).toBe(401);
    const bilan = await import("@/app/api/ai/bilan/route");
    expect((await bilan.POST(new Request("http://localhost/x", { method: "POST", body: "{}" }))).status).toBe(401);
    const extract = await import("@/app/api/ai/extract/route");
    expect((await extract.POST(new Request("http://localhost/x", { method: "POST", body: "{}" }))).status).toBe(401);
    const records = await import("@/app/api/notion/records/route");
    expect((await records.GET()).status).toBe(401);
    const notionStatus = await import("@/app/api/notion/status/route");
    expect((await notionStatus.GET(new Request("http://localhost/api/notion/status"))).status).toBe(401);
    expect((await notionStatus.GET(new Request("http://localhost/api/notion/status?check=1"))).status).toBe(401);
  });

  it("autorisent la lecture Notion avec une session", async () => {
    delete process.env.NOTION_API_KEY;
    delete process.env.NOTION_EVENTS_DB_ID;
    delete process.env.NOTION_EVENTS_DATA_SOURCE_ID;
    jar.set(ADMIN_COOKIE, createAdminToken());
    const notionStatus = await import("@/app/api/notion/status/route");
    const plain = await notionStatus.GET(new Request("http://localhost/api/notion/status"));
    expect(plain.status).toBe(200);
    const checked = await notionStatus.GET(new Request("http://localhost/api/notion/status?check=1"));
    expect(checked.status).toBe(200);
    expect(await checked.json()).toMatchObject({ connected: false, mode: "local" });
    const records = await import("@/app/api/notion/records/route");
    expect((await records.GET()).status).toBe(409);
  });
});

describe("limitation de débit IA", () => {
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
