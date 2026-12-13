import { isAdmin } from "@/lib/auth";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok({ admin: await isAdmin() }, { headers: { "Cache-Control": "no-store" } });
}
