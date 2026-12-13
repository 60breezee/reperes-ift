import { requireAdmin } from "@/lib/auth";
import { handleError, ok, readBody, readQuery } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import { conventionFiltersSchema, conventionInputSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const query = readQuery(request.url, conventionFiltersSchema);
    if (query.error) return query.error;
    const repo = await getRepository();
    const conventions = await repo.listConventions(query.data);
    return ok({ conventions, total: conventions.length });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const body = await readBody(request, conventionInputSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const convention = await repo.createConvention(body.data);
    return ok({ convention }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
