/**
 * Comptes d'essai de la suite de bout en bout. Le compte administrateur est créé par le serveur à
 * partir de ADMIN_EMAIL / ADMIN_INITIAL_PASSWORD, puis activé par `global-setup.ts` (accord et
 * mot de passe personnel) ; le compte responsable est créé par cet administrateur.
 * Pour viser un autre serveur (E2E_BASE_URL), fournissez E2E_ADMIN_EMAIL et E2E_ADMIN_PASSWORD.
 */
export interface E2EAccount {
  email: string;
  name: string;
  /** Mot de passe provisoire, remplacé à l'activation. */
  initialPassword: string;
  password: string;
}

export const E2E_ADMIN: E2EAccount = {
  email: process.env.E2E_ADMIN_EMAIL ?? "admin.e2e@exemple.tg",
  name: "Administration E2E",
  initialPassword: "Provisoire-E2E-Admin-2026",
  password: process.env.E2E_ADMIN_PASSWORD ?? "Phrase-Personnelle-Admin-E2E",
};

export const E2E_MANAGER: E2EAccount & { communityId: string } = {
  email: process.env.E2E_MANAGER_EMAIL ?? "responsable.e2e@exemple.tg",
  name: "Responsable E2E",
  initialPassword: "Provisoire-E2E-Responsable-2026",
  password: process.env.E2E_MANAGER_PASSWORD ?? "Phrase-Personnelle-Responsable-E2E",
  communityId: "com-lpt",
};
