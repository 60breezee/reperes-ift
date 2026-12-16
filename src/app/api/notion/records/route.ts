import { fail, handleError, ok } from "@/lib/api";
import { authorize } from "@/lib/auth";
import { describeNotionError } from "@/lib/notion/client";
import { getActiveNotion } from "@/lib/notion/server";
import { previewNotionImport } from "@/lib/notion/sync";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Fiches de la base Notion et leur situation par rapport aux archives (nouvelle, à mettre à jour, à jour), sans rien écrire. Session administrateur requise. */
export async function GET(request: Request) {
  const auth = await authorize(request, "notion:manage", { action: "notion.records", resourceType: "notion" });
  if (auth.denied) return auth.denied;
  try {
    const active = await getActiveNotion();
    if (!active) return fail(409, "Notion n'est pas connecté.");
    try {
      return ok(await previewNotionImport(await getRepository(), active));
    } catch (error) {
      return fail(502, describeNotionError(error));
    }
  } catch (error) {
    return handleError(error);
  }
}
