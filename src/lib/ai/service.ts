import "server-only";
import { generateText, Output, streamText } from "ai";
import { todayIso } from "../dates";
import { CATEGORY_LABELS, SPACES } from "../labels";
import type { Repository } from "../repository/types";
import { eventReportContentSchema, extractedContentSchema } from "../schemas";
import { neutralCurrency, neutralizeDeep } from "../text";
import type { AskResult, Community, DocumentRecord, DocumentType, Event, EventReport, ExtractedData } from "../types";
import { answerFromArchives, buildReportFromEvent, isUpcomingEvent, detectIngestionLinks, extractFromText, type IngestionDetection } from "./fallback";
import { liveText, renumberCitations } from "./citations";
import { getLanguageModel } from "./model";
import { monthEventHits } from "./month";
import { buildCorpus, searchCorpus, toCitation, type SearchHit } from "./retrieval";

const TIMEOUT_MS = 25_000;
/** Nombre de fiches issues de la recherche lexicale transmises au modèle. */
const SEARCH_LIMIT = 8;
/** Fiches de recherche ajoutées aux fiches d'un mois demandé. */
const EXTRA_SOURCES_FOR_MONTH = 0;
/** Plafond de fiches transmises au modèle. */
const MAX_SOURCES = 24;
/** Longueur maximale du texte de chaque fiche dans le contexte. */
const CONTEXT_CHARS = 900;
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

  // Question sur un mois : toutes les fiches du mois d'abord (ordre chronologique), puis quelques résultats de la recherche.
  const monthHits = monthEventHits(question, events, corpus, todayIso());
  const seen = new Set(monthHits.map((h) => h.item.id));
  const base = hits.length ? hits : searchCorpus("événement", corpus, 6);
  const others = base.filter((h) => !seen.has(h.item.id)).slice(0, monthHits.length ? EXTRA_SOURCES_FOR_MONTH : SEARCH_LIMIT);
  const sources: SearchHit[] = [...monthHits, ...others].slice(0, Math.max(MAX_SOURCES, monthHits.length));

  const context = sources.map((h, i) => "[" + (i + 1) + "] (" + h.item.type + ") " + h.item.title + "\n" + h.item.text.slice(0, CONTEXT_CHARS)).join("\n\n");
  const alertText = alerts.map((a) => "- " + a.conventionTitle + " (" + a.communityName + ") : échéance " + a.endDate + " (" + a.daysLeft + " jours)").join("\n");
  try {
    const run = streamText({
      model: resolved.model,
      timeout: TIMEOUT_MS,
      maxOutputTokens: ASK_MAX_TOKENS,
      system: SYSTEM_BASE + " Réponds à la question à partir des fiches numérotées, en texte brut (ni Markdown, ni gras), de façon concise. Cite chaque fiche utilisée par son numéro entre crochets, par exemple [2], un seul numéro par crochet, placé à la fin de la phrase ou de l'élément qu'il appuie (jamais en début de ligne). Pour une question de liste (événements d'un mois, partenaires, conventions…), énumère TOUTES les fiches correspondantes du contexte, par ordre chronologique, sans en omettre, une ligne par élément (titre et date en toutes lettres, par exemple « 12 décembre 2026 », jamais au format AAAA-MM-JJ, sans détail superflu), sans bloc de renvois dans l'introduction, et ne dis jamais qu'il n'y en a pas d'autres alors que d'autres fiches correspondent. N'évoque que les fiches qui répondent à la question. Si les fiches ne permettent pas de répondre, dis-le simplement. Nous sommes le " + todayIso() + ".",
      prompt: "Fiches :\n" + (context || "(aucune)") + "\n\nConventions arrivant à échéance sous 60 jours :\n" + (alertText || "(aucune)") + "\n\nQuestion : " + question,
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
    const list = order.length ? order : sources.slice(0, 3).map((_, i) => i + 1);
    yield { type: "result", result: { answer, citations: list.map((n) => toCitation(sources[n - 1])), source: "ia", engine: "ia" } };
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
        system: `${SYSTEM_BASE} Tu extrais les informations d'une convention, d'un compte rendu ou d'un programme. Dates au format AAAA-MM-JJ, montants sous forme de nombres, sans devise. Laisse null ou une liste vide ce qui n'apparaît pas dans le texte.`,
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
