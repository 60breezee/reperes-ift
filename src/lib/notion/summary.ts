export type ImportCounts = { created: number; updated: number; unchanged: number; skipped: number };

export const plural = (n: number, one: string, many: string) => n + " " + (n > 1 ? many : one);

/** Résumé en français d'un import terminé. */
export function summarizeImport(o: ImportCounts): string {
  const parts: string[] = [];
  if (o.created) parts.push(plural(o.created, "fiche ajoutée", "fiches ajoutées"));
  if (o.updated) parts.push(plural(o.updated, "mise à jour", "mises à jour"));
  const done = parts.length ? "Import terminé : " + parts.join(", ") : "Rien à importer : toutes les fiches de Notion sont déjà à jour";
  const aside: string[] = [];
  if (o.unchanged && parts.length) aside.push(o.unchanged + " déjà à jour");
  if (o.skipped) aside.push(plural(o.skipped, "ignorée (sans date ou en double)", "ignorées (sans date ou en double)"));
  return done + (aside.length ? " (" + aside.join(", ") + ")" : "") + ".";
}
