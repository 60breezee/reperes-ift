import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getLanguageModel, pickModel, resolveProvider } from "@/lib/ai/model";

const KEYS = ["GEMINI_API_KEY", "GEMINI_MODEL", "GOOGLE_GENERATIVE_AI_API_KEY", "XAI_API_KEY", "XAI_MODEL", "GROQ_API_KEY", "GROQ_MODEL", "AI_GATEWAY_API_KEY", "OPENAI_API_KEY", "AI_MODEL", "VERCEL_OIDC_TOKEN"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});

afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe("choix du fournisseur de génération", () => {
  it("bascule sur le moteur intégré sans aucune clé", () => {
    expect(resolveProvider()).toBeNull();
    expect(getLanguageModel()).toBeNull();
  });

  it("utilise Gemini avec gemini-3.5-flash-lite par défaut, réflexion au plus bas", () => {
    process.env.GEMINI_API_KEY = "gemini-test";
    expect(resolveProvider()).toEqual({ provider: "google", modelName: "gemini-3.5-flash-lite", label: "Gemini (gemini-3.5-flash-lite)" });
    const resolved = getLanguageModel();
    expect(resolved).toMatchObject({ provider: "google", label: "Gemini (gemini-3.5-flash-lite)", reasoning: "minimal", outputTokenReserve: 1024, retry: { attempts: 3 } });
    expect((resolved?.model as { modelId?: string }).modelId).toBe("gemini-3.5-flash-lite");
  });

  it("accepte aussi la clé sous le nom GOOGLE_GENERATIVE_AI_API_KEY", () => {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = "gemini-test";
    expect(resolveProvider()?.provider).toBe("google");
  });

  it("respecte GEMINI_MODEL, puis AI_MODEL, pour Gemini", () => {
    process.env.GEMINI_API_KEY = "gemini-test";
    process.env.AI_MODEL = "google/gemini-3.8-flash";
    expect(resolveProvider()?.modelName).toBe("gemini-3.8-flash");
    process.env.AI_MODEL = "openai/gpt-5-mini";
    expect(resolveProvider()?.modelName).toBe("gemini-3.5-flash-lite");
    process.env.GEMINI_MODEL = "gemini-3.6-flash";
    expect(resolveProvider()?.modelName).toBe("gemini-3.6-flash");
  });

  it("place Gemini en tête de priorité, devant xAI", () => {
    process.env.GEMINI_API_KEY = "gemini-test";
    process.env.XAI_API_KEY = "xai-test";
    process.env.AI_GATEWAY_API_KEY = "gw-test";
    expect(resolveProvider()?.provider).toBe("google");
    expect(getLanguageModel()?.provider).toBe("google");
  });

  it("n'ajoute ni réflexion, ni réserve de jetons, ni relance aux autres fournisseurs", () => {
    process.env.XAI_API_KEY = "xai-test";
    const resolved = getLanguageModel();
    expect(resolved?.reasoning).toBeUndefined();
    expect(resolved?.outputTokenReserve).toBeUndefined();
    expect(resolved?.retry).toBeUndefined();
  });

  it("utilise xAI (Grok) avec grok-4.20-0309-non-reasoning par défaut", () => {
    process.env.XAI_API_KEY = "xai-test";
    expect(resolveProvider()).toEqual({ provider: "xai", modelName: "grok-4.20-0309-non-reasoning", label: "xAI (grok-4.20-0309-non-reasoning)" });
    const resolved = getLanguageModel();
    expect(resolved?.provider).toBe("xai");
    expect(resolved?.label).toBe("xAI (grok-4.20-0309-non-reasoning)");
    expect((resolved?.model as { modelId?: string }).modelId).toBe("grok-4.20-0309-non-reasoning");
  });

  it("respecte XAI_MODEL, puis AI_MODEL, pour xAI", () => {
    process.env.XAI_API_KEY = "xai-test";
    process.env.AI_MODEL = "grok-4-fast";
    expect(resolveProvider()?.modelName).toBe("grok-4-fast");
    process.env.AI_MODEL = "xai/grok-4";
    expect(resolveProvider()?.modelName).toBe("grok-4");
    process.env.XAI_MODEL = "grok-3";
    expect(resolveProvider()?.modelName).toBe("grok-3");
  });

  it("ignore un AI_MODEL destiné à un autre fournisseur", () => {
    expect(pickModel(undefined, "openai/gpt-5-mini", "xai", "grok-4.20-0309-non-reasoning")).toBe("grok-4.20-0309-non-reasoning");
    process.env.XAI_API_KEY = "xai-test";
    process.env.AI_MODEL = "openai/gpt-5-mini";
    expect(resolveProvider()?.modelName).toBe("grok-4.20-0309-non-reasoning");
  });

  it("place xAI devant AI Gateway, Groq et OpenAI", () => {
    process.env.XAI_API_KEY = "xai-test";
    process.env.AI_GATEWAY_API_KEY = "gw-test";
    process.env.GROQ_API_KEY = "gsk-test";
    process.env.OPENAI_API_KEY = "sk-test";
    expect(resolveProvider()?.provider).toBe("xai");
  });

  it("utilise AI Gateway avant Groq et OpenAI", () => {
    process.env.AI_GATEWAY_API_KEY = "gw-test";
    process.env.GROQ_API_KEY = "gsk-test";
    process.env.OPENAI_API_KEY = "sk-test";
    expect(resolveProvider()).toMatchObject({ provider: "gateway", modelName: "openai/gpt-5-mini" });
    process.env.AI_MODEL = "anthropic/claude-haiku";
    expect(resolveProvider()?.modelName).toBe("anthropic/claude-haiku");
  });

  it("utilise Groq avant OpenAI, avec llama-3.3-70b-versatile par défaut", () => {
    process.env.GROQ_API_KEY = "gsk-test";
    process.env.OPENAI_API_KEY = "sk-test";
    expect(resolveProvider()).toEqual({ provider: "groq", modelName: "llama-3.3-70b-versatile", label: "Groq (llama-3.3-70b-versatile)" });
    process.env.GROQ_MODEL = "llama-3.1-8b-instant";
    expect(resolveProvider()?.modelName).toBe("llama-3.1-8b-instant");
    expect(getLanguageModel()?.provider).toBe("groq");
  });

  it("utilise OpenAI en dernier recours", () => {
    process.env.OPENAI_API_KEY = "sk-test";
    expect(resolveProvider()).toEqual({ provider: "openai", modelName: "gpt-5-mini", label: "OpenAI (gpt-5-mini)" });
    process.env.AI_MODEL = "openai/gpt-5";
    expect(resolveProvider()?.modelName).toBe("gpt-5");
    expect(getLanguageModel()?.provider).toBe("openai");
  });

  it("considère une clé vide ou blanche comme absente", () => {
    process.env.XAI_API_KEY = "   ";
    process.env.OPENAI_API_KEY = "sk-test";
    expect(resolveProvider()?.provider).toBe("openai");
  });
});
