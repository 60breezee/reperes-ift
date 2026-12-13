import { cookies } from "next/headers";
import { z } from "zod";
import { ADMIN_COOKIE, adminConfigured, adminCookieOptions, checkAccessCode, createAdminToken } from "@/lib/auth";
import { fail, ok, readBody } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({ code: z.string().trim().min(1, "Saisissez le code d'accès.").max(200) });

export async function POST(request: Request) {
  const limited = await rateLimit(request, "bilan");
  if (limited) return limited;
  const body = await readBody(request, schema);
  if (body.error) return body.error;
  if (!adminConfigured()) return fail(503, "L'accès administrateur n'est pas encore configuré sur ce serveur.");
  if (!checkAccessCode(body.data.code)) return fail(401, "Code d'accès incorrect.");
  const store = await cookies();
  store.set(ADMIN_COOKIE, createAdminToken(), adminCookieOptions());
  return ok({ admin: true });
}
