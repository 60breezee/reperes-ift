import { fail, handleError, ok } from "@/lib/api";
import { describeNotionError } from "@/lib/notion/client";
import { getActiveNotion } from "@/lib/notion/server";
import { previewNotionImport } from "@/lib/notion/sync";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Fiches de la base Notion et leur situation par rapport aux archives (nouvelle, à mettre à jour, à jour), sans rien écrire. */
export async function GET() {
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
