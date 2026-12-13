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
/** Montant neutre : « 1 200 000 francs » (aucune devise abrégée affichée). */
export function formatAmount(amount: number): string {
  return `${fcfa.format(amount)} francs`;
}
export function formatNumber(n: number): string {
  return fcfa.format(n);
}

/** Devise abrégée remplacée par « francs » dans tout texte affiché (documents déposés, réponses générées). */
const CURRENCY_ABBR = /\bF\.?\s?CFA\b|\bfrancs\s+CFA\b|\bXOF\b/gi;
export function neutralCurrency(text: string): string {
  return text.replace(CURRENCY_ABBR, "francs");
}

/** Applique neutralCurrency à toutes les chaînes d'une structure (bilan, extraction). */
export function neutralizeDeep<T>(value: T): T {
  if (typeof value === "string") return neutralCurrency(value) as T;
  if (Array.isArray(value)) return value.map((v) => neutralizeDeep(v)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, neutralizeDeep(v)])) as T;
  return value;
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
