import type { ExtractedData } from "./types";

/** Champs du formulaire de convention. Vide tant qu'une valeur n'est pas reconnue. */
export interface ConventionDraft {
  communityId: string;
  title: string;
  signedAt: string;
  endDate: string;
  summary: string;
}

export function emptyConventionDraft(): ConventionDraft {
  return { communityId: "", title: "", signedAt: "", endDate: "", summary: "" };
}

export function draftHasValues(draft: ConventionDraft): boolean {
  return Boolean(draft.communityId || draft.title || draft.signedAt || draft.endDate || draft.summary);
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
): ConventionDraft {
  const draft = emptyConventionDraft();
  const title = extracted.objet.replace(/\s+/g, " ").trim();
  if (title.length >= 3 && title.length <= 200 && !PLACEHOLDER_TITLE.test(title)) draft.title = title;
  else if (title.length > 200 && !PLACEHOLDER_TITLE.test(title)) draft.title = title.slice(0, 200).trim();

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
