import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_ASK_ACCESS, askArchives, generateEventReport } from "@/lib/ai/service";
import { MemoryRepository } from "@/lib/repository/memory";

/**
 * Le branchement Gemini est vérifié jusqu'à la requête HTTP : seul le réseau est remplacé.
 * Ces essais portent sur ce qui part vers l'API (adresse, clé, réglages) et sur la lecture de sa réponse.
 */
type Sent = { url: string; headers: Headers; body: Record<string, unknown> };
let sent: Sent[];
let reply: (url: string) => Response;

const usage = { promptTokenCount: 120, candidatesTokenCount: 40, totalTokenCount: 160 };
const candidate = (text: string) => ({ candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP", index: 0 }], usageMetadata: usage });
const json = (payload: unknown) => new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
const sse = (texts: string[]) =>
  new Response(texts.map((t) => `data: ${JSON.stringify(candidate(t))}\n\n`).join(""), { status: 200, headers: { "Content-Type": "text/event-stream" } });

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
  vi.stubEnv("GEMINI_API_KEY", "cle-gemini-de-test");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    sent.push({ url, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? "{}")) });
    return reply(url);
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
    expect(sent[0].url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:streamGenerateContent?alt=sse");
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
    expect(sent[0].url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent");
    expect(generationConfig(sent[0]).responseMimeType).toBe("application/json");
    expect(generationConfig(sent[0]).thinkingConfig).toEqual({ thinkingLevel: "minimal" });
    expect(generationConfig(sent[0]).maxOutputTokens).toBe(2624);
  });

  it("bascule sur le moteur intégré, avec un avertissement, si Gemini refuse la clé", async () => {
    reply = () =>
      new Response(JSON.stringify({ error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    const repo = await new MemoryRepository({ now: () => new Date("2026-12-13T10:00:00.000Z") }).init();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await askArchives(repo, "Quelles communautés sont partenaires de l'IFT ?", ADMIN_ASK_ACCESS);

    expect(result.engine).toBe("modele");
    expect(result.warning).toMatch(/Service de génération indisponible/);
    expect(result.answer.length).toBeGreaterThan(20);
    expect(sent).toHaveLength(1);
    errors.mockRestore();
  });
});
