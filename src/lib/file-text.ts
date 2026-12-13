import "server-only";

/** Taille maximale d'un fichier déposé (la plateforme limite le corps d'une requête à 4,5 Mo). */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = [".pdf", ".docx", ".txt", ".md"] as const;
/** Texte conservé au plus (même plafond que l'extraction). */
export const MAX_TEXT_CHARS = 40_000;

export class FileTextError extends Error {}

function extensionOf(name: string): string {
  const m = name.toLowerCase().match(/\.[a-z0-9]+$/);
  return m ? m[0] : "";
}

/** Nettoie le texte extrait : espaces, lignes vides multiples, caractères de contrôle. */
export function cleanExtractedText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/[ \t\u00A0]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** Extrait le texte d'un fichier PDF, Word (.docx) ou texte, côté serveur. */
export async function extractFileText(name: string, bytes: Uint8Array): Promise<{ text: string; truncated: boolean; kind: "pdf" | "docx" | "texte" }> {
  if (bytes.byteLength === 0) throw new FileTextError("Le fichier est vide.");
  if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new FileTextError("Fichier trop volumineux : 4 Mo au maximum.");
  const ext = extensionOf(name);
  let raw: string;
  let kind: "pdf" | "docx" | "texte";
  try {
    if (ext === ".pdf") {
      kind = "pdf";
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      const { text } = await extractText(pdf, { mergePages: true });
      raw = Array.isArray(text) ? text.join("\n\n") : text;
    } else if (ext === ".docx") {
      kind = "docx";
      const mammoth = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      raw = value;
    } else if (ext === ".txt" || ext === ".md") {
      kind = "texte";
      raw = new TextDecoder("utf-8").decode(bytes);
    } else {
      throw new FileTextError("Format non pris en charge : déposez un fichier PDF, Word (.docx) ou texte (.txt, .md).");
    }
  } catch (error) {
    if (error instanceof FileTextError) throw error;
    console.error("Lecture du fichier impossible :", error);
    throw new FileTextError("Le fichier n'a pas pu être lu. Vérifiez qu'il n'est ni protégé par un mot de passe ni endommagé.");
  }
  const text = cleanExtractedText(raw);
  if (text.length < 40) {
    throw new FileTextError(
      kind === "pdf"
        ? "Aucun texte lisible dans ce PDF (document scanné ?). Collez le texte à la main ou déposez la version Word."
        : "Le fichier contient moins de 40 caractères de texte.",
    );
  }
  return { text: text.slice(0, MAX_TEXT_CHARS), truncated: text.length > MAX_TEXT_CHARS, kind };
}
