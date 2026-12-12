import "server-only";
import { createOpenAI } from "@ai-sdk/openai";
import { gateway, type LanguageModel } from "ai";

/** Modèle par défaut, modifiable par la variable AI_MODEL (format « fournisseur/modèle »). */
export const DEFAULT_MODEL = "openai/gpt-5-mini";

export interface ResolvedModel {
  model: LanguageModel;
  label: string;
}

/**
 * Modèle de langage configuré, ou null : les fonctionnalités basculent alors sur le moteur
 * déterministe intégré. Priorité : AI Gateway (clé ou jeton OIDC Vercel), puis clé OpenAI directe.
 */
export function getLanguageModel(): ResolvedModel | null {
  const id = process.env.AI_MODEL || DEFAULT_MODEL;
  if (process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN) {
    return { model: gateway(id), label: id };
  }
  if (process.env.OPENAI_API_KEY) {
    const name = id.includes("/") ? id.split("/").slice(1).join("/") : id;
    return { model: createOpenAI({ apiKey: process.env.OPENAI_API_KEY })(name), label: `openai/${name}` };
  }
  return null;
}
