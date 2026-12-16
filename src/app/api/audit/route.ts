import { z } from "zod";
import { audit, authorize, getAccess } from "@/lib/auth";
import { handleError, ok, readQuery } from "@/lib/api";

export const dynamic = "force-dynamic";

const optionalText = z
  .string()
  .trim()
  .transform((v) => v || undefined)
  .optional();

const filtersSchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional(),
  before: z.string().datetime({ offset: true }).optional(),
  action: optionalText,
  userId: optionalText,
  outcome: z.enum(["succes", "refuse", "echec"]).optional(),
  resourceType: optionalText,
});

/**
 * Journal d'audit, en lecture seule et réservé à ADMIN_IFT. Aucune route ne permet de modifier
 * ou de supprimer une entrée ; la consultation du journal est elle-même consignée.
 */
export async function GET(request: Request) {
  const target = { action: "audit.read", resourceType: "audit" };
  const auth = await authorize(request, "audit:read", target);
  if (auth.denied) return auth.denied;
  try {
    const query = readQuery(request.url, filtersSchema);
    if (query.error) return query.error;
    const entries = await (await getAccess()).listAudit(query.data);
    await audit(auth.actor, target);
    return ok({ entries, total: entries.length }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}
