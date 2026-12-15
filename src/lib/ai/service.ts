import "server-only";
import { generateText, Output, streamText } from "ai";
import { todayIso } from "../dates";
import { CATEGORY_LABELS, SPACES } from "../labels";
import type { Repository } from "../repository/types";
import { conventionFieldsFromExtraction, draftHasValues, emptyConventionDraft, type ConventionDraft } from "../convention-proposal";
import { eventReportContentSchema, extractedContentSchema } from "../schemas";
import { neutralCurrency, neutralizeDeep } from "../text";
import type { AskResult, Community, DocumentRecord, DocumentType, Event, EventReport, ExtractedData } from "../types";
import { answerFromArchives, buildReportFromEvent, isUpcomingEvent, detectIngestionLinks, extractFromText, type IngestionDetection } from "./fallback";
import { liveText, renumberCitations } from "./citations";
import { getLanguageModel } from "./model";
import { askInstructions, buildOverview, formatAlerts, formatSources, SEARCH_LIMIT, selectSources } from "./context";
import { buildCorpus, searchCorpus, toCitation } from "./retrieval";

const TIMEOUT_MS = 25_000;
/** Longueur maximale d'un bilan ou d'une extraction structurés (en jetons). */
const STRUCTURED_MAX_TOKENS = 1600;
/** Longueur maximale d'une réponse (en jetons). */
const ASK_MAX_TOKENS = 700;

const SYSTEM_BASE =
  "Tu travailles pour l'Institut Français du Togo (Lomé). Tu rédiges en français institutionnel, clair et sobre, avec la typographie française (« », espaces insécables). Tu n'inventes jamais de chiffres, de noms ou de dates : tu t'appuies uniquement sur les données fournies. Pour un montant, écris « francs », sans abréviation de devise.";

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

export type AskStreamEvent = { type: "delta"; text: string } | { type: "result"; result: AskResult & WithEngine };

/**
 * Recherche sourcée, émise au fil de l'eau : le texte s'affiche dès les premiers mots (sans renvois [n]),
 * puis le résultat final arrive avec les renvois renumérotés sur la liste des sources.
 */
export async function* askArchivesStream(repo: Repository, question: string): AsyncGenerator<AskStreamEvent> {
  const [allEvents, communities, documents, alerts, conventions] = await Promise.all([
    repo.listEvents(),
    repo.listCommunities(),
    repo.listDocuments(),
    repo.getConventionAlerts(),
    repo.listConventions(),
  ]);
  const events = allEvents.filter((e) => e.status !== "a-valider");
  const corpus = buildCorpus(events, communities, documents, conventions);
  const hits = searchCorpus(question, corpus, SEARCH_LIMIT);
  const fallback = () => neutralizeDeep(answerFromArchives({ question, hits, events, communities, conventions, documents, alerts, today: todayIso() }));

  const resolved = getLanguageModel();
  if (!resolved) {
    yield { type: "result", result: { ...fallback(), engine: "modele" } };
    return;
  }

  const today = todayIso();
  const sources = selectSources(question, corpus, hits, events, today);
  const context = formatSources(sources);
  const overview = buildOverview({ events, communities, documents, conventions, alerts }, today);
  const alertText = formatAlerts(alerts);
  try {
    const run = streamText({
      model: resolved.model,
      timeout: TIMEOUT_MS,
      maxOutputTokens: ASK_MAX_TOKENS,
      system: SYSTEM_BASE + " " + askInstructions(today),
      prompt: "Vue d'ensemble :\n" + overview + "\n\nFiches numérotées :\n" + (context || "(aucune)") + "\n\nConventions arrivant à échéance sous 60 jours :\n" + (alertText || "(aucune)") + "\n\nQuestion : " + question,
    });
    let raw = "";
    let shown = "";
    for await (const chunk of run.textStream) {
      raw += chunk;
      const visible = neutralCurrency(liveText(raw));
      if (visible !== shown) {
        shown = visible;
        yield { type: "delta", text: visible };
      }
    }
    // Lève l'erreur éventuelle du fournisseur (le flux se termine sinon silencieusement).
    const full = await run.text;
    if (!full.trim()) throw new Error("Réponse vide.");
    // Les renvois [n] du modèle suivent l'ordre du contexte ; la liste affichée est numérotée dans l'ordre de leur mention.
    const { answer: rawAnswer, order } = renumberCitations(full, sources.length);
    const answer = neutralCurrency(rawAnswer);
    // Seules les fiches effectivement citées sont listées (aucune source de remplissage).
    yield { type: "result", result: { answer, citations: order.map((n) => toCitation(sources[n - 1])), source: "ia", engine: "ia" } };
  } catch (error) {
    yield { type: "result", result: { ...fallback(), engine: "modele", warning: warn(error) } };
  }
}

export async function askArchives(repo: Repository, question: string): Promise<AskResult & WithEngine> {
  for await (const event of askArchivesStream(repo, question)) if (event.type === "result") return event.result;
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
  const [communities, documents] = await Promise.all([repo.listCommunities(), repo.listDocuments({ eventId: event.id })]);

  let report: EventReport;
  let engine: WithEngine["engine"] = "modele";
  let warning: string | undefined;
  const upcoming = isUpcomingEvent(event, todayIso());
  const resolved = getLanguageModel();
  if (resolved) {
    try {
      const { output } = await generateText({
        model: resolved.model,
        timeout: TIMEOUT_MS,
        maxOutputTokens: STRUCTURED_MAX_TOKENS,
        system: `${SYSTEM_BASE} Tu rédiges le bilan post-événement destiné à la direction de l'IFT et à ses partenaires.${upcoming ? " Cet événement n'a pas encore eu lieu : rédige un bilan prévisionnel (note de cadrage), au présent et au futur, sans rien présenter comme réalisé." : ""}`,
        prompt: `Rédige le bilan ${upcoming ? "prévisionnel " : ""}structuré de cet événement.\n\n${describeEvent(event, communities, documents)}`,
        output: Output.object({ schema: eventReportContentSchema }),
      });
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
}

export async function extractDocument(repo: Repository, req: ExtractionRequest): Promise<ExtractionOutcome> {
  let document = req.documentId ? await repo.getDocument(req.documentId) : null;
  if (req.documentId && !document) throw new Error("NOT_FOUND");
  const text = document?.rawText ?? req.text ?? "";

  let extracted: ExtractedData;
  let engine: WithEngine["engine"] = "modele";
  let warning: string | undefined;
  const resolved = getLanguageModel();
  if (resolved) {
    try {
      const { output } = await generateText({
        model: resolved.model,
        timeout: TIMEOUT_MS,
        maxOutputTokens: STRUCTURED_MAX_TOKENS,
        system: `${SYSTEM_BASE} Tu extrais les informations d'une convention, d'un compte rendu ou d'un programme. Dates au format AAAA-MM-JJ, montants sous forme de nombres, sans devise. Laisse null ou une liste vide ce qui n'apparaît pas dans le texte. Recopie l'objet tel qu'il est écrit, sans ajouter de point final.`,
        prompt: text,
        output: Output.object({ schema: extractedContentSchema }),
      });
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
      type: req.documentType ?? (/convention/i.test(text) ? "convention" : /compte rendu/i.test(text) ? "compte-rendu" : "fiche"),
      date: extracted.dateSignature ?? todayIso(),
      rawText: text,
      ...(eventLink ? { eventId: eventLink.id } : {}),
      ...((linkedEvent?.communityIds[0] ?? detection.communities[0]?.id) ? { communityId: linkedEvent?.communityIds[0] ?? detection.communities[0].id } : {}),
    });
    document = await repo.updateDocument(document.id, { extractedData: extracted });
  }

  return {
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

export interface ConventionProposal {
  fields: ConventionDraft;
  /** Vrai lorsqu'au moins un champ a été reconnu. */
  filled: boolean;
  warning?: string;
}

/**
 * Propose les champs d'une convention à partir du texte d'un document.
 * Sans modèle disponible, ou si la lecture échoue, les champs restent vides.
 * Aucune fiche n'est créée.
 */
export async function proposeConvention(repo: Repository, text: string): Promise<ConventionProposal> {
  const trimmed = text.trim().slice(0, 40_000);
  if (trimmed.length < 40) {
    return { fields: emptyConventionDraft(), filled: false, warning: "Le document ne contient pas assez de texte. Renseignez la fiche à la main." };
  }
  if (!getLanguageModel()) {
    return { fields: emptyConventionDraft(), filled: false, warning: MANUAL_CONVENTION };
  }
  try {
    const outcome = await extractDocument(repo, { text: trimmed, save: false, createRecord: false, documentType: "convention" });
    if (outcome.engine !== "ia") return { fields: emptyConventionDraft(), filled: false, warning: MANUAL_CONVENTION };
    const fields = conventionFieldsFromExtraction(outcome.extracted, outcome.detection.communities, trimmed);
    return { fields, filled: draftHasValues(fields) };
  } catch (error) {
    console.error(error);
    return { fields: emptyConventionDraft(), filled: false, warning: MANUAL_CONVENTION };
  }
}
