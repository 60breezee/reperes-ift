import { apiFetch } from "./client-api";
import type { AskResult } from "./types";

export type AskAnswer = AskResult & { warning?: string };

/**
 * Pose une question à la Mémoire et reçoit la réponse au fil de l'eau :
 * onText reçoit le texte déjà rédigé, la valeur retournée est la réponse finale (renvois et sources alignés).
 */
/** Délai maximal d'une réponse côté navigateur. */
export const ASK_TIMEOUT_MS = 20_000;
export const ASK_TIMEOUT_MESSAGE = "La réponse tarde. Réessayez dans un instant.";
export const ASK_CANCELLED_MESSAGE = "Question annulée.";

export async function askMemory(question: string, onText: (text: string) => void, signal?: AbortSignal): Promise<AskAnswer> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ASK_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    return await askMemoryInner(question, onText, controller.signal);
  } catch (error) {
    if (controller.signal.aborted) throw new Error(timedOut ? ASK_TIMEOUT_MESSAGE : ASK_CANCELLED_MESSAGE);
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

async function askMemoryInner(question: string, onText: (text: string) => void, signal: AbortSignal): Promise<AskAnswer> {
  const res = await apiFetch("/api/ai/ask", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, stream: true }),
  });
  const fallbackMessage = "Réponse indisponible. Réessayez.";
  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? fallbackMessage);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: AskAnswer | null = null;
  const handle = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line) as { type: string; text?: string; result?: AskAnswer; error?: string };
    if (event.type === "delta" && event.text) onText(event.text);
    else if (event.type === "result" && event.result) result = event.result;
    else if (event.type === "error") throw new Error(event.error ?? fallbackMessage);
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    lines.forEach(handle);
  }
  handle(buffer);
  if (!result) throw new Error(fallbackMessage);
  return result;
}
