/**
 * Jeu de données de démonstration de la plateforme.
 * Toutes ces données sont étiquetées « Données de démonstration » dans l'interface.
 */
import { DEMO_COMMUNITIES } from "./demo/communities";
import { DEMO_DOCUMENTS, DEMO_SYNC_LOGS } from "./demo/documents";
import { DEMO_EVENTS } from "./demo/events";

export const DEMO_LABEL = "Données de démonstration";

export { DEMO_COMMUNITIES, DEMO_DOCUMENTS, DEMO_EVENTS, DEMO_SYNC_LOGS };

export function createDemoSnapshot() {
  return structuredClone({
    events: DEMO_EVENTS,
    communities: DEMO_COMMUNITIES,
    documents: DEMO_DOCUMENTS,
    syncLogs: DEMO_SYNC_LOGS,
  });
}
