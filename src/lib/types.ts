/**
 * Types du domaine — archives de l'Institut Français du Togo.
 * Les schémas Zod correspondants se trouvent dans `schemas.ts`.
 */

export type EventCategory =
  | "spectacle"
  | "musique"
  | "arts-visuels"
  | "cinema"
  | "debat-idees"
  | "numerique"
  | "litterature"
  | "education"
  | "festival"
  | "entrepreneuriat";

export type EventStatus = "a-valider" | "brouillon" | "planifie" | "confirme" | "termine" | "annule";

/** Espaces de l'Institut Français du Togo (Lomé). */
export type IftSpace =
  | "auditorium"
  | "mediatheque"
  | "scene-jimi-hope"
  | "jardins"
  | "salle-conference"
  | "salle-cours"
  | "hors-les-murs";

/** Bilan institutionnel structuré d'un événement. */
export interface EventReport {
  syntheseExecutive: string;
  chiffresCles: { libelle: string; valeur: string }[];
  pointsForts: string[];
  axesAmelioration: string[];
  retombeesPartenaires: string[];
  recommandations: string[];
  generatedAt: string;
  /** "ia" : produit par le modèle de langage ; "modele" : rédigé par le moteur déterministe intégré ; "manuel" : saisi par l'équipe. */
  source: "ia" | "modele" | "manuel";
}

export interface Event {
  id: string;
  slug: string;
  title: string;
  category: EventCategory;
  /** Date ISO (AAAA-MM-JJ). */
  startDate: string;
  endDate: string;
  /** Heure de début (HH:MM, heure de Lomé), si elle est connue. */
  startTime?: string | null;
  /** Espace IFT principal. */
  space: IftSpace;
  /** Précision libre sur le lieu (salle, configuration, adresse hors les murs). */
  venue: string;
  status: EventStatus;
  expectedAttendees: number;
  actualAttendees: number | null;
  budgetFcfa: number;
  summary: string;
  notes: string;
  report: EventReport | null;
  communityIds: string[];
  notionPageId: string | null;
  syncedAt: string | null;
}

export type ConventionStatus = "signee" | "a-signer" | "a-renouveler" | "expiree" | "aucune";

export type PartnershipStatus = "actif" | "en-pause" | "a-relancer";

export interface Community {
  id: string;
  slug: string;
  name: string;
  domain: string;
  contactName: string;
  contactRole: string;
  memberCount: number;
  conventionStatus: ConventionStatus;
  description: string;
  eventsCount: number;
  notionPageId: string | null;
  partnershipStatus: PartnershipStatus;
  contactEmail: string;
  /** Échéance de la convention en cours (AAAA-MM-JJ), le cas échéant. */
  conventionEndDate: string | null;
}

export type DocumentType = "convention" | "compte-rendu" | "bilan" | "fiche";

/** Données structurées extraites d'une convention ou d'un compte rendu. */
export interface ExtractedData {
  objet: string;
  parties: { nom: string; role: string }[];
  dateSignature: string | null;
  periode: { debut: string | null; fin: string | null };
  engagementsIft: string[];
  engagementsPartenaire: string[];
  moyens: { description: string; montantFcfa: number | null }[];
  echeances: { date: string | null; libelle: string }[];
  pointsVigilance: string[];
  source: "ia" | "modele";
}

export interface DocumentRecord {
  id: string;
  title: string;
  type: DocumentType;
  eventId?: string;
  communityId?: string;
  /** Date ISO (AAAA-MM-JJ). */
  date: string;
  rawText: string;
  extractedData?: ExtractedData;
}

export type SyncDirection = "import" | "export";
export type SyncStatus = "succes" | "simule" | "echec";

export interface SyncLog {
  id: string;
  direction: SyncDirection;
  /** Élément concerné, par exemple « Événements » ou le titre d'un événement. */
  target: string;
  status: SyncStatus;
  itemsCount: number;
  timestamp: string;
  detail: string;
}

/** Référence citée par une réponse de la recherche sourcée. */
export interface Citation {
  type: "evenement" | "communaute" | "document";
  id: string;
  title: string;
  href: string;
  extrait: string;
}

export interface AskResult {
  answer: string;
  citations: Citation[];
  source: "ia" | "modele";
}
