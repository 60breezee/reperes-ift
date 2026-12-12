import type { Convention } from "../../src/lib/types";

/** Conventions de test (fictives) : exercent le suivi des échéances. */
const make = (n: number, communityId: string, title: string, status: Convention["status"], signedAt: string | null, endDate: string | null): Convention => ({
  id: `CONV-2026-${String(n).padStart(3, "0")}`,
  communityId,
  title,
  signedAt,
  endDate,
  status,
  summary: "Mise à disposition d'espaces et co-organisation d'événements.",
  createdAt: "2026-01-15T09:00:00.000Z",
});

export const FIXTURE_CONVENTIONS: Convention[] = [
  make(1, "com-lpt", "Convention de partenariat Les Pros de la Tech", "signee", "2025-07-01", "2027-06-30"),
  make(2, "com-notion-togo", "Convention Notion Togo", "en-cours", null, null),
  make(3, "com-nocodeurs", "Convention Jeunes Nocodeurs", "signee", "2025-04-01", "2027-03-31"),
  make(4, "com-fia", "Convention Forum Femmes et IA", "a-renouveler", "2025-01-01", "2026-12-31"),
  make(5, "com-togo-creatif", "Convention Togo Créatif", "signee", "2026-01-01", "2027-12-31"),
  make(6, "com-cine-club", "Convention Ciné-Club de Lomé", "signee", "2025-10-01", "2027-09-30"),
  make(7, "com-plume", "Convention Collectif Plume", "signee", "2025-09-01", "2027-08-31"),
  make(8, "com-univ-lome", "Convention Université de Lomé", "a-renouveler", "2024-01-15", "2027-01-15"),
  make(9, "com-orchestre", "Convention Orchestre des jeunes de Lomé", "signee", "2025-02-05", "2027-02-05"),
];
