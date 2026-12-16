import { ok } from "@/lib/api";
import { authorize } from "@/lib/auth";
import { describeNotionError } from "@/lib/notion/client";
import { getActiveNotion } from "@/lib/notion/server";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

/** État de la connexion Notion. ?check=1 interroge réellement l'API. Session administrateur requise. */
export async function GET(request: Request) {
  const auth = await authorize(request, "notion:manage", { action: "notion.status", resourceType: "notion" });
  if (auth.denied) return auth.denied;
  const check = new URL(request.url).searchParams.get("check") === "1";
  const repo = await getRepository();
  const logs = await repo.listSyncLogs(20);
  const active = await getActiveNotion();
  if (!active) {
    return ok({ mode: "local", connected: false, source: null, logs });
  }
  if (!check) {
    return ok({ mode: "live", connected: true, source: active.config.source, logs });
  }
  try {
    const report = await active.service.testConnection(active.databaseId);
    return ok({ mode: "live", connected: true, source: active.config.source, connection: report, logs });
  } catch (error) {
    return ok({ mode: "live", connected: false, source: active.config.source, error: describeNotionError(error), logs });
  }
}
