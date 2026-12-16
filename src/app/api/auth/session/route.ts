import { getSessionInfo } from "@/lib/auth";
import { ok, handleError } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Identité de la session courante et jeton CSRF associé. */
export async function GET() {
  try {
    return ok(await getSessionInfo(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}
