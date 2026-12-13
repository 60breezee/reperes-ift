import { normalize } from "./text";
import type { Event, Participant } from "./types";

export interface AttendanceParse {
  participants: Participant[];
  /** Lignes ignorées (vides, sans nom, doublons). */
  skipped: number;
  columns: { name: string; organisation: string | null; community: string | null };
}

const NAME_COLS = /^(nom( complet)?|nom et prenom|prenom et nom|participant|name|full name)$/;
const FIRST_COLS = /^(prenom|first name)$/;
const LAST_COLS = /^(nom de famille|last name|nom)$/;
const ORG_COLS = /^(organisation|structure|entreprise|ecole|etablissement|organization|company)$/;
const COMMUNITY_COLS = /^(communaute|community|club|association)$/;

/** Découpe une ligne CSV (guillemets doubles, séparateur virgule ou point-virgule). */
function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/**
 * Lit une feuille de présence CSV (export de formulaire, tableur) : une ligne d'en-tête,
 * une colonne « Nom » (ou « Prénom » + « Nom »), et facultativement « Organisation » et « Communauté ».
 */
export function parseAttendanceCsv(text: string): AttendanceParse {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error("Le fichier doit contenir une ligne d'en-tête puis au moins un participant.");
  const sep = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const header = splitLine(lines[0], sep).map((h) => normalize(h).trim());
  const find = (re: RegExp) => header.findIndex((h) => re.test(h));
  let nameIdx = find(NAME_COLS);
  const firstIdx = find(FIRST_COLS);
  const lastIdx = header.findIndex((h, i) => LAST_COLS.test(h) && i !== firstIdx);
  if (nameIdx === firstIdx) nameIdx = -1;
  const orgIdx = find(ORG_COLS);
  const comIdx = find(COMMUNITY_COLS);
  if (nameIdx < 0 && firstIdx < 0 && lastIdx < 0) throw new Error("Colonne « Nom » introuvable dans la ligne d'en-tête.");
  const seen = new Set<string>();
  const participants: Participant[] = [];
  let skipped = 0;
  for (const line of lines.slice(1)) {
    const cells = splitLine(line, sep);
    const name =
      firstIdx >= 0 && lastIdx >= 0
        ? `${cells[firstIdx] ?? ""} ${cells[lastIdx] ?? ""}`.trim()
        : (cells[nameIdx >= 0 ? nameIdx : Math.max(firstIdx, lastIdx)] ?? "").trim();
    const key = normalize(name).replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) {
      skipped++;
      continue;
    }
    seen.add(key);
    participants.push({
      name: name.slice(0, 160),
      organisation: orgIdx >= 0 ? cells[orgIdx]?.slice(0, 160) || null : null,
      community: comIdx >= 0 ? cells[comIdx]?.slice(0, 160) || null : null,
    });
  }
  if (!participants.length) throw new Error("Aucun participant lisible dans ce fichier.");
  return {
    participants,
    skipped,
    columns: {
      name: nameIdx >= 0 ? header[nameIdx] : [header[firstIdx], header[lastIdx]].filter(Boolean).join(" + "),
      organisation: orgIdx >= 0 ? header[orgIdx] : null,
      community: comIdx >= 0 ? header[comIdx] : null,
    },
  };
}

/** Répartition par organisation (ou communauté), sans aucun nom : affichable publiquement. */
export function attendanceBreakdown(participants: Participant[]): { label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of participants) {
    const label = p.organisation || p.community || "Non précisé";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
}

/** Version publique d'une fiche : la liste nominative est retirée (seul le nombre reste). */
export function publicEvent<T extends Pick<Event, "participants">>(event: T, admin: boolean): T {
  if (admin || !event.participants) return event;
  const { participants, ...rest } = event;
  return { ...rest, participantsCount: participants.length } as unknown as T;
}
