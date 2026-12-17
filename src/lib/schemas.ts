import { z } from "zod";
import { POSTER_ID_PATTERN, POSTER_MAX_DIMENSION } from "./poster";
import { EVENT_TIME_ERROR, sameDayEndFollowsStart } from "./schedule";
import { COMMUNITY_LINK_KINDS } from "./types";
import type {
  Community,
  Convention,
  DocumentRecord,
  Event,
  EventReport,
  ExtractedData,
  SyncLog,
} from "./types";

// Messages de validation en français.
z.config(z.locales.fr());

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date attendue au format AAAA-MM-JJ.");
const timeSchema = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, "Heure attendue au format HH:MM.");
const isoDateTime = z.string().datetime({ offset: true, message: "Horodatage ISO 8601 attendu." });
const slug = z
  .string()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Identifiant d'URL invalide (minuscules, chiffres et tirets).");

/** Adresse web publique : http(s) uniquement, pour qu'aucun autre schéma d'URL ne soit rendu en lien. */
const httpUrl = z.string().max(500).regex(/^https?:\/\/[^\s<>"']+$/i, "Adresse web invalide (https://…).");
const optionalHttpUrl = z.union([z.literal(""), httpUrl]).nullable().optional();

export const eventCategorySchema = z.enum([
  "spectacle",
  "musique",
  "arts-visuels",
  "cinema",
  "debat-idees",
  "numerique",
  "litterature",
  "education",
  "festival",
  "entrepreneuriat",
]);

export const eventStatusSchema = z.enum(["a-valider", "brouillon", "planifie", "confirme", "termine", "annule"]);

export const iftSpaceSchema = z.enum([
  "ift",
  "mediatheque",
  "scene-jimi-hope",
  "jardins",
  "salle-conference",
  "salle-bleue",
  "petite-salle",
  "magic-mirrors",
  "hors-les-murs",
]);

export const eventReportSchema = z.object({
  syntheseExecutive: z.string().min(1).describe("Synthèse exécutive en 3 à 5 phrases, ton institutionnel."),
  chiffresCles: z
    .array(z.object({ libelle: z.string(), valeur: z.string() }))
    .describe("4 à 6 indicateurs chiffrés (fréquentation, taux de remplissage, budget, partenaires…)."),
  pointsForts: z.array(z.string()).describe("3 à 5 points forts concrets."),
  axesAmelioration: z.array(z.string()).describe("2 à 4 axes d'amélioration concrets."),
  retombeesPartenaires: z.array(z.string()).describe("Retombées pour les communautés partenaires."),
  recommandations: z.array(z.string()).describe("3 à 5 recommandations opérationnelles pour la prochaine édition."),
  generatedAt: isoDateTime,
  source: z.enum(["ia", "modele", "manuel"]),
}) satisfies z.ZodType<EventReport>;

/** Partie du bilan produite par le modèle (sans métadonnées). */
export const eventReportContentSchema = eventReportSchema.omit({ generatedAt: true, source: true });

export const eventSchema = z.object({
  id: z.string().min(1),
  slug,
  title: z.string().min(3).max(160),
  category: eventCategorySchema,
  startDate: isoDate,
  endDate: isoDate,
  startTime: timeSchema.nullable().optional(),
  endTime: timeSchema.nullable().optional(),
  space: iftSpaceSchema,
  venue: z.string().max(160),
  status: eventStatusSchema,
  expectedAttendees: z.number().int().nonnegative().nullable().optional(),
  actualAttendees: z.number().int().nonnegative().nullable().optional(),
  participants: z
    .array(z.object({ name: z.string().trim().min(1).max(160), organisation: z.string().trim().max(160).nullable().optional(), community: z.string().trim().max(160).nullable().optional() }))
    .max(3000)
    .nullable()
    .optional(),
  budget: z.number().int().nonnegative().nullable().optional(),
  impactNote: z.string().max(2000).nullable().optional(),
  speakers: z
    .array(z.object({ name: z.string().trim().min(2).max(120), role: z.string().trim().max(200).nullable().optional(), consent: z.boolean() }))
    .max(40)
    .nullable()
    .optional(),
  practicalInfo: z.string().max(2000).nullable().optional(),
  infoUrl: optionalHttpUrl,
  poster: z
    .object({
      id: z.string().regex(POSTER_ID_PATTERN),
      width: z.number().int().positive().max(POSTER_MAX_DIMENSION),
      height: z.number().int().positive().max(POSTER_MAX_DIMENSION),
    })
    .nullable()
    .optional(),
  summary: z.string().max(2000),
  notes: z.string().max(8000),
  report: eventReportSchema.nullable(),
  communityIds: z.array(z.string()),
  notionPageId: z.string().nullable(),
  syncedAt: isoDateTime.nullable(),
}) satisfies z.ZodType<Event>;

const eventDateOrder = {
  message: "La date de fin doit suivre la date de début.",
  path: ["endDate"],
};
const eventTimeOrder = { message: EVENT_TIME_ERROR, path: ["endTime"] };

export const eventInputSchema = eventSchema
  .omit({ id: true, report: true, notionPageId: true, syncedAt: true })
  .extend({ slug: slug.optional() })
  .refine((e) => e.endDate >= e.startDate, eventDateOrder)
  .refine((e) => sameDayEndFollowsStart(e), eventTimeOrder);

export const eventPatchSchema = eventSchema
  .omit({ id: true })
  .partial()
  .refine((e) => !e.startDate || !e.endDate || e.endDate >= e.startDate, eventDateOrder)
  .refine((e) => sameDayEndFollowsStart(e), eventTimeOrder);

export const conventionStatusSchema = z.enum(["signee", "en-cours", "a-renouveler", "expiree"]);

export const partnershipStatusSchema = z.enum(["actif", "en-pause", "a-relancer"]);

export const communitySchema = z.object({
  id: z.string().min(1),
  slug,
  name: z.string().min(2).max(160),
  domain: z.string().min(2).max(120),
  contactName: z.string().max(120).nullable().optional(),
  contactRole: z.string().max(120).nullable().optional(),
  memberCount: z.number().int().nonnegative().nullable().optional(),
  description: z.string().max(2000),
  eventsCount: z.number().int().nonnegative(),
  notionPageId: z.string().nullable(),
  partnershipStatus: partnershipStatusSchema.nullable().optional(),
  contactEmail: z.union([z.literal(""), z.string().email("Adresse e-mail invalide.")]).nullable().optional(),
  website: optionalHttpUrl,
  themes: z.array(z.string().trim().min(2).max(40)).max(12).nullable().optional(),
  publicEmail: z.union([z.literal(""), z.string().email("Adresse e-mail invalide.")]).nullable().optional(),
  links: z.array(z.object({ kind: z.enum(COMMUNITY_LINK_KINDS), url: httpUrl })).max(10).nullable().optional(),
  highlights: z.array(z.string().trim().min(3).max(300)).max(20).nullable().optional(),
  iftPartner: z.boolean().nullable().optional(),
}) satisfies z.ZodType<Community>;

export const communityInputSchema = communitySchema
  .omit({ id: true, eventsCount: true, notionPageId: true })
  .extend({ slug: slug.optional() });

export const communityPatchSchema = communitySchema.omit({ id: true }).partial();

export const conventionSchema = z.object({
  id: z.string().min(1),
  communityId: z.string().min(1, "Choisissez la communauté partenaire."),
  title: z.string().trim().min(3, "Indiquez l'objet de la convention (3 caractères au moins).").max(200),
  signedAt: isoDate.nullable(),
  endDate: isoDate.nullable(),
  status: conventionStatusSchema,
  summary: z.string().max(4000),
  createdAt: isoDateTime,
}) satisfies z.ZodType<Convention>;

const conventionDates = (c: { signedAt?: string | null; endDate?: string | null }) => !c.signedAt || !c.endDate || c.endDate >= c.signedAt;
const conventionDatesIssue = { message: "L'échéance doit suivre la date de signature.", path: ["endDate"] };

export const conventionInputSchema = conventionSchema
  .omit({ id: true, createdAt: true })
  .extend({ signedAt: isoDate.nullable().optional().default(null), endDate: isoDate.nullable().optional().default(null), summary: z.string().max(4000).optional().default("") })
  .refine(conventionDates, conventionDatesIssue);

export const conventionPatchSchema = conventionSchema.omit({ id: true, createdAt: true }).partial().refine(conventionDates, conventionDatesIssue);

export const conventionFiltersSchema = z.object({
  status: conventionStatusSchema.optional(),
  communityId: z.string().trim().optional(),
});

/**
 * Autorisation d'envoyer un document confidentiel (convention) au modèle de langage externe :
 * accord explicite et justification, conservés au journal d'audit.
 */
export const externalAiSchema = z.object({
  authorized: z.literal(true, "Cochez l'autorisation d'envoi au modèle externe."),
  justification: z.string().trim().min(10, "Justifiez l'envoi en 10 caractères au moins.").max(300),
});

/** Texte déjà extrait d'une convention : la proposition ne crée aucune fiche. */
export const conventionProposeSchema = z.object({
  text: z.string().trim().min(40, "40 caractères minimum.").max(40000),
  externalAi: externalAiSchema.optional(),
});

export const documentTypeSchema = z.enum(["convention", "compte-rendu", "bilan", "fiche"]);
export const documentVisibilitySchema = z.enum(["public", "interne", "confidentiel"]);

export const extractedDataSchema = z.object({
  objet: z.string().describe("Objet du document, recopié tel qu'il est écrit, sans point final ajouté."),
  parties: z
    .array(z.object({ nom: z.string(), role: z.string() }))
    .describe("Parties signataires ou participantes, avec leur rôle."),
  dateSignature: isoDate.nullable().describe("Date de signature au format AAAA-MM-JJ, ou null."),
  periode: z.object({ debut: isoDate.nullable(), fin: isoDate.nullable() }),
  engagementsIft: z.array(z.string()).describe("Engagements de l'Institut Français du Togo."),
  engagementsPartenaire: z.array(z.string()).describe("Engagements du ou des partenaires."),
  moyens: z
    .array(z.object({ description: z.string(), montant: z.number().nullable() }))
    .describe("Moyens matériels, humains et budgétaires ; montants sous forme de nombres, sans devise."),
  echeances: z
    .array(z.object({ date: isoDate.nullable(), libelle: z.string() }))
    .describe("Échéances et jalons datés."),
  pointsVigilance: z.array(z.string()).describe("Clauses sensibles, risques ou éléments manquants."),
  source: z.enum(["ia", "modele"]),
}) satisfies z.ZodType<ExtractedData>;

export const extractedContentSchema = extractedDataSchema.omit({ source: true });

export const documentRecordSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(3).max(200),
  type: documentTypeSchema,
  eventId: z.string().optional(),
  communityId: z.string().optional(),
  date: isoDate,
  rawText: z.string().min(1).max(40000),
  extractedData: extractedDataSchema.optional(),
  visibility: documentVisibilitySchema.optional(),
}) satisfies z.ZodType<DocumentRecord>;

export const documentInputSchema = documentRecordSchema.omit({ id: true, extractedData: true });
export const documentPatchSchema = documentRecordSchema.omit({ id: true }).partial();

export const syncLogSchema = z.object({
  id: z.string().min(1),
  direction: z.enum(["import", "export"]),
  target: z.string(),
  status: z.enum(["succes", "simule", "echec"]),
  itemsCount: z.number().int().nonnegative(),
  timestamp: isoDateTime,
  detail: z.string(),
}) satisfies z.ZodType<SyncLog>;

/* Corps des requêtes API */

export const askRequestSchema = z.object({
  question: z.string().trim().min(3, "Posez une question d'au moins 3 caractères.").max(600),
  /** Réponse émise au fil de l'eau (lignes JSON). */
  stream: z.boolean().optional().default(false),
});

export const bilanRequestSchema = z.object({
  eventId: z.string().min(1),
  save: z.boolean().optional().default(true),
});

export const extractRequestSchema = z
  .object({
    text: z.string().trim().max(40000).optional(),
    documentId: z.string().optional(),
    save: z.boolean().optional().default(false),
    /** Crée une fiche événement « À valider » reliée à l'espace et aux communautés détectés. */
    createRecord: z.boolean().optional().default(false),
    documentType: documentTypeSchema.optional(),
    /** Rattache le document à un événement existant. */
    eventId: z.string().trim().min(1).optional(),
    title: z.string().trim().max(200).optional(),
    visibility: documentVisibilitySchema.optional(),
    externalAi: externalAiSchema.optional(),
  })
  .refine((v) => Boolean(v.text && v.text.length >= 40) || Boolean(v.documentId), {
    message: "Collez un texte d'au moins 40 caractères ou choisissez un document.",
    path: ["text"],
  });

export const notionConnectSchema = z.object({
  apiKey: z
    .string()
    .trim()
    .regex(/^(secret_|ntn_)[A-Za-z0-9]{20,}$/, "Clé d'intégration Notion invalide (elle commence par « ntn_ » ou « secret_ »)."),
  eventsDatabaseId: z.string().trim().min(32, "Identifiant de base Événements invalide."),
  communitiesDatabaseId: z.string().trim().optional(),
});

export const notionExportSchema = z.object({
  eventId: z.string().min(1),
});

/* Paramètres de recherche (chaînes d'URL) */

const optionalText = z
  .string()
  .trim()
  .transform((v) => v || undefined)
  .optional();

export const eventFiltersSchema = z.object({
  q: optionalText,
  category: eventCategorySchema.optional(),
  status: eventStatusSchema.optional(),
  space: iftSpaceSchema.optional(),
  communityId: optionalText,
  from: isoDate.optional(),
  to: isoDate.optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  hasReport: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  sort: z.enum(["date-asc", "date-desc"]).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

export const communityFiltersSchema = z.object({
  q: optionalText,
  domain: optionalText,
  theme: optionalText,
});

export const documentFiltersSchema = z.object({
  q: optionalText,
  type: documentTypeSchema.optional(),
  eventId: optionalText,
  communityId: optionalText,
});
