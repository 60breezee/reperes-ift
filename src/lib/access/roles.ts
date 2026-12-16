/**
 * Rôles du portail. PUBLIC désigne tout visiteur sans compte ; les deux autres rôles sont portés
 * par un compte individuel. Ce fichier est partagé entre le serveur et l'interface.
 */
export const ROLES = ["ADMIN_IFT", "COMMUNITY_MANAGER", "PUBLIC"] as const;
export type Role = (typeof ROLES)[number];
export const ACCOUNT_ROLES = ["ADMIN_IFT", "COMMUNITY_MANAGER"] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN_IFT: "Administration IFT",
  COMMUNITY_MANAGER: "Responsable de communauté",
  PUBLIC: "Visiteur",
};

/** Étape à franchir avant d'exercer son rôle : consentement, puis remplacement du mot de passe initial. */
export type PendingStep = "consent" | "password";

/** Identité appliquée à une requête. Tant qu'une étape est en attente, le rôle effectif reste PUBLIC. */
export interface Actor {
  role: Role;
  userId: string | null;
  name: string | null;
  email: string | null;
  /** Communautés attribuées (COMMUNITY_MANAGER). */
  communityIds: string[];
  /** Rôle du compte, même lorsqu'une étape en attente le suspend. */
  accountRole: AccountRole | null;
  pending: PendingStep | null;
}

export const PUBLIC_ACTOR: Actor = Object.freeze({
  role: "PUBLIC",
  userId: null,
  name: null,
  email: null,
  communityIds: [],
  accountRole: null,
  pending: null,
}) as Actor;

/** Ce que l'interface connaît de la session : jamais le jeton de session lui-même. */
export interface SessionInfo {
  user: { id: string; name: string; email: string; role: AccountRole; communityIds: string[] } | null;
  pending: PendingStep | null;
  /** Jeton à renvoyer dans l'en-tête X-CSRF-Token de toute requête d'écriture. */
  csrfToken: string | null;
}

export const ANONYMOUS_SESSION: SessionInfo = { user: null, pending: null, csrfToken: null };

/** Version du texte de consentement : la modifier redemande l'accord de chaque compte. */
export const CONSENT_VERSION = "2026-12";
export const PASSWORD_MIN_LENGTH = 12;
