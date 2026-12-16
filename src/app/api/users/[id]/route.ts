import { communityIssue, userPatchSchema } from "@/lib/access/users";
import { audit, authorize, getAccess } from "@/lib/auth";
import { fail, handleError, ok, readBody } from "@/lib/api";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "user.update", resourceType: "user", resourceId: id };
  const auth = await authorize(request, "users:manage", target);
  if (auth.denied) return auth.denied;
  const body = await readBody(request, userPatchSchema);
  if (body.error) return body.error;
  try {
    const access = await getAccess();
    const { revokeSessions, ...patch } = body.data;
    if (patch.role === "COMMUNITY_MANAGER" || patch.communityIds) {
      const current = (await access.listUsers()).find((u) => u.id === id);
      const issue = await communityIssue(await getRepository(), patch.role ?? current?.role ?? "", patch.communityIds ?? current?.communityIds ?? []);
      if (issue) return fail(400, issue);
    }
    const user = await access.updateUser(id, patch, auth.actor.userId);
    const revoked = revokeSessions ? await access.revokeSessions(id) : 0;
    await audit(auth.actor, {
      ...target,
      detail: {
        champs: Object.keys(patch).filter((k) => k !== "password").join(", ") || "aucun",
        motDePasseReinitialise: patch.password !== undefined,
        sessionsRevoquees: Boolean(revokeSessions) || patch.password !== undefined || patch.role !== undefined || patch.active !== undefined,
      },
    });
    return ok({ user, revokedSessions: revoked });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "user.delete", resourceType: "user", resourceId: id };
  const auth = await authorize(request, "users:manage", target);
  if (auth.denied) return auth.denied;
  try {
    await (await getAccess()).deleteUser(id, auth.actor.userId);
    await audit(auth.actor, target);
    return ok({ deleted: true });
  } catch (error) {
    return handleError(error);
  }
}
