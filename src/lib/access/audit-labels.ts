import type { AuditOutcome } from "../repository/access-types";

/** Libellés du journal d'audit, partagés par la page « Journal » et ses filtres. */
export const AUDIT_OUTCOME: Record<AuditOutcome, { label: string; tone: "ok" | "err" | "warn" }> = {
  succes: { label: "Réussi", tone: "ok" },
  refuse: { label: "Refusé", tone: "err" },
  echec: { label: "Échec", tone: "warn" },
};

export const AUDIT_RESOURCES: Record<string, string> = {
  convention: "Convention",
  document: "Document",
  event: "Événement",
  community: "Communauté",
  user: "Compte",
  session: "Session",
  audit: "Journal",
  ai: "Assistant IA",
  notion: "Notion",
  stats: "Indicateurs",
  export: "Export",
};

const ACTIONS: Record<string, string> = {
  "auth.login": "Connexion",
  "auth.logout": "Déconnexion",
  "auth.consent": "Accord sur les conditions",
  "auth.password": "Changement de mot de passe",
  "user.bootstrap": "Création du compte administrateur initial",
  "user.list": "Consultation des comptes",
  "user.create": "Création d'un compte",
  "user.update": "Modification d'un compte",
  "user.delete": "Suppression d'un compte",
  "audit.read": "Consultation du journal",
  "convention.list": "Consultation des conventions",
  "convention.read": "Consultation d'une convention",
  "convention.alerts": "Consultation des échéances de conventions",
  "convention.create": "Création d'une convention",
  "convention.update": "Modification d'une convention",
  "convention.delete": "Suppression d'une convention",
  "convention.propose": "Lecture d'un document de convention",
  "document.list": "Consultation des documents",
  "document.read": "Consultation d'un document",
  "document.create": "Dépôt d'un document",
  "document.update": "Modification d'un document",
  "document.delete": "Suppression d'un document",
  "document.extract-text": "Lecture d'un fichier déposé",
  "event.list": "Consultation des événements",
  "event.read": "Consultation d'un événement",
  "event.create": "Création d'un événement",
  "event.update": "Modification d'un événement",
  "event.delete": "Suppression d'un événement",
  "community.list": "Consultation des communautés",
  "community.read": "Consultation d'une communauté",
  "community.create": "Création d'une communauté",
  "community.update": "Modification d'une communauté",
  "community.delete": "Suppression d'une communauté",
  "ai.ask": "Question à l'assistant",
  "ai.bilan": "Génération d'un bilan",
  "ai.extract": "Analyse d'un document",
  "notion.connect": "Connexion à Notion",
  "notion.disconnect": "Déconnexion de Notion",
  "notion.export": "Export vers Notion",
  "notion.import": "Import depuis Notion",
  "notion.preview": "Aperçu de l'import Notion",
  "notion.records": "Lecture des fiches Notion",
  "notion.status": "État de la connexion Notion",
  "stats.read": "Consultation des indicateurs",
  "export.impact": "Export du tableau d'impact",
};

export const auditActionLabel = (action: string) => ACTIONS[action] ?? action;
export const AUDIT_ACTIONS = Object.keys(ACTIONS);
