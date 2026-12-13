import { describe, expect, it } from "vitest";
import { cleanExtractedText, extractFileText, FileTextError, MAX_UPLOAD_BYTES } from "@/lib/file-text";

/** PDF minimal valide (une page, une ligne de texte), avec table xref calculée. */
function tinyPdf(line: string): Uint8Array {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    "", // contenu, rempli plus bas
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const stream = `BT /F1 12 Tf 72 720 Td (${line}) Tj ET`;
  objects[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}

const enc = (s: string) => new TextEncoder().encode(s);

describe("dépôt de fichier : extraction du texte côté serveur", () => {
  it("lit un fichier texte", async () => {
    const r = await extractFileText("compte-rendu.txt", enc("Compte rendu de l'atelier IA générative du 28 novembre 2026 à la Médiathèque."));
    expect(r.kind).toBe("texte");
    expect(r.text).toContain("Médiathèque");
  });

  it("lit un PDF", async () => {
    const r = await extractFileText("bilan.pdf", tinyPdf("Compte rendu du TECH MEET UP Innover avec l IA, 19 decembre 2026, Lome."));
    expect(r.kind).toBe("pdf");
    expect(r.text).toContain("TECH MEET UP");
  });

  it("refuse un format non pris en charge, un fichier vide ou trop volumineux", async () => {
    await expect(extractFileText("image.png", enc("x".repeat(100)))).rejects.toBeInstanceOf(FileTextError);
    await expect(extractFileText("vide.txt", new Uint8Array())).rejects.toThrow(/vide/);
    await expect(extractFileText("gros.txt", new Uint8Array(MAX_UPLOAD_BYTES + 1))).rejects.toThrow(/4 Mo/);
    await expect(extractFileText("court.txt", enc("Trop court."))).rejects.toThrow(/40 caractères/);
  });

  it("nettoie les espaces et lignes vides", () => {
    expect(cleanExtractedText("a  b \r\n\n\n\nc\u0007")).toBe("a b\n\nc");
  });
});
