import { audit, authorize, deny, getAccess, getScopedData } from "@/lib/auth";
import { handleError, notFound, ok, readBody } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import { communityPatchSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "community.read", resourceType: "community", resourceId: id };
  const auth = await authorize(request, "communities:read", target);
  if (auth.denied) return auth.denied;
  try {
    const found = await (await getScopedData(auth.actor)).findCommunity(id);
    if (found.status === "not_found") return notFound("Communauté");
    if (found.status === "forbidden") return deny(request, auth.actor, target);
    return ok({ community: found.value });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "community.update", resourceType: "community", resourceId: id };
  const auth = await authorize(request, "communities:write", target);
  if (auth.denied) return auth.denied;
  const body = await readBody(request, communityPatchSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const community = await repo.updateCommunity(id, body.data);
    if (!community) return notFound("Communauté");
    await audit(auth.actor, target);
    return ok({ community });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "community.delete", resourceType: "community", resourceId: id };
  const auth = await authorize(request, "communities:write", target);
  if (auth.denied) return auth.denied;
  try {
    const repo = await getRepository();
    const deleted = await repo.deleteCommunity(id);
    if (!deleted) return notFound("Communauté");
    await (await getAccess()).detachCommunity(id);
    await audit(auth.actor, target);
    return ok({ deleted: true });
  } catch (error) {
    return handleError(error);
  }
}
