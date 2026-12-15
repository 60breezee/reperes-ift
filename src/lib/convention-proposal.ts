import type { ConventionStatus, ExtractedData } from "./types";

/** Champs du formulaire de convention. Vide tant qu'une valeur n'est pas reconnue. */
export interface ConventionDraft {
  communityId: string;
  title: string;
  signedAt: string;
  endDate: string;
  summary: string;
  /** Présent seulement lorsque le document indique un statut. */
  status?: ConventionStatus;
}

export function emptyConventionDraft(): ConventionDraft {
  return { communityId: "", title: "", signedAt: "", endDate: "", summary: "" };
}

export function draftHasValues(draft: ConventionDraft): boolean {
  return Boolean(draft.communityId || draft.title || draft.signedAt || draft.endDate || draft.summary || draft.status);
}

const STATUS_LABEL = /statut\s*:\s*([^\n]{0,80})/i;

/** Statut indiqué par une ligne « Statut : … ». Vide si le document ne le précise pas. */
export function detectConventionStatus(text: string): ConventionStatus | "" {
  const match = text.normalize("NFD").replace(/\p{M}/gu, "").match(STATUS_LABEL);
  if (!match) return "";
  const value = match[1].toLowerCase();
  if (/\ben cours\b/.test(value)) return "en-cours";
  if (/\ba renouveler\b/.test(value)) return "a-renouveler";
  if (/\bexpiree?\b/.test(value)) return "expiree";
  if (/\b(non|pas)\s+signee?\b/.test(value)) return "";
  if (/\bsignee?\b/.test(value)) return "signee";
  return "";
}

function objetLine(source: string): string {
  for (const line of source.split(/\n/)) {
    const plain = line.normalize("NFD").replace(/\p{M}/gu, "");
    if (/^\s*objet\b/i.test(plain)) {
      const value = line.split(/:\s*/).slice(1).join(": ").trim();
      if (value) return value;
    }
  }
  return "";
}

/** Reprend l'objet sans y ajouter de point final. Un point déjà présent dans le document est conservé. */
export function conventionTitle(objet: string, source = ""): string {
  let title = objet.replace(/\s+/g, " ").trim();
  const fromSource = objetLine(source);
  const sourceEndsWithPeriod = fromSource ? fromSource.endsWith(".") : false;
  if (title.endsWith(".") && !sourceEndsWithPeriod) title = title.slice(0, -1).trim();
  return title;
}

function validIso(value: string | null | undefined): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return "";
  return value;
}

const PLACEHOLDER_TITLE = /document sans objet/i;

/**
 * Recopie uniquement les champs présents dans une extraction.
 * Une date impossible, un titre de repli ou une communauté ambiguë restent vides.
 */
export function conventionFieldsFromExtraction(
  extracted: ExtractedData,
  communities: { id: string; name: string }[],
  source = "",
): ConventionDraft {
  const draft = emptyConventionDraft();
  const title = conventionTitle(extracted.objet, source);
  if (title.length >= 3 && title.length <= 200 && !PLACEHOLDER_TITLE.test(title)) draft.title = title;
  else if (title.length > 200 && !PLACEHOLDER_TITLE.test(title)) draft.title = title.slice(0, 200).trim();
  const status = detectConventionStatus(source);
  if (status) draft.status = status;

  draft.signedAt = validIso(extracted.dateSignature);
  const end = validIso(extracted.periode.fin);
  const start = validIso(extracted.periode.debut);
  if (end && end !== start && (!draft.signedAt || end >= draft.signedAt)) draft.endDate = end;

  if (communities.length === 1 && communities[0]?.id) draft.communityId = communities[0].id;

  const blocks: string[] = [];
  const ift = extracted.engagementsIft.map((item) => item.trim()).filter(Boolean);
  const partner = extracted.engagementsPartenaire.map((item) => item.trim()).filter(Boolean);
  if (ift.length) blocks.push(`Engagements de l'Institut Français du Togo :\n${ift.map((item) => `— ${item}`).join("\n")}`);
  if (partner.length) blocks.push(`Engagements du partenaire :\n${partner.map((item) => `— ${item}`).join("\n")}`);
  draft.summary = blocks.join("\n\n").slice(0, 4000);
  return draft;
}
