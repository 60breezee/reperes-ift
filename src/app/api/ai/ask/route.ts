import { rateLimit } from "@/lib/rate-limit";
import { handleError, ok, readBody } from "@/lib/api";
import { askArchives, askArchivesStream } from "@/lib/ai/service";
import { getRepository } from "@/lib/repository";
import { askRequestSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const limited = await rateLimit(request, "ask");
  if (limited) return limited;
  const body = await readBody(request, askRequestSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    if (!body.data.stream) return ok(await askArchives(repo, body.data.question));

    // Lignes JSON : { type: "delta", text } au fil de la rédaction, puis { type: "result", result }.
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const event of askArchivesStream(repo, body.data.question)) {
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
