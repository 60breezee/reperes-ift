import { audit, authorize, getScopedData } from "@/lib/auth";
import { handleError, ok, readBody, readQuery } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import { communityFiltersSchema, communityInputSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authorize(request, "communities:read", { action: "community.list", resourceType: "community" });
  if (auth.denied) return auth.denied;
  try {
    const query = readQuery(request.url, communityFiltersSchema);
    if (query.error) return query.error;
    const data = await getScopedData(auth.actor);
    const communities = await data.listCommunities(query.data);
    return ok({ communities, total: communities.length, mode: data.kind });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  const target = { action: "community.create", resourceType: "community" };
  const auth = await authorize(request, "communities:write", target);
  if (auth.denied) return auth.denied;
  const body = await readBody(request, communityInputSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const community = await repo.createCommunity(body.data);
    await audit(auth.actor, { ...target, resourceId: community.id });
    return ok({ community }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
