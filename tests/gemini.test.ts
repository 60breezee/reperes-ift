import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Délais de relance raccourcis pour les essais ; le reste du branchement est le vrai. */
const RETRY = { attempts: 3, firstChunkMs: 150, attemptMs: 150 };
vi.mock("@/lib/ai/model", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/ai/model")>();
  return { ...real, getLanguageModel: () => ({ ...real.getLanguageModel()!, retry: RETRY }) };
});

import { ADMIN_ASK_ACCESS, askArchives, generateEventReport } from "@/lib/ai/service";
import { MemoryRepository } from "@/lib/repository/memory";

/**
 * Le branchement Gemini est vérifié jusqu'à la requête HTTP : seul le réseau est remplacé.
 * Ces essais portent sur ce qui part vers l'API (adresse, clé, réglages) et sur la lecture de sa réponse.
 */
type Sent = { url: string; headers: Headers; body: Record<string, unknown> };
let sent: Sent[];
let reply: (url: string, call: number) => Response | "silence";
/** Réponse différée pour un appel donné ; null : `reply` s'applique. */
let replyLater: (call: number) => Promise<Response> | null;

const usage = { promptTokenCount: 120, candidatesTokenCount: 40, totalTokenCount: 160 };
const candidate = (text: string) => ({ candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP", index: 0 }], usageMetadata: usage });
const json = (payload: unknown) => new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
const sse = (texts: string[]) =>
  new Response(texts.map((t) => `data: ${JSON.stringify(candidate(t))}\n\n`).join(""), { status: 200, headers: { "Content-Type": "text/event-stream" } });

const refused = () =>
  new Response(JSON.stringify({ error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } }), {
    status: 400,
    headers: { "Content-Type": "application/json" },
  });

const REPORT = {
  syntheseExecutive: "La rencontre a réuni le public attendu.",
  chiffresCles: [{ libelle: "Participants", valeur: "120" }],
  pointsForts: ["Salle comble"],
  axesAmelioration: ["Accueil à fluidifier"],
  retombeesPartenaires: ["Visibilité accrue"],
  recommandations: ["Reconduire le format"],
};

beforeEach(() => {
  sent = [];
  replyLater = () => null;
  vi.stubEnv("GEMINI_API_KEY", "cle-gemini-de-test");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    sent.push({ url, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? "{}")) });
    const later = replyLater(sent.length);
    if (later) return later;
    const answer = reply(url, sent.length);
    if (answer !== "silence") return answer;
    // Requête laissée sans réponse, comme le fait Gemini en période de forte demande : elle ne se termine qu'à l'abandon.
    return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const generationConfig = (s: Sent) => s.body.generationConfig as { maxOutputTokens: number; thinkingConfig?: Record<string, unknown>; responseMimeType?: string };

describe("assistant branché sur l'API Gemini", () => {
  it("répond à une question par l'API Gemini, clé en en-tête et réflexion minimale", async () => {
    reply = () => sse(["Sept communautés sont partenaires ", "de l'IFT [1]."]);
    const repo = await new MemoryRepository({ now: () => new Date("2026-12-13T10:00:00.000Z") }).init();

    const result = await askArchives(repo, "Quelles communautés sont partenaires de l'IFT ?", ADMIN_ASK_ACCESS);

    expect(result.warning).toBeUndefined();
    expect(result.engine).toBe("ia");
    expect(result.answer).toBe("Sept communautés sont partenaires de l'IFT [1].");
    expect(result.citations).toHaveLength(1);

    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse");
    expect(sent[0].headers.get("x-goog-api-key")).toBe("cle-gemini-de-test");
    expect(sent[0].url).not.toContain("cle-gemini-de-test");
    expect(generationConfig(sent[0]).thinkingConfig).toEqual({ thinkingLevel: "minimal" });
    // 700 jetons de réponse, plus la réserve laissée à la réflexion du modèle.
    expect(generationConfig(sent[0]).maxOutputTokens).toBe(1724);
    expect(JSON.stringify(sent[0].body)).toContain("Quelles communautés sont partenaires de l'IFT ?");
  });

  it("rédige un bilan structuré à partir de la réponse JSON de Gemini", async () => {
    reply = () => json(candidate(JSON.stringify(REPORT)));
    const repo = await new MemoryRepository({ now: () => new Date("2026-12-13T10:00:00.000Z") }).init();
    const event = (await repo.listEvents())[0];

    const { report, engine, warning } = await generateEventReport(repo, event.id, false);

    expect(warning).toBeUndefined();
    expect(engine).toBe("ia");
    expect(report).toMatchObject({ ...REPORT, source: "ia" });

    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect(generationConfig(sent[0]).responseMimeType).toBe("application/json");
    expect(generationConfig(sent[0]).thinkingConfig).toEqual({ thinkingLevel: "minimal" });
    expect(generationConfig(sent[0]).maxOutputTokens).toBe(2624);
  });

  it("bascule sur le moteur intégré, avec un avertissement, si Gemini refuse la clé", async () => {
    reply = refused;
    const repo = await new MemoryRepository({ now: () => new Date("2026-12-13T10:00:00.000Z") }).init();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await askArchives(repo, "Quelles communautés sont partenaires de l'IFT ?", ADMIN_ASK_ACCESS);

    expect(result.engine).toBe("modele");
    expect(result.warning).toMatch(/Service de génération indisponible/);
    expect(result.answer.length).toBeGreaterThan(20);
    expect(sent).toHaveLength(1);
    errors.mockRestore();
  });

  it("relance une question restée sans réponse, puis répond", async () => {
    reply = (_, call) => (call === 1 ? "silence" : sse(["Sept communautés sont partenaires de l'IFT [1]."]));
    const repo = await new MemoryRepository({ now: () => new Date("2026-12-13T10:00:00.000Z") }).init();

    const result = await askArchives(repo, "Quelles communautés sont partenaires de l'IFT ?", ADMIN_ASK_ACCESS);

    expect(result.warning).toBeUndefined();
    expect(result.engine).toBe("ia");
    expect(result.answer).toBe("Sept communautés sont partenaires de l'IFT [1].");
    expect(sent).toHaveLength(2);
  });

  it("ne livre pas un début de réponse quand Gemini s'interrompt en cours de flux : la question est relancée", async () => {
    const interrupted = () =>
      new Response(
        `data: ${JSON.stringify(candidate("Sept"))}\n\ndata: ${JSON.stringify({ error: { code: 503, message: "This model is currently experiencing high demand.", status: "UNAVAILABLE" } })}\n\n`,
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    reply = (_, call) => (call === 1 ? interrupted() : sse(["Sept communautés sont partenaires de l'IFT [1]."]));
    const repo = await new MemoryRepository({ now: () => new Date("2026-12-13T10:00:00.000Z") }).init();

    const result = await askArchives(repo, "Quelles communautés sont partenaires de l'IFT ?", ADMIN_ASK_ACCESS);

    expect(result.engine).toBe("ia");
    expect(result.answer).toBe("Sept communautés sont partenaires de l'IFT [1].");
    expect(sent).toHaveLength(2);
  });

  it("revient au moteur intégré quand la relance échoue à son tour", async () => {
    reply = (_, call) => (call === 1 ? "silence" : refused());
    const repo = await new MemoryRepository({ now: () => new Date("2026-12-13T10:00:00.000Z") }).init();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await askArchives(repo, "Quelles communautés sont partenaires de l'IFT ?", ADMIN_ASK_ACCESS);

    expect(result.engine).toBe("modele");
    expect(result.warning).toMatch(/Service de génération indisponible/);
    expect(sent).toHaveLength(2);
    errors.mockRestore();
  });

  it("laisse à la dernière tentative le temps de répondre, même tardivement", async () => {
    const late = () => new Promise<Response>((resolve) => setTimeout(() => resolve(sse(["Sept communautés sont partenaires de l'IFT [1]."])), RETRY.firstChunkMs * 3));
    replyLater = (call) => (call === 3 ? late() : null);
    reply = () => "silence";
    const repo = await new MemoryRepository({ now: () => new Date("2026-12-13T10:00:00.000Z") }).init();

    const result = await askArchives(repo, "Quelles communautés sont partenaires de l'IFT ?", ADMIN_ASK_ACCESS);

    expect(result.engine).toBe("ia");
    expect(sent).toHaveLength(3);
  });

  it("relance un bilan resté sans réponse", async () => {
    reply = (_, call) => (call === 1 ? "silence" : json(candidate(JSON.stringify(REPORT))));
    const repo = await new MemoryRepository({ now: () => new Date("2026-12-13T10:00:00.000Z") }).init();
    const event = (await repo.listEvents())[0];

    const { engine, warning } = await generateEventReport(repo, event.id, false);

    expect(warning).toBeUndefined();
    expect(engine).toBe("ia");
    expect(sent).toHaveLength(2);
  });

  it("précise le mois visé quand la question porte sur un mois", async () => {
    reply = () => sse(["Alumni & Cadets le 18 décembre 2026 [1]."]);
    const repo = await new MemoryRepository({ now: () => new Date("2026-12-13T10:00:00.000Z") }).init();

    await askArchives(repo, "Quels événements en décembre 2026 ?", ADMIN_ASK_ACCESS);

    expect(JSON.stringify(sent[0].body.systemInstruction)).toContain("La question porte sur décembre 2026 : ne retiens que les événements dont la date tombe dans ce mois");
  });
});
