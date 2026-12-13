import { requireAdmin } from "@/lib/auth";
import { handleError, ok, readBody, readQuery } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import { documentFiltersSchema, documentInputSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const query = readQuery(request.url, documentFiltersSchema);
    if (query.error) return query.error;
    const repo = await getRepository();
    const documents = await repo.listDocuments(query.data);
    return ok({ documents, total: documents.length, mode: repo.kind });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const body = await readBody(request, documentInputSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const document = await repo.createDocument(body.data);
    return ok({ document }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
