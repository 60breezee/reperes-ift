/** Utilitaires de dates. Lomé est en UTC+0 toute l'année : les dates ISO UTC sont des dates locales. */

const DAY_MS = 86_400_000;

/** Date du jour au format AAAA-MM-JJ (fuseau de Lomé). */
export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Nombre de jours calendaires entre deux dates ISO (b − a). */
export function daysBetween(a: string, b: string): number {
  const da = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const db = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((db - da) / DAY_MS);
}

const longFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortFormatter = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", timeZone: "UTC" });
const dateTimeFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Lome",
});

export function formatDate(iso: string): string {
  return longFormatter.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
}

export function formatShortDate(iso: string): string {
  return shortFormatter.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
}

export function formatDateRange(start: string, end: string): string {
  return start === end ? formatDate(start) : `du ${formatDate(start)} au ${formatDate(end)}`;
}

export function formatDateTime(iso: string): string {
  return dateTimeFormatter.format(new Date(iso));
}

const timeFormatter = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lome" });

/** Heure de Lomé, « 14:32 ». */
export function formatTime(date: Date): string {
  return timeFormatter.format(date);
}

const MONTHS: Record<string, number> = {
  janvier: 1, fevrier: 2, février: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7,
  aout: 8, août: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12, décembre: 12,
};

/** Reconnaît les dates françaises écrites (« 1er février 2026 », « 15 mars 2026 ») et numériques (15/03/2026). */
export const FRENCH_DATE_PATTERN =
  /\b(\d{1,2})(?:er)?\s+(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)\s+(\d{4})\b|\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/gi;

export function parseFrenchDates(text: string): { iso: string; index: number; raw: string }[] {
  const out: { iso: string; index: number; raw: string }[] = [];
  for (const m of text.matchAll(FRENCH_DATE_PATTERN)) {
    let day: number, month: number, year: number;
    if (m[1]) {
      day = +m[1];
      month = MONTHS[m[2].toLowerCase()] ?? 0;
      year = +m[3];
    } else {
      day = +m[4];
      month = +m[5];
      year = +m[6];
    }
    if (!month || day < 1 || day > 31 || month > 12) continue;
    out.push({
      iso: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      index: m.index ?? 0,
      raw: m[0],
    });
  }
  return out;
}
