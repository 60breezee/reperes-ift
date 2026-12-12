import { ok } from "@/lib/api";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  const repo = await getRepository();
  return ok({ stats: await repo.getStats(), mode: repo.kind });
}
