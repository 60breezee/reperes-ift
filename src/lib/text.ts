/** Utilitaires de texte (recherche insensible aux accents, identifiants d'URL, montants). */

export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, " ");
}

export function slugify(text: string): string {
  return normalize(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

const STOP_WORDS = new Set(
  "le la les un une des de du d l et ou a au aux en dans pour par sur avec sans ce cet cette ces qui que quoi quel quelle quels quelles est sont il elle on nous vous ils elles se sa son ses leur leurs y ne pas plus moins combien comment quand ou dont tout tous toutes fait faire avons ont ete etre lieu lieux eu eue eues eus avoir avait avaient ont-ils derouler deroule deroules tenu tenue tenus tenir passe passes aura auront sera seront dont voici voila".split(
    " ",
  ),
);

/** Mots significatifs d'une requête, sans accents ni mots vides. */
export function tokenize(text: string): string[] {
  return normalize(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

const fcfa = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
export function formatFcfa(amount: number): string {
  return `${fcfa.format(amount)} FCFA`;
}
export function formatNumber(n: number): string {
  return fcfa.format(n);
}

/** Montants « 1 200 000 FCFA » ou « 450 000 F CFA » → nombre. */
export const FCFA_PATTERN = /(\d{1,3}(?:[\s\u00a0\u202f.]\d{3})+|\d+)\s*(?:F\s?CFA|FCFA|francs CFA)/gi;

export function parseFcfa(text: string): number[] {
  return [...text.matchAll(FCFA_PATTERN)].map((m) => Number(m[1].replace(/[\s\u00a0\u202f.]/g, "")));
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  let end = max - 1;
  const word = /[\p{L}\p{N}]/u;
  // Ne jamais couper au milieu d'un mot.
  if (word.test(text[end] ?? "") && word.test(text[end - 1] ?? "")) {
    while (end > 0 && word.test(text[end - 1])) end--;
  }
  const cut = text.slice(0, end > 0 ? end : max - 1).trimEnd().replace(/[\s,;:—–-]+$/, "");
  return `${cut}…`;
}
