import { audit, authorize } from "@/lib/auth";
import { handleError, notFound, ok, readBody } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import { conventionPatchSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "convention.read", resourceType: "convention", resourceId: id };
  const auth = await authorize(request, "conventions:read", target);
  if (auth.denied) return auth.denied;
  try {
    const repo = await getRepository();
    const convention = await repo.getConvention(id);
    if (!convention) return notFound("Convention");
    await audit(auth.actor, target);
    return ok({ convention }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "convention.update", resourceType: "convention", resourceId: id };
  const auth = await authorize(request, "conventions:write", target);
  if (auth.denied) return auth.denied;
  const body = await readBody(request, conventionPatchSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const convention = await repo.updateConvention(id, body.data);
    if (!convention) return notFound("Convention");
    await audit(auth.actor, target);
    return ok({ convention });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "convention.delete", resourceType: "convention", resourceId: id };
  const auth = await authorize(request, "conventions:write", target);
  if (auth.denied) return auth.denied;
  try {
    const repo = await getRepository();
    const deleted = await repo.deleteConvention(id);
    if (!deleted) return notFound("Convention");
    await audit(auth.actor, target);
    return ok({ deleted: true });
  } catch (error) {
    return handleError(error);
  }
}
