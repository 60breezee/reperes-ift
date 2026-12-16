import { z } from "zod";
import type { Repository } from "../repository/types";
import { ACCOUNT_ROLES } from "./roles";

/** Saisie d'un compte par l'administration. Le mot de passe fourni est provisoire. */
export const userInputSchema = z.object({
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide.").max(254),
  name: z.string().trim().min(2).max(120),
  role: z.enum(ACCOUNT_ROLES),
  communityIds: z.array(z.string().min(1)).max(50).optional().default([]),
  password: z.string().min(1, "Saisissez un mot de passe provisoire.").max(200),
});

export const userPatchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(ACCOUNT_ROLES).optional(),
  communityIds: z.array(z.string().min(1)).max(50).optional(),
  active: z.boolean().optional(),
  /** Mot de passe provisoire : le titulaire devra le remplacer. */
  password: z.string().min(1).max(200).optional(),
  /** Ferme toutes les sessions ouvertes du compte. */
  revokeSessions: z.boolean().optional(),
});

/** Vérifie que les communautés attribuées à un responsable existent ; renvoie un message d'erreur sinon. */
export async function communityIssue(repo: Pick<Repository, "listCommunities">, role: string, communityIds: string[]): Promise<string | null> {
  if (role !== "COMMUNITY_MANAGER") return null;
  if (!communityIds.length) return "Attribuez au moins une communauté à ce responsable.";
  const known = new Set((await repo.listCommunities()).map((c) => c.id));
  return communityIds.every((id) => known.has(id)) ? null : "Communauté attribuée introuvable.";
}
