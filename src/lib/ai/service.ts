import "server-only";
import { generateText, Output, streamText } from "ai";
import { isConfidentialDocument, projectCommunity } from "../access/policy";
import { todayIso } from "../dates";
import { CATEGORY_LABELS, SPACES } from "../labels";
import type { Repository } from "../repository/types";
import { conventionFieldsFromExtraction, draftHasValues, emptyConventionDraft, type ConventionDraft } from "../convention-proposal";
import { eventReportContentSchema, extractedContentSchema } from "../schemas";
import { neutralCurrency, neutralizeDeep } from "../text";
import type { AskResult, Community, DocumentRecord, DocumentType, DocumentVisibility, Event, EventReport, ExtractedData } from "../types";
import { answerFromArchives, buildReportFromEvent, isUpcomingEvent, detectIngestionLinks, extractFromText, type IngestionDetection } from "./fallback";
import { liveText, renumberCitations } from "./citations";
import { getLanguageModel, type ResolvedModel } from "./model";
import { askInstructions, asksAboutConventions, buildOverview, formatSources, SEARCH_LIMIT, selectSources } from "./context";
import { buildCorpus, searchCorpus, toCitation, type SearchHit } from "./retrieval";

const TIMEOUT_MS = 25_000;
/** En deçà de ce temps restant, aucune nouvelle tentative n'est lancée. */
const MIN_ATTEMPT_MS = 2_000;
/** Longueur maximale d'un bilan ou d'une extraction structurés (en jetons). */
const STRUCTURED_MAX_TOKENS = 1600;
/** Longueur maximale d'une réponse (en jetons). */
const ASK_MAX_TOKENS = 700;

const SYSTEM_BASE =
  "Tu travailles pour l'Institut Français du Togo (Lomé). Tu rédiges en français institutionnel, clair et sobre, avec la typographie française (« », espaces insécables). Tu n'inventes jamais de chiffres, de noms ou de dates : tu t'appuies uniquement sur les données fournies. Pour un montant, écris « francs », sans abréviation de devise.";

/** Réglages communs à tous les appels au modèle externe. */
function callSettings(resolved: ResolvedModel, maxTokens: number) {
  return {
    model: resolved.model,
    maxOutputTokens: maxTokens + (resolved.outputTokenReserve ?? 0),
    ...(resolved.reasoning ? { reasoning: resolved.reasoning } : {}),
  };
}

interface Attempt {
  /** Temps restant avant le délai global, en millisecondes. */
  remainingMs: number;
  /** Vrai pour la dernière tentative : elle n'est pas écourtée et dispose de tout le temps restant. */
  patient: boolean;
}

/** Tentatives successives, dans la limite du délai global. */
function* attempts(resolved: ResolvedModel): Generator<Attempt> {
  const total = resolved.retry?.attempts ?? 1;
  const deadline = Date.now() + TIMEOUT_MS;
  for (let n = 1; n <= total; n++) {
    const remainingMs = deadline - Date.now();
    if (n > 1 && remainingMs < MIN_ATTEMPT_MS) return;
    yield { remainingMs, patient: n === total };
  }
}

/** Vrai pour une erreur que le fournisseur déclare définitive (clé refusée, requête invalide) : la relancer ne sert à rien. */
function isFinal(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { isRetryable?: unknown }).isRetryable === false;
}

/** Appel non diffusé (bilan, extraction), relancé s'il échoue ou reste sans réponse ; lève la dernière erreur. */
async function withRetries<T>(resolved: ResolvedModel, run: (timeoutMs: number) => Promise<T>): Promise<T> {
  let failure: unknown;
  for (const { remainingMs, patient } of attempts(resolved)) {
    try {
      return await run(patient || !resolved.retry ? remainingMs : Math.min(remainingMs, resolved.retry.attemptMs));
    } catch (error) {
      failure = error;
      if (isFinal(error)) break;
    }
  }
  throw failure;
}

export interface WithEngine {
  engine: "ia" | "modele";
  /** Présent si le service distant a échoué et que le moteur intégré a pris le relais. */
  warning?: string;
}

function warn(error: unknown) {
  console.error("Service de génération indisponible :", error);
  return "Service de génération indisponible : résultat produit par le moteur intégré.";
}

/* 1. Recherche sourcée */

/** Lecture dont dépend la recherche : le dépôt brut pour l'administration, la lecture filtrée par rôle sinon. */
export type AskReader = Pick<Repository, "listEvents" | "listCommunities" | "listDocuments" | "listConventions" | "getConventionAlerts">;

export interface AskAccess {
  /** Vrai pour ADMIN_IFT seulement : les conventions font partie des données consultables. */
  conventions: boolean;
}

/** Accès de l'administration : conventions comprises (toujours traitées par le moteur intégré). */
export const ADMIN_ASK_ACCESS: AskAccess = { conventions: true };
export const RESTRICTED_ASK_ACCESS: AskAccess = { conventions: false };

export const CONVENTIONS_RESERVED = "Les conventions sont réservées à l'administration de l'IFT : cette question ne peut pas recevoir de réponse avec votre accès.";
export const CONFIDENTIAL_KEPT_LOCAL = "Réponse produite par le moteur intégré : les conventions et les documents confidentiels ne sont pas transmis au modèle de langage externe.";

export type AskOutcome = AskResult &
  WithEngine & {
    /** Vrai si la question visait des données hors du périmètre du demandeur. */
    restricted?: boolean;
  };

export type AskStreamEvent = { type: "delta"; text: string } | { type: "result"; result: AskOutcome };

/**
 * Recherche sourcée, émise au fil de l'eau : le texte s'affiche dès les premiers mots (sans renvois [n]),
 * puis le résultat final arrive avec les renvois renumérotés sur la liste des sources.
 *
 * Deux garde-fous de confidentialité :
 * - la lecture reçue est déjà limitée au rôle, et sans accès aux conventions aucune n'entre dans l'index ;
 * - le modèle de langage externe ne reçoit jamais ni convention ni document confidentiel : une question
 *   qui porte sur eux est traitée par le moteur intégré, sur le serveur, et les autres questions lui
 *   sont posées sur un contexte dont ils ont été retirés.
 */
export async function* askArchivesStream(reader: AskReader, question: string, access: AskAccess): AsyncGenerator<AskStreamEvent> {
  if (!access.conventions && asksAboutConventions(question)) {
    yield { type: "result", result: { answer: CONVENTIONS_RESERVED, citations: [], source: "modele", engine: "modele", restricted: true } };
    return;
  }
  const [allEvents, communities, documents] = await Promise.all([reader.listEvents(), reader.listCommunities(), reader.listDocuments()]);
  const [alerts, conventions] = access.conventions ? await Promise.all([reader.getConventionAlerts(), reader.listConventions()]) : [[], null];
  const events = allEvents.filter((e) => e.status !== "a-valider");
  const corpus = buildCorpus(events, communities, documents, conventions);
  const hits = searchCorpus(question, corpus, SEARCH_LIMIT);
  const fallback = () =>
    neutralizeDeep(answerFromArchives({ question, hits, events, communities, conventions: conventions ?? [], documents, alerts, today: todayIso() }));

  const confidentialIds = new Set(documents.filter(isConfidentialDocument).map((d) => d.id));
  const isConfidentialHit = (h: SearchHit) => h.item.type === "convention" || (h.item.type === "document" && confidentialIds.has(h.item.id));
  // La question relève du confidentiel si elle nomme les conventions, ou si sa meilleure réponse est une
  // convention ou un document confidentiel. Sinon le modèle externe répond, sur un contexte dont ils sont retirés.
  const confidential = asksAboutConventions(question) || hits.some((h) => h.score === hits[0].score && isConfidentialHit(h));
  const resolved = getLanguageModel();
  if (!resolved || confidential) {
    yield { type: "result", result: { ...fallback(), engine: "modele", ...(resolved && confidential ? { warning: CONFIDENTIAL_KEPT_LOCAL } : {}) } };
    return;
  }

  // Contexte transmis au modèle externe : ni convention, ni document confidentiel, ni coordonnée de référent.
  const today = todayIso();
  const safeDocuments = documents.filter((d) => !confidentialIds.has(d.id));
  const safeCommunities = communities.map((c) => projectCommunity(c, "public"));
  const safeCorpus = buildCorpus(events, safeCommunities, safeDocuments, null);
  const sources = selectSources(question, safeCorpus, searchCorpus(question, safeCorpus, SEARCH_LIMIT), events, today);
  const context = formatSources(sources);
  const overview = buildOverview({ events, communities: safeCommunities, documents: safeDocuments, conventions: null, alerts: [] }, today);
  let failure: unknown;
  for (const { remainingMs, patient } of attempts(resolved)) {
    // Sans premier mot dans le délai, la tentative est abandonnée et la question relancée.
    const silence = new AbortController();
    const firstWord = resolved.retry && !patient ? setTimeout(() => silence.abort(new Error("Aucun mot reçu du modèle dans le délai accordé.")), resolved.retry.firstChunkMs) : undefined;
    let streamError: unknown;
    try {
      const run = streamText({
        ...callSettings(resolved, ASK_MAX_TOKENS),
        timeout: remainingMs,
        abortSignal: silence.signal,
        system: SYSTEM_BASE + " " + askInstructions(today, question),
        prompt: "Vue d'ensemble :\n" + overview + "\n\nFiches numérotées :\n" + (context || "(aucune)") + "\n\nQuestion : " + question,
        onError: ({ error }) => {
          streamError = error;
        },
      });
      let raw = "";
      let shown = "";
      for await (const chunk of run.textStream) {
        clearTimeout(firstWord);
        raw += chunk;
        const visible = neutralCurrency(liveText(raw));
        if (visible !== shown) {
          shown = visible;
          yield { type: "delta", text: visible };
        }
      }
      const full = await run.text;
      // Une erreur du fournisseur en cours de flux ne lève rien : sans ce contrôle, un début de réponse passerait pour une réponse complète.
      if (streamError) throw streamError;
      if (!full.trim()) throw new Error("Réponse vide.");
      // Les renvois [n] du modèle suivent l'ordre du contexte ; la liste affichée est numérotée dans l'ordre de leur mention.
      const { answer: rawAnswer, order } = renumberCitations(full, sources.length);
      const answer = neutralCurrency(rawAnswer);
      // Seules les fiches effectivement citées sont listées (aucune source de remplissage).
      yield { type: "result", result: { answer, citations: order.map((n) => toCitation(sources[n - 1])), source: "ia", engine: "ia" } };
      return;
    } catch (error) {
      // L'erreur du fournisseur dit pourquoi le flux n'a rien produit : elle prime sur l'erreur générique qui s'ensuit.
      failure = streamError ?? error;
      if (isFinal(failure)) break;
    } finally {
      clearTimeout(firstWord);
    }
  }
  yield { type: "result", result: { ...fallback(), engine: "modele", warning: warn(failure) } };
}

export async function askArchives(reader: AskReader, question: string, access: AskAccess): Promise<AskOutcome> {
  for await (const event of askArchivesStream(reader, question, access)) if (event.type === "result") return event.result;
  throw new Error("Aucune réponse produite.");
}

/* 2. Bilan post-événement */

function describeEvent(event: Event, communities: Community[], documents: DocumentRecord[]) {
  const partners = communities.filter((c) => event.communityIds.includes(c.id)).map((c) => c.name);
  return [
    `Titre : ${event.title}`,
    `Catégorie : ${CATEGORY_LABELS[event.category]}`,
    `Dates : du ${event.startDate} au ${event.endDate}`,
    `Espace : ${SPACES[event.space].label}${event.venue ? ` (${event.venue})` : ""}`,
    `Public attendu : ${event.expectedAttendees ?? "non renseigné"}`,
    `Participants réels : ${event.actualAttendees ?? "non renseigné"}`,
    `Partenaires : ${partners.join(", ") || "aucun"}`,
    `Présentation : ${event.summary}`,
    `Notes de l'équipe : ${event.notes || "aucune"}`,
    ...documents.map((d) => `Document lié « ${d.title} » :\n${d.rawText.slice(0, 2500)}`),
  ].join("\n");
}

export async function generateEventReport(
  repo: Repository,
  eventId: string,
  save: boolean,
): Promise<{ event: Event; report: EventReport } & WithEngine> {
  const event = await repo.getEvent(eventId);
  if (!event) throw new Error("NOT_FOUND");
  const [communities, linked] = await Promise.all([repo.listCommunities(), repo.listDocuments({ eventId: event.id })]);
  // Un document confidentiel rattaché à l'événement n'est jamais joint à la demande envoyée au modèle externe.
  const documents = linked.filter((d) => !isConfidentialDocument(d));

  let report: EventReport;
  let engine: WithEngine["engine"] = "modele";
  let warning: string | undefined;
  const upcoming = isUpcomingEvent(event, todayIso());
  const resolved = getLanguageModel();
  if (resolved) {
    try {
      const { output } = await withRetries(resolved, (timeout) =>
        generateText({
          ...callSettings(resolved, STRUCTURED_MAX_TOKENS),
          timeout,
          system: `${SYSTEM_BASE} Tu rédiges le bilan post-événement destiné à la direction de l'IFT et à ses partenaires.${upcoming ? " Cet événement n'a pas encore eu lieu : rédige un bilan prévisionnel (note de cadrage), au présent et au futur, sans rien présenter comme réalisé." : ""}`,
          prompt: `Rédige le bilan ${upcoming ? "prévisionnel " : ""}structuré de cet événement.\n\n${describeEvent(event, communities, documents)}`,
          output: Output.object({ schema: eventReportContentSchema }),
        }),
      );
      report = { ...output, generatedAt: new Date().toISOString(), source: "ia" };
      engine = "ia";
    } catch (error) {
      warning = warn(error);
      report = buildReportFromEvent(event, communities);
    }
  } else {
    report = buildReportFromEvent(event, communities);
  }

  report = neutralizeDeep(report);
  const saved = save ? ((await repo.updateEvent(event.id, { report })) ?? event) : { ...event, report };
  return { event: saved, report, engine, warning };
}

/* 3. Extraction et ingestion documentaire */

export interface ExtractionOutcome extends WithEngine {
  /** Vrai si le texte analysé relève d'une convention ou d'un document confidentiel. */
  confidential: boolean;
  extracted: ExtractedData;
  detection: Omit<IngestionDetection, "communities"> & { communities: { id: string; name: string }[] };
  document: DocumentRecord | null;
  createdEvent: Event | null;
}

export interface ExtractionRequest {
  text?: string;
  documentId?: string;
  save?: boolean;
  createRecord?: boolean;
  documentType?: DocumentType;
  eventId?: string;
  title?: string;
  /** Diffusion du document créé (ignorée pour une convention, toujours confidentielle). */
  visibility?: DocumentVisibility;
  /**
   * Autorise l'envoi d'une convention ou d'un document confidentiel au modèle externe.
   * La route ne le positionne qu'après autorisation explicite et justification consignée au journal.
   */
  confidentialTransfer?: boolean;
}

export const CONFIDENTIAL_EXTRACTION_LOCAL =
  "Document confidentiel : analyse faite par le moteur intégré, sans envoi au modèle de langage externe.";

/** Type retenu pour un texte déposé sans type explicite. */
export function inferDocumentType(text: string): DocumentType {
  return /convention/i.test(text) ? "convention" : /compte rendu/i.test(text) ? "compte-rendu" : "fiche";
}

export async function extractDocument(repo: Repository, req: ExtractionRequest): Promise<ExtractionOutcome> {
  let document = req.documentId ? await repo.getDocument(req.documentId) : null;
  if (req.documentId && !document) throw new Error("NOT_FOUND");
  const text = document?.rawText ?? req.text ?? "";
  const type = document?.type ?? req.documentType ?? inferDocumentType(text);
  const confidential = isConfidentialDocument(document ?? { type, visibility: req.visibility });

  let extracted: ExtractedData;
  let engine: WithEngine["engine"] = "modele";
  let warning: string | undefined;
  const resolved = getLanguageModel();
  if (resolved && confidential && !req.confidentialTransfer) {
    warning = CONFIDENTIAL_EXTRACTION_LOCAL;
    extracted = extractFromText(text);
  } else if (resolved) {
    try {
      const { output } = await withRetries(resolved, (timeout) =>
        generateText({
          ...callSettings(resolved, STRUCTURED_MAX_TOKENS),
          timeout,
          system: `${SYSTEM_BASE} Tu extrais les informations d'une convention, d'un compte rendu ou d'un programme. Dates au format AAAA-MM-JJ, montants sous forme de nombres, sans devise. Laisse null ou une liste vide ce qui n'apparaît pas dans le texte. Recopie l'objet tel qu'il est écrit, sans ajouter de point final.`,
          prompt: text,
          output: Output.object({ schema: extractedContentSchema }),
        }),
      );
      extracted = { ...output, source: "ia" };
      engine = "ia";
    } catch (error) {
      warning = warn(error);
      extracted = extractFromText(text);
    }
  } else {
    extracted = extractFromText(text);
  }

  extracted = neutralizeDeep(extracted);
  const communities = await repo.listCommunities();
  const detection = detectIngestionLinks(text, extracted, communities);
  let createdEvent: Event | null = null;
  const linkedEvent = req.eventId ? await repo.getEvent(req.eventId) : null;
  if (req.eventId && !linkedEvent) throw new Error("NOT_FOUND");

  if (req.createRecord && !linkedEvent) {
    const start = detection.startDate ?? todayIso();
    createdEvent = await repo.createEvent({
      title: req.title?.trim() || detection.title || "Fiche à compléter",
      category: detection.category,
      startDate: start,
      endDate: detection.endDate && detection.endDate >= start ? detection.endDate : start,
      space: detection.space ?? "ift",
      venue: detection.space ? SPACES[detection.space].label : "",
      status: "a-valider",
      expectedAttendees: null,
      actualAttendees: null,
      budget: extracted.moyens.reduce((s, m) => s + (m.montant ?? 0), 0) || null,
      summary: extracted.objet,
      notes: "Fiche créée automatiquement à partir d'un document déposé. À relire avant publication.",
      communityIds: detection.communities.map((c) => c.id),
    });
  }

  const eventLink = linkedEvent ?? createdEvent;
  if (document && req.save) {
    document = await repo.updateDocument(document.id, { extractedData: extracted, ...(eventLink ? { eventId: eventLink.id } : {}) });
  } else if (!document && (req.save || req.createRecord)) {
    document = await repo.createDocument({
      title: req.title?.trim() || detection.title || "Document déposé",
      type,
      ...(type !== "convention" && req.visibility ? { visibility: req.visibility } : {}),
      date: extracted.dateSignature ?? todayIso(),
      rawText: text,
      ...(eventLink ? { eventId: eventLink.id } : {}),
      ...((linkedEvent?.communityIds[0] ?? detection.communities[0]?.id) ? { communityId: linkedEvent?.communityIds[0] ?? detection.communities[0].id } : {}),
    });
    document = await repo.updateDocument(document.id, { extractedData: extracted });
  }

  return {
    confidential,
    extracted,
    detection: { ...detection, communities: detection.communities.map((c) => ({ id: c.id, name: c.name })) },
    document,
    createdEvent,
    engine,
    warning,
  };
}

/* 4. Proposition de fiche convention — rien n'est enregistré */

const MANUAL_CONVENTION = "Service de lecture indisponible. Renseignez la fiche à la main.";
export const CONVENTION_TRANSFER_REQUIRED =
  "La lecture automatique d'une convention passe par un modèle de langage externe : elle n'a lieu qu'avec votre autorisation et une justification. Renseignez la fiche à la main, ou autorisez la lecture.";

export interface ConventionProposal {
  fields: ConventionDraft;
  /** Vrai lorsqu'au moins un champ a été reconnu. */
  filled: boolean;
  warning?: string;
}

/**
 * Propose les champs d'une convention à partir du texte d'un document.
 * Le texte n'est envoyé au modèle externe que si `externalTransfer` est vrai (autorisation explicite
 * et justification, consignées par la route). Sans modèle disponible, ou si la lecture échoue,
 * les champs restent vides. Aucune fiche n'est créée.
 */
export async function proposeConvention(repo: Repository, text: string, options: { externalTransfer: boolean }): Promise<ConventionProposal> {
  const trimmed = text.trim().slice(0, 40_000);
  if (trimmed.length < 40) {
    return { fields: emptyConventionDraft(), filled: false, warning: "Le document ne contient pas assez de texte. Renseignez la fiche à la main." };
  }
  if (!getLanguageModel()) {
    return { fields: emptyConventionDraft(), filled: false, warning: MANUAL_CONVENTION };
  }
  if (!options.externalTransfer) {
    return { fields: emptyConventionDraft(), filled: false, warning: CONVENTION_TRANSFER_REQUIRED };
  }
  try {
    const outcome = await extractDocument(repo, { text: trimmed, save: false, createRecord: false, documentType: "convention", confidentialTransfer: true });
    if (outcome.engine !== "ia") return { fields: emptyConventionDraft(), filled: false, warning: MANUAL_CONVENTION };
    const fields = conventionFieldsFromExtraction(outcome.extracted, outcome.detection.communities, trimmed);
    return { fields, filled: draftHasValues(fields) };
  } catch (error) {
    console.error(error);
    return { fields: emptyConventionDraft(), filled: false, warning: MANUAL_CONVENTION };
  }
}
