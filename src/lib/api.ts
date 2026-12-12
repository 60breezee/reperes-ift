import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(status: number, message: string, details?: unknown) {
  return NextResponse.json({ error: message, ...(details ? { details } : {}) }, { status });
}

export const notFound = (what = "Élément") => fail(404, `${what} introuvable.`);

/** Lit et valide un corps JSON. Renvoie soit les données, soit une réponse 400 prête à retourner. */
export async function readBody<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<{ data: z.infer<S>; error?: never } | { data?: never; error: NextResponse }> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return { error: fail(400, "Corps de requête JSON invalide.") };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) return { error: fail(400, firstIssue(parsed.error), z.flattenError(parsed.error)) };
  return { data: parsed.data };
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

export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Données invalides.";
  const path = issue.path.join(".");
  return path ? `${path} : ${issue.message}` : issue.message;
}

/** Convertit une erreur de validation levée par le dépôt en réponse 400. */
export function handleError(error: unknown) {
  if (error instanceof z.ZodError) return fail(400, firstIssue(error));
  if (error instanceof Error && error.message === "NOT_FOUND") return notFound();
  if (error instanceof Error && /date de fin|déjà utilisé|échéance doit|introuvable\./.test(error.message)) return fail(400, error.message);
  console.error(error);
  return fail(500, "Erreur interne. Réessayez dans un instant.");
}
