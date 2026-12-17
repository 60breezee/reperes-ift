import "server-only";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { gateway, type LanguageModel } from "ai";

/** Modèle par défaut de la passerelle et d'OpenAI (format « fournisseur/modèle » pour la passerelle). */
export const DEFAULT_MODEL = "openai/gpt-5-mini";
/** Modèle Gemini par défaut : modèle Flash stable, accessible avec une clé gratuite de Google AI Studio, et qui accepte une réflexion minimale. */
export const DEFAULT_GEMINI_MODEL = "gemini-3.6-flash";
/** Modèle xAI (Grok) par défaut : sans phase de raisonnement, donc rapide (grok-3-mini et grok-4.3 raisonnent plusieurs secondes avant de répondre). */
export const DEFAULT_XAI_MODEL = "grok-4.20-0309-non-reasoning";
/** Modèle Groq par défaut. */
export const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";

export const XAI_BASE_URL = "https://api.x.ai/v1";
export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";

/**
 * Jetons ajoutés au plafond de sortie pour Gemini : l'API décompte la réflexion du modèle dans ce plafond,
 * et un modèle dont le niveau le plus bas reste « low » tronquerait sinon sa réponse.
 */
export const GEMINI_OUTPUT_TOKEN_RESERVE = 1024;

export type ModelProvider = "google" | "xai" | "gateway" | "groq" | "openai";

export interface ResolvedModel {
  model: LanguageModel;
  /** Libellé lisible, par exemple « Gemini (gemini-3.6-flash) ». */
  label: string;
  provider: ModelProvider;
  /** Niveau de réflexion demandé à chaque appel. Absent : celui du fournisseur. */
  reasoning?: "minimal";
  /** Jetons ajoutés au plafond de sortie de chaque appel. */
  outputTokenReserve?: number;
}

type Env = Record<string, string | undefined>;

const clean = (v: string | undefined) => (v ?? "").trim();

/**
 * Nom de modèle pour un fournisseur compatible OpenAI : variable dédiée, sinon AI_MODEL
 * (préfixe « fournisseur/ » retiré s'il correspond), sinon le défaut du fournisseur.
 * Un AI_MODEL destiné à un autre fournisseur (ex. « openai/gpt-5-mini ») est ignoré.
 */
export function pickModel(specific: string | undefined, aiModel: string | undefined, provider: ModelProvider, fallback: string): string {
  const own = clean(specific);
  if (own) return own.includes("/") ? own.split("/").slice(1).join("/") : own;
  const shared = clean(aiModel);
  if (shared) {
    if (!shared.includes("/")) return shared;
    const [prefix, ...rest] = shared.split("/");
    if (prefix === provider) return rest.join("/");
    return fallback;
  }
  return fallback;
}

/** Clé de l'API Gemini : GEMINI_API_KEY, ou le nom attendu par défaut par le SDK (GOOGLE_GENERATIVE_AI_API_KEY). */
const geminiKey = (env: Env) => clean(env.GEMINI_API_KEY) || clean(env.GOOGLE_GENERATIVE_AI_API_KEY);

export interface ProviderChoice {
  provider: ModelProvider;
  modelName: string;
  label: string;
}

/**
 * Fournisseur retenu selon les variables d'environnement, sans créer le client.
 * Priorité : GEMINI_API_KEY, puis XAI_API_KEY, puis AI Gateway (clé ou jeton OIDC Vercel), puis GROQ_API_KEY, puis OPENAI_API_KEY.
 */
export function resolveProvider(env: Env = process.env): ProviderChoice | null {
  if (geminiKey(env)) {
    const name = pickModel(env.GEMINI_MODEL, env.AI_MODEL, "google", DEFAULT_GEMINI_MODEL);
    return { provider: "google", modelName: name, label: `Gemini (${name})` };
  }
  if (clean(env.XAI_API_KEY)) {
    const name = pickModel(env.XAI_MODEL, env.AI_MODEL, "xai", DEFAULT_XAI_MODEL);
    return { provider: "xai", modelName: name, label: `xAI (${name})` };
  }
  if (clean(env.AI_GATEWAY_API_KEY) || clean(env.VERCEL_OIDC_TOKEN)) {
    const id = clean(env.AI_MODEL) || DEFAULT_MODEL;
    return { provider: "gateway", modelName: id, label: `AI Gateway (${id})` };
  }
  if (clean(env.GROQ_API_KEY)) {
    const name = pickModel(env.GROQ_MODEL, env.AI_MODEL, "groq", DEFAULT_GROQ_MODEL);
    return { provider: "groq", modelName: name, label: `Groq (${name})` };
  }
  if (clean(env.OPENAI_API_KEY)) {
    const name = pickModel(undefined, env.AI_MODEL, "openai", DEFAULT_MODEL.split("/")[1]);
    return { provider: "openai", modelName: name, label: `OpenAI (${name})` };
  }
  return null;
}

/**
 * Modèle de langage configuré, ou null : les fonctionnalités basculent alors sur le moteur
 * déterministe intégré. Gemini est appelé par son API native, avec la réflexion la plus courte que
 * le modèle accepte : les réponses restent rapides. xAI et Groq sont appelés via leur API compatible
 * OpenAI, sur /chat/completions (méthode .chat), et non via l'API Responses propre à OpenAI.
 */
export function getLanguageModel(): ResolvedModel | null {
  const choice = resolveProvider();
  if (!choice) return null;
  const { provider, modelName, label } = choice;
  switch (provider) {
    case "google":
      return {
        model: createGoogleGenerativeAI({ apiKey: geminiKey(process.env) })(modelName),
        label,
        provider,
        reasoning: "minimal",
        outputTokenReserve: GEMINI_OUTPUT_TOKEN_RESERVE,
      };
    case "xai":
      return { model: createOpenAI({ apiKey: clean(process.env.XAI_API_KEY), baseURL: XAI_BASE_URL, name: "xai" }).chat(modelName), label, provider };
    case "groq":
      return { model: createOpenAI({ apiKey: clean(process.env.GROQ_API_KEY), baseURL: GROQ_BASE_URL, name: "groq" }).chat(modelName), label, provider };
    case "gateway":
      return { model: gateway(modelName), label, provider };
    case "openai":
      return { model: createOpenAI({ apiKey: clean(process.env.OPENAI_API_KEY) })(modelName), label, provider };
  }
}
