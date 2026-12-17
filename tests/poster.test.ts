import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", async () => (await import("./helpers/session")).nextHeadersMock);

import * as posterRoute from "@/app/affiches/[id]/route";
import * as events from "@/app/api/events/route";
import * as event from "@/app/api/events/[id]/route";
import { projectEvent } from "@/lib/access/policy";
import { inspectPoster, POSTER_DIMENSION_ERROR, POSTER_FORMAT_ERROR, POSTER_ID_PATTERN, POSTER_MAX_BYTES, POSTER_SIZE_ERROR, readImageInfo } from "@/lib/poster";
import { readPosterChange } from "@/lib/poster-store";
import { MemoryFileStore, PostgresFileStore, type FileSql, type FileStore } from "@/lib/repository/files";
import { eventSchema } from "@/lib/schemas";
import type { Event } from "@/lib/types";
import { toEventView } from "@/lib/views";
import { base64, jpegHeader, pngBytes, webpHeader } from "./helpers/images";
import { actAs, auditTrail, createAccount, params, request, resetWorld, type Account, type World } from "./helpers/session";

const db = new PGlite();
const sql: FileSql = (strings, ...values) =>
  db.query(strings.reduce((text, part, i) => text + part + (i < values.length ? `$${i + 1}` : ""), ""), values).then((r) => r.rows);

afterAll(() => db.close());

describe("lecture d'une image", () => {
  it("reconnaît le format et les dimensions d'un PNG, d'un JPEG et des trois variantes du WebP", () => {
    expect(readImageInfo(pngBytes(12, 18))).toEqual({ type: "image/png", width: 12, height: 18 });
    expect(readImageInfo(jpegHeader(1600, 900))).toEqual({ type: "image/jpeg", width: 1600, height: 900 });
    expect(readImageInfo(webpHeader.extended(1200, 1600))).toEqual({ type: "image/webp", width: 1200, height: 1600 });
    expect(readImageInfo(webpHeader.lossy(640, 480))).toEqual({ type: "image/webp", width: 640, height: 480 });
    expect(readImageInfo(webpHeader.lossless(300, 420))).toEqual({ type: "image/webp", width: 300, height: 420 });
  });

  it("écarte ce qui n'est pas une image de ces formats, quel que soit le nom annoncé", () => {
    const text = (value: string) => new TextEncoder().encode(value);
    expect(readImageInfo(text("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))).toBeNull();
    expect(readImageInfo(text("GIF89a suite du fichier, assez longue pour dépasser les en-têtes"))).toBeNull();
    expect(readImageInfo(text("<!doctype html><html><body>page</body></html>"))).toBeNull();
    expect(readImageInfo(new Uint8Array())).toBeNull();
    expect(readImageInfo(pngBytes(4, 4).subarray(0, 12))).toBeNull();
  });

  it("borne le poids et les dimensions d'une affiche", () => {
    expect(inspectPoster(pngBytes(8, 8))).toMatchObject({ type: "image/png" });
    expect(() => inspectPoster(new TextEncoder().encode("pas une image"))).toThrow(POSTER_FORMAT_ERROR);
    expect(() => inspectPoster(jpegHeader(5000, 300))).toThrow(POSTER_DIMENSION_ERROR);
    const heavy = new Uint8Array(POSTER_MAX_BYTES + 1);
    heavy.set(pngBytes(8, 8));
    expect(() => inspectPoster(heavy)).toThrow(POSTER_SIZE_ERROR);
  });

  it("ne lit dans une requête qu'un envoi d'image ou un retrait, jamais un objet affiche fourni", () => {
    expect(readPosterChange({ title: "Sans affiche" })).toEqual({ kind: "none" });
    expect(readPosterChange({ poster: { id: "aff-00000000000000000000000000000000", width: 1, height: 1 } })).toEqual({ kind: "none" });
    expect(readPosterChange({ poster: null })).toEqual({ kind: "remove" });
    expect(readPosterChange({ posterUpload: "QUJD", poster: null })).toEqual({ kind: "upload", data: "QUJD" });
    expect(() => readPosterChange({ posterUpload: { data: "QUJD" } })).toThrow(POSTER_FORMAT_ERROR);
  });
});

const stores: [string, () => Promise<FileStore> | FileStore][] = [
  ["mémoire", () => new MemoryFileStore()],
  ["répertoire local", () => new MemoryFileStore(mkdtempSync(join(tmpdir(), "reperes-fichiers-"))).init()],
  ["Postgres", () => new PostgresFileStore(sql, `test-${Math.random().toString(36).slice(2, 10)}`)],
];

describe.each(stores)("dépôt de fichiers — %s", (_name, create) => {
  it("enregistre, relit à l'identique, remplace et supprime un fichier", async () => {
    const store = await create();
    const bytes = pngBytes(40, 60);
    expect(await store.get("aff-absent")).toBeNull();
    await store.put({ id: "aff-1", contentType: "image/png", bytes });
    const read = await store.get("aff-1");
    expect(read?.contentType).toBe("image/png");
    expect(Buffer.from(read!.bytes).equals(Buffer.from(bytes))).toBe(true);
    await store.put({ id: "aff-1", contentType: "image/webp", bytes: webpHeader.lossy(10, 10) });
    expect((await store.get("aff-1"))?.contentType).toBe("image/webp");
    await store.delete("aff-1");
    await store.delete("aff-1");
    expect(await store.get("aff-1")).toBeNull();
  });
});

describe("dépôt de fichiers — particularités", () => {
  it("retrouve dans le répertoire local un fichier écrit par une autre instance", async () => {
    const directory = mkdtempSync(join(tmpdir(), "reperes-fichiers-"));
    await (await new MemoryFileStore(directory).init()).put({ id: "aff-2", contentType: "image/jpeg", bytes: jpegHeader(20, 30) });
    const reopened = await new MemoryFileStore(directory).init();
    expect((await reopened.get("aff-2"))?.contentType).toBe("image/jpeg");
  });

  it("sépare les espaces de noms sur Postgres", async () => {
    const a = new PostgresFileStore(sql, "espace-a");
    const b = new PostgresFileStore(sql, "espace-b");
    await a.put({ id: "aff-3", contentType: "image/png", bytes: pngBytes(2, 2) });
    expect(await b.get("aff-3")).toBeNull();
    expect(await a.get("aff-3")).not.toBeNull();
  });
});

describe("affiche d'un événement — fiche et vue", () => {
  const poster = { id: "aff-0123456789abcdef0123456789abcdef", width: 1200, height: 1600 };
  const base: Event = {
    id: "EVT-2027-0001",
    slug: "atelier-affiche",
    title: "Atelier affiche",
    category: "numerique",
    startDate: "2027-01-10",
    endDate: "2027-01-10",
    space: "salle-conference",
    venue: "",
    status: "confirme",
    summary: "",
    notes: "Note interne",
    report: null,
    communityIds: [],
    notionPageId: null,
    syncedAt: null,
  };

  it("valide l'identifiant et les dimensions enregistrés", () => {
    expect(eventSchema.safeParse({ ...base, poster }).success).toBe(true);
    expect(eventSchema.safeParse({ ...base, poster: null }).success).toBe(true);
    expect(eventSchema.safeParse({ ...base, poster: { ...poster, id: "../../etc/passwd" } }).success).toBe(false);
    expect(eventSchema.safeParse({ ...base, poster: { ...poster, width: 0 } }).success).toBe(false);
  });

  it("transmet l'affiche au public et l'emploie comme visuel de la fiche", () => {
    expect(projectEvent({ ...base, poster }, "public").poster).toEqual(poster);
    expect(projectEvent(base, "public").poster).toBeNull();
    const view = toEventView({ ...base, poster }, [], []);
    expect(view.image).toEqual({ src: `/affiches/${poster.id}`, alt: "Affiche de l'événement Atelier affiche", credit: "" });
    expect(view.poster).toEqual({ src: `/affiches/${poster.id}`, width: 1200, height: 1600 });
    const plain = toEventView(base, [], []);
    expect(plain.poster).toBeNull();
    expect(plain.image.src).toMatch(/^\/images\//);
  });
});

describe("affiche d'un événement — routes", () => {
  const NOW = () => new Date("2026-12-16T09:00:00.000Z");
  const DRAFT = { title: "Atelier avec affiche", category: "numerique", startDate: "2027-02-06", endDate: "2027-02-06", space: "salle-conference", venue: "", summary: "", notes: "", communityIds: ["com-lpt"] };
  let world: World;
  let admin: Account;
  let manager: Account;

  type Init = Parameters<typeof request>[1];
  const as = (account: Account | null, path: string, init?: Init) => {
    actAs(account);
    return request(path, init, account);
  };
  const id = (value: string) => params({ id: value });
  const servePoster = (posterId: string) => posterRoute.GET(as(null, `/affiches/${posterId}`), id(posterId));
  type Saved = { id: string; poster?: { id: string; width: number; height: number } | null };
  const eventOf = async (response: Response) => (await response.json()).event as Saved;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW() });
    process.env.REPERES_RATE_LIMIT = "off";
    process.env.REPERES_FILES_DIR = ":memory:";
    (globalThis as unknown as { __reperesFileStore?: unknown }).__reperesFileStore = undefined;
    world = await resetWorld({ now: NOW });
    admin = await createAccount(world, "ADMIN_IFT");
    manager = await createAccount(world, "COMMUNITY_MANAGER", ["com-lpt"]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("enregistre l'affiche avec la fiche, la sert au public et la consigne au journal", async () => {
    const image = pngBytes(300, 420);
    const created = await events.POST(as(admin, "/api/events", { method: "POST", body: { ...DRAFT, status: "confirme", posterUpload: base64(image) } }));
    expect(created.status).toBe(201);
    const made = await eventOf(created);
    expect(made.poster).toMatchObject({ width: 300, height: 420 });
    expect(made.poster!.id).toMatch(POSTER_ID_PATTERN);

    const served = await servePoster(made.poster!.id);
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/png");
    expect(served.headers.get("cache-control")).toContain("immutable");
    expect(Buffer.from(await served.arrayBuffer()).equals(Buffer.from(image))).toBe(true);

    const seen = await eventOf(await event.GET(as(null, `/api/events/${made.id}`), id(made.id)));
    expect(seen.poster).toEqual(made.poster);
    expect((await auditTrail(world, { action: "event.create" }))[0]?.detail).toMatchObject({ affiche: "ajoutée" });
  });

  it("remplace puis retire l'affiche, en supprimant chaque fois l'ancien fichier", async () => {
    const made = await eventOf(await events.POST(as(admin, "/api/events", { method: "POST", body: { ...DRAFT, status: "confirme", posterUpload: base64(pngBytes(100, 100)) } })));
    const first = made.poster!.id;

    const replaced = await eventOf(await event.PATCH(as(admin, `/api/events/${made.id}`, { method: "PATCH", body: { posterUpload: base64(webpHeader.extended(800, 1100)) } }), id(made.id)));
    expect(replaced.poster).toMatchObject({ width: 800, height: 1100 });
    expect(replaced.poster!.id).not.toBe(first);
    expect((await servePoster(first)).status).toBe(404);
    expect((await servePoster(replaced.poster!.id)).headers.get("content-type")).toBe("image/webp");

    // Une modification sans rapport laisse l'affiche en place.
    const edited = await eventOf(await event.PATCH(as(admin, `/api/events/${made.id}`, { method: "PATCH", body: { summary: "Programme précisé." } }), id(made.id)));
    expect(edited.poster).toEqual(replaced.poster);

    const removed = await eventOf(await event.PATCH(as(admin, `/api/events/${made.id}`, { method: "PATCH", body: { poster: null } }), id(made.id)));
    expect(removed.poster ?? null).toBeNull();
    expect((await servePoster(replaced.poster!.id)).status).toBe(404);
    const details = (await auditTrail(world, { action: "event.update" })).map((entry) => entry.detail?.affiche).filter(Boolean);
    expect(details.sort()).toEqual(["remplacée", "retirée"]);
  });

  it("refuse un fichier qui n'est pas une image, sans créer de fiche", async () => {
    const before = (await world.repo.listEvents()).length;
    const refused = await events.POST(as(admin, "/api/events", { method: "POST", body: { ...DRAFT, status: "confirme", posterUpload: base64(new TextEncoder().encode("<svg onload='alert(1)'/>")) } }));
    expect(refused.status).toBe(400);
    expect((await refused.json()).error).toBe(POSTER_FORMAT_ERROR);
    expect((await world.repo.listEvents()).length).toBe(before);

    const made = await eventOf(await events.POST(as(admin, "/api/events", { method: "POST", body: { ...DRAFT, status: "confirme" } })));
    const patched = await event.PATCH(as(admin, `/api/events/${made.id}`, { method: "PATCH", body: { posterUpload: "pas du base64 !" } }), id(made.id));
    expect(patched.status).toBe(400);
    expect((await world.repo.getEvent(made.id))?.poster ?? null).toBeNull();
  });

  it("ignore un objet affiche fourni par le client : seul un envoi d'image rattache un fichier", async () => {
    const forged = { id: "aff-ffffffffffffffffffffffffffffffff", width: 10, height: 10 };
    const made = await eventOf(await events.POST(as(admin, "/api/events", { method: "POST", body: { ...DRAFT, status: "confirme", poster: forged } })));
    expect(made.poster ?? null).toBeNull();
    const patched = await eventOf(await event.PATCH(as(admin, `/api/events/${made.id}`, { method: "PATCH", body: { poster: forged } }), id(made.id)));
    expect(patched.poster ?? null).toBeNull();
  });

  it("ne garde aucun fichier quand la fiche est refusée après l'envoi de l'image", async () => {
    const store = await (await import("@/lib/repository/files")).getFileStore();
    const put = vi.spyOn(store, "put");
    const remove = vi.spyOn(store, "delete");
    vi.spyOn(world.repo, "createEvent").mockRejectedValueOnce(new Error("La date de fin doit suivre la date de début."));
    const refused = await events.POST(as(admin, "/api/events", { method: "POST", body: { ...DRAFT, status: "confirme", posterUpload: base64(pngBytes(50, 50)) } }));
    expect(refused.status).toBe(400);
    expect(put).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(put.mock.calls[0][0].id);
  });

  it("laisse un responsable illustrer les événements de sa communauté, pas ceux des autres", async () => {
    const created = await events.POST(as(manager, "/api/events", { method: "POST", body: { ...DRAFT, status: "a-valider", posterUpload: base64(pngBytes(60, 90)) } }));
    expect(created.status).toBe(201);
    const made = await eventOf(created);
    expect(made.poster).toMatchObject({ width: 60, height: 90 });

    const other = await event.PATCH(as(manager, "/api/events/EVT-2026-0102", { method: "PATCH", body: { posterUpload: base64(pngBytes(60, 90)) } }), id("EVT-2026-0102"));
    expect(other.status).toBe(403);
    expect((await world.repo.getEvent("EVT-2026-0102"))?.poster ?? null).toBeNull();

    const visitor = await events.POST(as(null, "/api/events", { method: "POST", body: { ...DRAFT, status: "a-valider", posterUpload: base64(pngBytes(60, 90)) } }));
    expect(visitor.status).toBe(401);
  });

  it("supprime le fichier avec la fiche", async () => {
    const made = await eventOf(await events.POST(as(admin, "/api/events", { method: "POST", body: { ...DRAFT, status: "confirme", posterUpload: base64(pngBytes(70, 70)) } })));
    expect((await servePoster(made.poster!.id)).status).toBe(200);
    expect((await event.DELETE(as(admin, `/api/events/${made.id}`, { method: "DELETE" }), id(made.id))).status).toBe(200);
    expect((await servePoster(made.poster!.id)).status).toBe(404);
  });

  it("répond 404 à une adresse d'affiche inconnue ou mal formée", async () => {
    expect((await servePoster("aff-00000000000000000000000000000000")).status).toBe(404);
    expect((await servePoster("..%2F..%2Fetc%2Fpasswd")).status).toBe(404);
  });
});
