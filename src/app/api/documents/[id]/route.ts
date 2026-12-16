import { isConfidentialDocument } from "@/lib/access/policy";
import { audit, authorize, deny, getScopedData } from "@/lib/auth";
import { handleError, notFound, ok, readBody } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import { documentPatchSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "document.read", resourceType: "document", resourceId: id };
  const auth = await authorize(request, "documents:read", target);
  if (auth.denied) return auth.denied;
  try {
    const found = await (await getScopedData(auth.actor)).findDocument(id);
    if (found.status === "not_found") return notFound("Document");
    if (found.status === "forbidden") return deny(request, auth.actor, target);
    // La consultation d'un document confidentiel est une opération sensible : elle est consignée.
    if (isConfidentialDocument(found.value)) await audit(auth.actor, { ...target, detail: { diffusion: "confidentiel" } });
    return ok({ document: found.value }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "document.update", resourceType: "document", resourceId: id };
  const auth = await authorize(request, "documents:update", target);
  if (auth.denied) return auth.denied;
  const body = await readBody(request, documentPatchSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const document = await repo.updateDocument(id, body.data);
    if (!document) return notFound("Document");
    await audit(auth.actor, target);
    return ok({ document });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "document.delete", resourceType: "document", resourceId: id };
  const auth = await authorize(request, "documents:delete", target);
  if (auth.denied) return auth.denied;
  try {
    const repo = await getRepository();
    const deleted = await repo.deleteDocument(id);
    if (!deleted) return notFound("Document");
    await audit(auth.actor, target);
    return ok({ deleted: true });
  } catch (error) {
    return handleError(error);
  }
}
