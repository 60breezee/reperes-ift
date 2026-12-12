/**
 * Données initiales de la plateforme : programmation et organisations partenaires publiées par l'IFT.
 * Aucune convention, aucun document, journal de synchronisation ni bilan n'est fourni d'avance.
 */
import type { Convention, DocumentRecord, SyncLog } from "./types";
import { SEED_COMMUNITIES } from "./data/communities";
import { SEED_EVENTS } from "./data/events";

export { SEED_COMMUNITIES, SEED_EVENTS };

export interface Snapshot {
  events: typeof SEED_EVENTS;
  communities: typeof SEED_COMMUNITIES;
  documents: DocumentRecord[];
  syncLogs: SyncLog[];
  conventions: Convention[];
}

export function createSeedSnapshot(): Snapshot {
  return structuredClone({
    events: SEED_EVENTS,
    communities: SEED_COMMUNITIES,
    documents: [] as DocumentRecord[],
    syncLogs: [] as SyncLog[],
    conventions: [] as Convention[],
  });
}
