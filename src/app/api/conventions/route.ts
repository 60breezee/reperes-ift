import { audit, authorize } from "@/lib/auth";
import { handleError, ok, readBody, readQuery } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import { conventionFiltersSchema, conventionInputSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** Conventions : lecture comme écriture réservées à ADMIN_IFT, chaque consultation est consignée. */
export async function GET(request: Request) {
  const target = { action: "convention.list", resourceType: "convention" };
  const auth = await authorize(request, "conventions:read", target);
  if (auth.denied) return auth.denied;
  try {
    const query = readQuery(request.url, conventionFiltersSchema);
    if (query.error) return query.error;
    const repo = await getRepository();
    const conventions = await repo.listConventions(query.data);
    await audit(auth.actor, { ...target, detail: { total: conventions.length } });
    return ok({ conventions, total: conventions.length }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  const target = { action: "convention.create", resourceType: "convention" };
  const auth = await authorize(request, "conventions:write", target);
  if (auth.denied) return auth.denied;
  const body = await readBody(request, conventionInputSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const convention = await repo.createConvention(body.data);
    await audit(auth.actor, { ...target, resourceId: convention.id });
    return ok({ convention }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
