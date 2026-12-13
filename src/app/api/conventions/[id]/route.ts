import { requireAdmin } from "@/lib/auth";
import { handleError, notFound, ok, readBody } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import { conventionPatchSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const repo = await getRepository();
    const convention = await repo.getConvention(decodeURIComponent(id));
    return convention ? ok({ convention }) : notFound("Convention");
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await params;
  const body = await readBody(request, conventionPatchSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const convention = await repo.updateConvention(decodeURIComponent(id), body.data);
    return convention ? ok({ convention }) : notFound("Convention");
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await params;
  const repo = await getRepository();
  const deleted = await repo.deleteConvention(decodeURIComponent(id));
  return deleted ? ok({ deleted: true }) : notFound("Convention");
}
