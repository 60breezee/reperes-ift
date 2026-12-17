import type { z } from "zod";
import type { ConventionAlert } from "../alerts";
import type {
  communityInputSchema,
  communityPatchSchema,
  conventionInputSchema,
  conventionPatchSchema,
  documentInputSchema,
  documentPatchSchema,
  eventInputSchema,
  eventPatchSchema,
} from "../schemas";
import type {
  Community,
  Convention,
  ConventionStatus,
  DocumentRecord,
  DocumentType,
  Event,
  EventCategory,
  EventStatus,
  IftSpace,
  SyncLog,
} from "../types";

export type EventInput = z.infer<typeof eventInputSchema>;
export type EventPatch = z.infer<typeof eventPatchSchema>;
export type CommunityInput = z.infer<typeof communityInputSchema>;
export type CommunityPatch = z.infer<typeof communityPatchSchema>;
export type ConventionInput = z.input<typeof conventionInputSchema>;
export type ConventionPatch = z.infer<typeof conventionPatchSchema>;
export type DocumentInput = z.infer<typeof documentInputSchema>;
export type DocumentPatch = z.infer<typeof documentPatchSchema>;
export type SyncLogInput = Omit<SyncLog, "id" | "timestamp"> & { timestamp?: string };

export interface EventFilters {
  /** Recherche plein texte (titre, résumé, notes, lieu), insensible aux accents. */
  q?: string;
  category?: EventCategory;
  status?: EventStatus;
  space?: IftSpace;
  communityId?: string;
  /** Bornes incluses, AAAA-MM-JJ, appliquées au chevauchement de la période de l'événement. */
  from?: string;
  to?: string;
  year?: number;
  hasReport?: boolean;
  sort?: "date-asc" | "date-desc";
  limit?: number;
}

export interface CommunityFilters {
  q?: string;
  domain?: string;
  /** Technologie ou thématique (comparaison insensible à la casse et aux accents). */
  theme?: string;
}

export interface ConventionFilters {
  status?: ConventionStatus;
  communityId?: string;
}

export interface DocumentFilters {
  q?: string;
  type?: DocumentType;
  eventId?: string;
  communityId?: string;
}

/** Indicateurs du tableau de bord, calculés à partir des seules fiches enregistrées. */
export interface DashboardStats {
  communitiesTotal: number;
  /** Événements historisés (hors fiches « À valider »). */
  eventsTotal: number;
  eventsPast: number;
  eventsUpcoming: number;
  eventsToValidate: number;
  conventionsTotal: number;
  conventionsSigned: number;
  conventionAlerts: number;
  reportsTotal: number;
  documentsTotal: number;
  eventsDocumented: number;
  documentedRate: number;
  attendeesTotal: number;
  eventsWithAttendance: number;
}

/**
 * Contrat d'accès aux données. Toute nouvelle source (Postgres, Supabase…) implémente
 * cette interface : les pages et les routes API n'en connaissent pas d'autre.
 */
export interface Repository {
  readonly kind: "memoire" | "postgres";

  listEvents(filters?: EventFilters): Promise<Event[]>;
  getEvent(idOrSlug: string): Promise<Event | null>;
  createEvent(input: EventInput): Promise<Event>;
  updateEvent(id: string, patch: EventPatch): Promise<Event | null>;
  deleteEvent(id: string): Promise<boolean>;

  listCommunities(filters?: CommunityFilters): Promise<Community[]>;
  getCommunity(idOrSlug: string): Promise<Community | null>;
  createCommunity(input: CommunityInput): Promise<Community>;
  updateCommunity(id: string, patch: CommunityPatch): Promise<Community | null>;
  deleteCommunity(id: string): Promise<boolean>;

  listDocuments(filters?: DocumentFilters): Promise<DocumentRecord[]>;
  getDocument(id: string): Promise<DocumentRecord | null>;
  createDocument(input: DocumentInput): Promise<DocumentRecord>;
  updateDocument(id: string, patch: DocumentPatch): Promise<DocumentRecord | null>;
  deleteDocument(id: string): Promise<boolean>;

  listConventions(filters?: ConventionFilters): Promise<Convention[]>;
  getConvention(id: string): Promise<Convention | null>;
  createConvention(input: ConventionInput): Promise<Convention>;
  updateConvention(id: string, patch: ConventionPatch): Promise<Convention | null>;
  deleteConvention(id: string): Promise<boolean>;

  listSyncLogs(limit?: number): Promise<SyncLog[]>;
  addSyncLog(input: SyncLogInput): Promise<SyncLog>;

  getConventionAlerts(options?: { today?: string; withinDays?: number }): Promise<ConventionAlert[]>;
  getStats(today?: string): Promise<DashboardStats>;

  /** Restaure le jeu de données initial. */
  reset(): Promise<void>;
}
