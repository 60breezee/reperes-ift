import { handleError, ok, readBody } from "@/lib/api";
import { askArchives } from "@/lib/ai/service";
import { getRepository } from "@/lib/repository";
import { askRequestSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readBody(request, askRequestSchema);
  if (body.error) return body.error;
  try {
    return ok(await askArchives(await getRepository(), body.data.question));
  } catch (error) {
    return handleError(error);
  }
}
