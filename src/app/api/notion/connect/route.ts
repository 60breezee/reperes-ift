import { audit, authorize } from "@/lib/auth";
import { cookies } from "next/headers";
import { fail, ok, readBody } from "@/lib/api";
import { createNotionClient, describeNotionError, NotionService, normalizeNotionId } from "@/lib/notion/client";
import { NOTION_COOKIE, NOTION_COOKIE_MAX_AGE, sealCredentials } from "@/lib/notion/session";
import { notionConnectSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** Vérifie la clé et la base, puis enregistre la connexion dans un cookie chiffré HttpOnly. */
export async function POST(request: Request) {
  const target = { action: "notion.connect", resourceType: "notion" };
  const auth = await authorize(request, "notion:manage", target);
  if (auth.denied) return auth.denied;
  const body = await readBody(request, notionConnectSchema);
  if (body.error) return body.error;
  const eventsDatabaseId = normalizeNotionId(body.data.eventsDatabaseId);
  const communitiesDatabaseId = body.data.communitiesDatabaseId ? normalizeNotionId(body.data.communitiesDatabaseId) : undefined;
  try {
    const service = new NotionService(createNotionClient(body.data.apiKey));
    const connection = await service.testConnection(eventsDatabaseId);
    const store = await cookies();
    store.set(NOTION_COOKIE, sealCredentials({ apiKey: body.data.apiKey, eventsDatabaseId, communitiesDatabaseId }), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: NOTION_COOKIE_MAX_AGE,
    });
    await audit(auth.actor, target);
    return ok({ connected: true, connection });
  } catch (error) {
    return fail(400, describeNotionError(error));
  }
}

export async function DELETE(request: Request) {
  const target = { action: "notion.disconnect", resourceType: "notion" };
  const auth = await authorize(request, "notion:manage", target);
  if (auth.denied) return auth.denied;
  const store = await cookies();
  store.delete(NOTION_COOKIE);
  await audit(auth.actor, target);
  return ok({ connected: false });
}
