import { communityIssue, userInputSchema } from "@/lib/access/users";
import { audit, authorize, getAccess } from "@/lib/auth";
import { fail, handleError, ok, readBody } from "@/lib/api";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

/** Comptes du portail (ADMIN_IFT). L'empreinte du mot de passe ne sort jamais de l'API. */
export async function GET(request: Request) {
  const target = { action: "user.list", resourceType: "user" };
  const auth = await authorize(request, "users:manage", target);
  if (auth.denied) return auth.denied;
  try {
    const users = await (await getAccess()).listUsers();
    await audit(auth.actor, target);
    return ok({ users, total: users.length }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  const target = { action: "user.create", resourceType: "user" };
  const auth = await authorize(request, "users:manage", target);
  if (auth.denied) return auth.denied;
  const body = await readBody(request, userInputSchema);
  if (body.error) return body.error;
  try {
    const issue = await communityIssue(await getRepository(), body.data.role, body.data.communityIds);
    if (issue) return fail(400, issue);
    const user = await (await getAccess()).createUser(body.data);
    await audit(auth.actor, { ...target, resourceId: user.id, detail: { role: user.role } });
    return ok({ user }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
