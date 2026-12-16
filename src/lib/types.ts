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
  | "ift"
  | "mediatheque"
  | "scene-jimi-hope"
  | "jardins"
  | "salle-conference"
  | "salle-bleue"
  | "petite-salle"
  | "magic-mirrors"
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
  /** Heure de fin (HH:MM), si elle est connue. */
  endTime?: string | null;
  /** Espace IFT principal. */
  space: IftSpace;
  /** Précision sur le lieu (salle, adresse hors les murs). Vide si elle n'est pas communiquée. */
  venue: string;
  status: EventStatus;
  /** Effectifs et budget : renseignés uniquement lorsqu'ils sont connus. */
  expectedAttendees?: number | null;
  actualAttendees?: number | null;
  /** Feuille de présence importée (CSV) : noms visibles par l'administrateur seulement. */
  participants?: Participant[] | null;
  budget?: number | null;
  /** Note d'impact auprès de la jeunesse, saisie par l'équipe. */
  impactNote?: string | null;
  summary: string;
  notes: string;
  report: EventReport | null;
  communityIds: string[];
  notionPageId: string | null;
  syncedAt: string | null;
}

/** Statut de suivi d'une convention signée avec une communauté. */
export type ConventionStatus = "signee" | "en-cours" | "a-renouveler" | "expiree";

export interface Convention {
  id: string;
  communityId: string;
  title: string;
  /** Date de signature (AAAA-MM-JJ), si elle est connue. */
  signedAt: string | null;
  /** Date d'échéance (AAAA-MM-JJ), si elle est connue. */
  endDate: string | null;
  status: ConventionStatus;
  /** Résumé des engagements. */
  summary: string;
  createdAt: string;
}

export type PartnershipStatus = "actif" | "en-pause" | "a-relancer";

export interface Community {
  id: string;
  slug: string;
  name: string;
  domain: string;
  description: string;
  eventsCount: number;
  notionPageId: string | null;
  /** Champs facultatifs : absents tant qu'ils ne sont pas documentés. */
  contactName?: string | null;
  contactRole?: string | null;
  contactEmail?: string | null;
  memberCount?: number | null;
  partnershipStatus?: PartnershipStatus | null;
  /** Site ou page publique de la communauté. */
  website?: string | null;
}

export type DocumentType = "convention" | "compte-rendu" | "bilan" | "fiche";

/**
 * Niveau de diffusion d'un document : « public » (tout visiteur), « interne » (administration et
 * responsables de la communauté concernée), « confidentiel » (administration seule).
 */
export type DocumentVisibility = "public" | "interne" | "confidentiel";

/** Données structurées extraites d'une convention ou d'un compte rendu. */
export interface ExtractedData {
  objet: string;
  parties: { nom: string; role: string }[];
  dateSignature: string | null;
  periode: { debut: string | null; fin: string | null };
  engagementsIft: string[];
  engagementsPartenaire: string[];
  moyens: { description: string; montant: number | null }[];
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
  /** Absent : « confidentiel » pour une convention, « interne » sinon. Une convention reste toujours confidentielle. */
  visibility?: DocumentVisibility;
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
  type: "evenement" | "communaute" | "document" | "espace" | "convention" | "indicateur";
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

/** Personne inscrite sur une feuille de présence. */
export interface Participant {
  name: string;
  organisation?: string | null;
  community?: string | null;
}
