import { authorize } from "@/lib/auth";
import { fail, ok } from "@/lib/api";
import { extractFileText, FileTextError, MAX_UPLOAD_BYTES } from "@/lib/file-text";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/** Reçoit un fichier (multipart, champ « fichier ») et renvoie son texte, sans rien enregistrer ni rien transmettre à un service tiers. */
export async function POST(request: Request) {
  const auth = await authorize(request, "ai:extract", { action: "document.extract-text", resourceType: "document" });
  if (auth.denied) return auth.denied;
  const limited = await rateLimit(request, "extract");
  if (limited) return limited;
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_UPLOAD_BYTES + 64 * 1024) return fail(413, "Fichier trop volumineux : 4 Mo au maximum.");
  let file: File | null = null;
  try {
    const form = await request.formData();
    const value = form.get("fichier");
    file = value instanceof File ? value : null;
  } catch {
    return fail(400, "Envoi du fichier illisible. Réessayez.");
  }
  if (!file) return fail(400, "Choisissez un fichier à déposer.");
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await extractFileText(file.name, bytes);
    return ok({ ...result, fileName: file.name, chars: result.text.length });
  } catch (error) {
    if (error instanceof FileTextError) return fail(error.message.startsWith("Fichier trop") ? 413 : 422, error.message);
    console.error(error);
    return fail(500, "Lecture du fichier impossible. Réessayez.");
  }
}
