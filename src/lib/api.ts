import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AccessError } from "./access/service";
import { PosterError } from "./poster";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(status: number, message: string, details?: unknown) {
  return NextResponse.json({ error: message, ...(details ? { details } : {}) }, { status });
}

export const notFound = (what = "Élément") => fail(404, `${what} introuvable.`);

type Parsed<S extends z.ZodType> = { data: z.infer<S>; error?: never } | { data?: never; error: NextResponse };

/** Lit un corps JSON sans le valider. */
export async function readJson(request: Request): Promise<{ json: unknown; error?: never } | { json?: never; error: NextResponse }> {
  try {
    return { json: await request.json() };
  } catch {
    return { error: fail(400, "Corps de requête JSON invalide.") };
  }
}

export function parseBody<S extends z.ZodType>(json: unknown, schema: S): Parsed<S> {
  const parsed = schema.safeParse(json);
  if (!parsed.success) return { error: fail(400, firstIssue(parsed.error), z.flattenError(parsed.error)) };
  return { data: parsed.data };
}

/** Lit et valide un corps JSON. Renvoie soit les données, soit une réponse 400 prête à retourner. */
export async function readBody<S extends z.ZodType>(request: Request, schema: S): Promise<Parsed<S>> {
  const raw = await readJson(request);
  if (raw.error) return { error: raw.error };
  return parseBody(raw.json, schema);
}

export function readQuery<S extends z.ZodType>(
  url: string,
  schema: S,
): { data: z.infer<S>; error?: never } | { data?: never; error: NextResponse } {
  const params = Object.fromEntries(new URL(url).searchParams.entries());
  const parsed = schema.safeParse(params);
  if (!parsed.success) return { error: fail(400, firstIssue(parsed.error), z.flattenError(parsed.error)) };
  return { data: parsed.data };
}

const FIELD_LABELS: Record<string, string> = {
  title: "Titre",
  name: "Nom",
  domain: "Type ou secteur",
  startDate: "Date de début",
  endDate: "Date de fin",
  startTime: "Heure de début",
  endTime: "Heure de fin",
  space: "Espace",
  venue: "Précision de lieu",
  category: "Discipline",
  status: "Statut",
  expectedAttendees: "Public attendu",
  actualAttendees: "Participants réels",
  summary: "Résumé",
  impactNote: "Note d'impact jeunesse",
  notes: "Notes",
  description: "Description",
  website: "Site",
  contactEmail: "Adresse e-mail",
  communityId: "Communauté",
  communityIds: "Communautés partenaires",
  signedAt: "Date de signature",
  text: "Texte du document",
  type: "Type de document",
  date: "Date",
  eventId: "Événement",
  question: "Question",
  email: "Adresse e-mail",
  password: "Mot de passe",
  current: "Mot de passe actuel",
  next: "Nouveau mot de passe",
  role: "Rôle",
  justification: "Justification",
  visibility: "Diffusion",
  speakers: "Intervenants",
  practicalInfo: "Informations pratiques",
  infoUrl: "Lien d'information ou d'inscription",
  poster: "Affiche",
  themes: "Thématiques",
  publicEmail: "Adresse de contact publique",
  links: "Réseaux sociaux",
  highlights: "Réalisations et collaborations",
};

/** Message d'erreur lisible : remplace les formulations génériques de validation. */
function humanize(issue: z.core.$ZodIssue): string {
  const i = issue as { code: string; minimum?: number | bigint; maximum?: number | bigint; origin?: string; message: string };
  if (i.code === "too_small" && i.origin === "string") return Number(i.minimum) <= 1 ? "champ obligatoire." : `${i.minimum} caractères minimum.`;
  if (i.code === "too_big" && i.origin === "string") return `${i.maximum} caractères maximum.`;
  if (i.code === "too_small" && i.origin === "number") return `valeur minimale ${i.minimum}.`;
  if (i.code === "invalid_type") return "valeur manquante ou invalide.";
  return i.message.charAt(0).toLowerCase() + i.message.slice(1);
}

export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Données invalides.";
  const field = String(issue.path[0] ?? "");
  const label = FIELD_LABELS[field];
  if (!field) return issue.message;
  // Libellé du champ tel qu'affiché dans les formulaires, jamais le nom technique.
  return `${label ?? "Champ"} : ${humanize(issue)}`;
}

/** Convertit une erreur de validation levée par le dépôt en réponse 400. */
export function handleError(error: unknown) {
  if (error instanceof z.ZodError) return fail(400, firstIssue(error));
  if (error instanceof PosterError) return fail(400, error.message);
  if (error instanceof Error && error.message === "NOT_FOUND") return notFound();
  if (error instanceof AccessError) {
    const status = error.code === "NOT_FOUND" ? 404 : error.code === "EMAIL_TAKEN" || error.code === "LAST_ADMIN" || error.code === "SELF" ? 409 : 400;
    return NextResponse.json({ error: error.message, code: error.code }, { status });
  }
  if (error instanceof Error && /date de fin|heure de fin|déjà utilisé|échéance doit|introuvable\./.test(error.message)) return fail(400, error.message);
  console.error(error);
  return fail(500, "Erreur interne. Réessayez dans un instant.");
}
