import { requireAdmin } from "@/lib/auth";
import { handleError, ok, readBody, readQuery } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import { communityFiltersSchema, communityInputSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const query = readQuery(request.url, communityFiltersSchema);
    if (query.error) return query.error;
    const repo = await getRepository();
    const communities = await repo.listCommunities(query.data);
    return ok({ communities, total: communities.length, mode: repo.kind });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const body = await readBody(request, communityInputSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const community = await repo.createCommunity(body.data);
    return ok({ community }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
