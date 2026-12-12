import type {
  ConventionStatus,
  DocumentType,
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
  termine: { label: "Archivé", tone: "neutral" },
  annule: { label: "Annulé", tone: "err" },
};

export const CONVENTION_STATUS: Record<ConventionStatus, { label: string; tone: Tone }> = {
  signee: { label: "Convention active", tone: "ok" },
  "a-signer": { label: "Convention à signer", tone: "warn" },
  "a-renouveler": { label: "À renouveler", tone: "warn" },
  expiree: { label: "Convention expirée", tone: "err" },
  aucune: { label: "Sans convention", tone: "neutral" },
};

export const PARTNERSHIP_STATUS: Record<PartnershipStatus, { label: string; tone: Tone }> = {
  actif: { label: "Actif", tone: "ok" },
  "en-pause": { label: "En pause", tone: "neutral" },
  "a-relancer": { label: "À relancer", tone: "warn" },
};

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  convention: "Convention",
  "compte-rendu": "Compte rendu",
  bilan: "Bilan",
  fiche: "Fiche technique",
};

export const SYNC_STATUS: Record<SyncStatus, { label: string; tone: Tone }> = {
  succes: { label: "Réussie", tone: "ok" },
  simule: { label: "Démonstration", tone: "info" },
  echec: { label: "Échec", tone: "err" },
};

/** Espaces IFT : libellé et capacité publique (source : page « Espaces et matériels » de l'IFT). */
export const SPACES: Record<IftSpace, { label: string; detail: string }> = {
  auditorium: { label: "Auditorium", detail: "Salle de spectacle et de projection" },
  mediatheque: { label: "Médiathèque", detail: "165 m², jusqu'à 60 personnes" },
  "scene-jimi-hope": { label: "Scène Jimi Hope", detail: "126 m², 800 places assises" },
  jardins: { label: "Jardins", detail: "1 200 m², jusqu'à 800 places assises" },
  "salle-conference": { label: "Salle de conférence", detail: "69 m², 90 places" },
  "salle-cours": { label: "Salles de cours", detail: "Salle bleue (30 places), petite salle (20 places)" },
  "hors-les-murs": { label: "Hors les murs", detail: "Lomé et Grand Lomé" },
};
