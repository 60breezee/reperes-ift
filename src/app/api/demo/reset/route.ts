import { fail, ok } from "@/lib/api";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

/** Restaure le jeu de démonstration (désactivé si DEMO_RESET_DISABLED=1). */
export async function POST() {
  if (process.env.DEMO_RESET_DISABLED === "1") return fail(403, "La réinitialisation est désactivée sur cet environnement.");
  const repo = await getRepository();
  if (repo.kind !== "demo") return fail(403, "La réinitialisation n'est possible qu'en mode démonstration.");
  await repo.reset();
  return ok({ reset: true });
}
