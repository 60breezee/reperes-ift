import type {
  CommunityLinkKind,
  ConventionStatus,
  DocumentType,
  DocumentVisibility,
  EventCategory,
  EventStatus,
  IftSpace,
  PartnershipStatus,
  SyncStatus,
} from "./types";

export type Tone = "ok" | "warn" | "err" | "info" | "neutral";

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  spectacle: "Spectacle vivant",
  musique: "Musique",
  "arts-visuels": "Arts visuels",
  cinema: "Cinéma",
  "debat-idees": "Débat d'idées",
  numerique: "Numérique",
  litterature: "Littérature",
  education: "Éducation",
  festival: "Festival",
  entrepreneuriat: "Entrepreneuriat culturel",
};

export const EVENT_STATUS: Record<EventStatus, { label: string; tone: Tone }> = {
  "a-valider": { label: "À valider", tone: "warn" },
  brouillon: { label: "Brouillon", tone: "neutral" },
  planifie: { label: "Planifié", tone: "info" },
  confirme: { label: "Confirmé", tone: "ok" },
  termine: { label: "Terminé", tone: "neutral" },
  annule: { label: "Annulé", tone: "err" },
};

export const CONVENTION_STATUS: Record<ConventionStatus, { label: string; tone: Tone }> = {
  signee: { label: "Signée", tone: "ok" },
  "en-cours": { label: "En cours", tone: "info" },
  "a-renouveler": { label: "À renouveler", tone: "warn" },
  expiree: { label: "Expirée", tone: "err" },
};

export const CONVENTION_STATUSES: ConventionStatus[] = ["signee", "en-cours", "a-renouveler", "expiree"];

export const PARTNERSHIP_STATUS: Record<PartnershipStatus, { label: string; tone: Tone }> = {
  actif: { label: "Actif", tone: "ok" },
  "en-pause": { label: "En pause", tone: "neutral" },
  "a-relancer": { label: "À relancer", tone: "warn" },
};

export const COMMUNITY_LINK_LABELS: Record<CommunityLinkKind, string> = {
  linkedin: "LinkedIn",
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X (Twitter)",
  youtube: "YouTube",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  github: "GitHub",
  autre: "Autre page",
};

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  convention: "Convention",
  "compte-rendu": "Compte rendu",
  bilan: "Bilan",
  fiche: "Fiche technique",
};

export const DOCUMENT_VISIBILITY: Record<DocumentVisibility, { label: string; hint: string; tone: Tone }> = {
  public: { label: "Public", hint: "lisible par tout visiteur", tone: "ok" },
  interne: { label: "Interne", hint: "administration et responsables de la communauté concernée", tone: "info" },
  confidentiel: { label: "Confidentiel", hint: "administration de l'IFT uniquement", tone: "warn" },
};

export const SYNC_STATUS: Record<SyncStatus, { label: string; tone: Tone }> = {
  succes: { label: "Réussie", tone: "ok" },
  simule: { label: "Simulée", tone: "info" },
  echec: { label: "Échec", tone: "err" },
};

/** Espaces de l'IFT : libellé et capacité publique (source : page « Espaces et matériels » de l'IFT). */
export const SPACES: Record<IftSpace, { label: string; detail: string }> = {
  ift: { label: "Institut Français du Togo", detail: "" },
  "scene-jimi-hope": { label: "Scène Jimi Hope", detail: "126 m², 800 places assises, 1 000 debout" },
  jardins: { label: "Jardins", detail: "1 200 m², jusqu'à 800 places" },
  "salle-conference": { label: "Salle de conférence", detail: "69 m², 90 places" },
  "salle-bleue": { label: "Salle bleue", detail: "30 places" },
  "petite-salle": { label: "Petite salle", detail: "20 places" },
  mediatheque: { label: "Médiathèque", detail: "165 m², jusqu'à 60 personnes" },
  "magic-mirrors": { label: "Magic Mirrors", detail: "" },
  "hors-les-murs": { label: "Hors les murs", detail: "" },
};

/** Les six espaces officiels de l'IFT, dans l'ordre d'affichage. */
export const OFFICIAL_SPACES: IftSpace[] = [
  "scene-jimi-hope",
  "jardins",
  "mediatheque",
  "salle-conference",
  "salle-bleue",
  "petite-salle",
];
