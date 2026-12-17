import { POSTER_ID_PATTERN } from "@/lib/poster";
import { getFileStore } from "@/lib/repository/files";

export const dynamic = "force-dynamic";

const missing = () => new Response("Affiche introuvable.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * Image d'une affiche d'événement. L'identifiant est tiré au hasard à chaque envoi et son contenu
 * ne change jamais : la réponse peut être gardée en cache indéfiniment.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!POSTER_ID_PATTERN.test(id)) return missing();
  let file;
  try {
    file = await (await getFileStore()).get(id);
  } catch (error) {
    console.error(error);
    return new Response("Affiche indisponible.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }
  if (!file) return missing();
  return new Response(file.bytes as BodyInit, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.bytes.byteLength),
      "Content-Disposition": "inline",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
