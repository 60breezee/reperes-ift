import { isAdmin } from "@/lib/access/policy";
import type { Actor } from "@/lib/access/roles";
import { audit, authorize, deny, getScopedData } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { handleError, ok, readBody } from "@/lib/api";
import { askArchives, askArchivesStream, type AskOutcome } from "@/lib/ai/service";
import { askRequestSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TARGET = { action: "ai.ask", resourceType: "ai" };

/** Consigne la question (sans son texte) : toujours pour un compte, et pour tout refus lié à des données réservées. */
async function trace(request: Request, actor: Actor, result: AskOutcome) {
  if (result.restricted) await deny(request, actor, { ...TARGET, detail: { motif: "conventions réservées" } });
  else if (actor.userId) await audit(actor, { ...TARGET, detail: { moteur: result.engine } });
}

/**
 * Recherche sourcée. L'assistant ne lit que les données accessibles au rôle connecté :
 * la lecture passe par le périmètre du demandeur, jamais par le dépôt brut.
 */
export async function POST(request: Request) {
  const auth = await authorize(request, "ai:ask", TARGET);
  if (auth.denied) return auth.denied;
  const { actor } = auth;
  const limited = await rateLimit(request, "ask");
  if (limited) return limited;
  const body = await readBody(request, askRequestSchema);
  if (body.error) return body.error;
  try {
    const data = await getScopedData(actor);
    const access = { conventions: isAdmin(actor) };
    if (!body.data.stream) {
      const result = await askArchives(data, body.data.question, access);
      await trace(request, actor, result);
      return ok(result);
    }

    // Lignes JSON : { type: "delta", text } au fil de la rédaction, puis { type: "result", result }.
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const event of askArchivesStream(data, body.data.question, access)) {
            if (event.type === "result") await trace(request, actor, event.result);
            controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
          }
        } catch (error) {
          console.error(error);
          controller.enqueue(encoder.encode(JSON.stringify({ type: "error", error: "Réponse indisponible. Réessayez." }) + "\n"));
        }
        controller.close();
      },
    });
    return new Response(stream, {
      headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" },
    });
  } catch (error) {
    return handleError(error);
  }
}
