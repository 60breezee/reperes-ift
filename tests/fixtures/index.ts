/**
 * Jeu de données de test : volontairement riche (bilans, conventions, documents, journaux)
 * pour exercer toute la logique de la plateforme. Il n'est jamais servi par le site.
 */
import { FIXTURE_COMMUNITIES } from "./communities";
import { FIXTURE_CONVENTIONS } from "./conventions";
import { FIXTURE_DOCUMENTS, FIXTURE_SYNC_LOGS } from "./documents";
import { FIXTURE_EVENTS } from "./events";

export { FIXTURE_COMMUNITIES, FIXTURE_CONVENTIONS, FIXTURE_DOCUMENTS, FIXTURE_EVENTS, FIXTURE_SYNC_LOGS };

export function createFixtureSnapshot() {
  return structuredClone({
    events: FIXTURE_EVENTS,
    communities: FIXTURE_COMMUNITIES,
    documents: FIXTURE_DOCUMENTS,
    syncLogs: FIXTURE_SYNC_LOGS,
    conventions: FIXTURE_CONVENTIONS,
  });
}
