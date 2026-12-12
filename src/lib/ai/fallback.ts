/**
 * Moteur déterministe : produit des réponses, bilans et extractions sans modèle de langage,
 * à partir des seules données archivées. Utilisé quand aucune clé n'est configurée
 * ou si le service distant est indisponible.
 */
import type { ConventionAlert } from "../alerts";
import { formatDate, parseFrenchDates, todayIso } from "../dates";
import { computeImpact, REPORT_TYPES } from "../impact";
import { CATEGORY_LABELS, CONVENTION_STATUS, OFFICIAL_SPACES, SPACES } from "../labels";
import { detectSpace } from "../notion/mapping";
import { formatFcfa, formatNumber, normalize, parseFcfa, truncate } from "../text";
import type { AskResult, Citation, Community, Convention, DocumentRecord, Event, EventCategory, EventReport, ExtractedData, IftSpace } from "../types";
import { timeLabelOf } from "../views";
import { toCitation, type SearchHit } from "./retrieval";

/* Recherche sourcée */

export interface AskContext {
  question: string;
  hits: SearchHit[];
  events: Event[];
  communities?: Community[];
  conventions?: Convention[];
  documents?: DocumentRecord[];
  alerts: ConventionAlert[];
  today: string;
}

const NO_RESULT = "Je n'ai trouvé aucune fiche correspondante. Reformulez ou élargissez la période.";

const MONTH_NAMES = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const MONTH_LABELS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function spaceCitation(space: IftSpace): Citation {
  const s = SPACES[space];
  return { type: "espace", id: space, title: s.label, href: "/#lieux", extrait: s.detail || s.label };
}

/** « 12 décembre 2026, 16:00 – 18:00 ». */
function whenOf(e: Event): string {
  const time = timeLabelOf(e.startTime, e.endTime);
  return time ? `${formatDate(e.startDate)}, ${time}` : formatDate(e.startDate);
}

/** Lieu lisible d'un événement : précision de lieu si elle existe, sinon l'espace. */
function whereOf(e: Event): string {
  return e.venue || SPACES[e.space].label;
}

const COLON = "\u00A0:";

function eventLine(e: Event, n: number): string {
  return `• ${e.title}${COLON} ${whenOf(e)}, ${whereOf(e)} [${n}]`;
}

function eventsAnswer(head: string, list: Event[], hits: SearchHit[]): AskResult {
  return {
    answer: `${head}${COLON}\n${list.map((e, i) => eventLine(e, i + 1)).join("\n")}`,
    citations: list.map((e) => {
      const hit = hits.find((h) => h.item.id === e.id);
      return hit ? toCitation(hit) : eventCitation(e);
    }),
    source: "modele",
  };
}

const byDate = (a: Event, b: Event) => a.startDate.localeCompare(b.startDate) || (a.startTime ?? "").localeCompare(b.startTime ?? "");

export function answerFromArchives(ctx: AskContext): AskResult {
  const q = normalize(ctx.question);
  const year = q.match(/\b(20\d{2})\b/)?.[1];
  const eventHits = ctx.hits.filter((h) => h.item.type === "evenement");
  const byId = new Map(ctx.events.map((e) => [e.id, e]));
  const venue = detectVenue(q);

  /* Conventions */
  if (/convention|contrat/.test(q)) {
    const conventions = ctx.conventions ?? [];
    if (!conventions.length && !ctx.alerts.length) {
      return { answer: "Aucune convention n'est enregistrée pour le moment : il n'y a donc aucune échéance à signaler.", citations: [], source: "modele" };
    }
    const dueFocus = /echeance|renouvel|expir|arrive|alerte|bientot/.test(q);
    if (dueFocus || !conventions.length) {
      if (!ctx.alerts.length) {
        return {
          answer: `Aucune des ${conventions.length} convention${conventions.length > 1 ? "s" : ""} enregistrée${conventions.length > 1 ? "s" : ""} n'arrive à échéance dans les 60 prochains jours.`,
          citations: conventions.slice(0, 6).map(conventionCitation(ctx.communities)),
          source: "modele",
        };
      }
      const lines = ctx.alerts.map(
        (a, i) => `• ${a.conventionTitle} (${a.communityName})${COLON} échéance le ${formatDate(a.endDate)} (${a.daysLeft >= 0 ? `J-${a.daysLeft}` : "dépassée"}) [${i + 1}]`,
      );
      return {
        answer: `${ctx.alerts.length} convention${ctx.alerts.length > 1 ? "s arrivent" : " arrive"} à échéance dans les 60 prochains jours${COLON}\n${lines.join("\n")}`,
        citations: ctx.alerts.map((a) => ({
          type: "convention" as const,
          id: a.conventionId,
          title: a.conventionTitle,
          href: `/conventions#${a.conventionId}`,
          extrait: `${a.communityName} — ${a.message}`,
        })),
        source: "modele",
      };
    }
    const names = new Map((ctx.communities ?? []).map((c) => [c.id, c.name]));
    const lines = conventions.map(
      (c, i) => `• ${c.title} (${names.get(c.communityId) ?? "communauté"})${COLON} ${CONVENTION_STATUS[c.status].label.toLowerCase()}${c.endDate ? `, échéance le ${formatDate(c.endDate)}` : ""} [${i + 1}]`,
    );
    return {
      answer: `${conventions.length} convention${conventions.length > 1 ? "s sont suivies" : " est suivie"}${COLON}\n${lines.join("\n")}`,
      citations: conventions.map(conventionCitation(ctx.communities)),
      source: "modele",
    };
  }

  /* Comptes rendus et impact jeunesse */
  if (/compte.?rendu|rapport|documente|impact|jeunesse/.test(q) && ctx.documents) {
    const impact = computeImpact(ctx.events, ctx.communities ?? [], ctx.documents);
    const reports = ctx.documents.filter((d) => REPORT_TYPES.includes(d.type)).slice(0, 6);
    const head = impact.reportsCount
      ? `${impact.reportsCount} compte${impact.reportsCount > 1 ? "s rendus archivés" : " rendu archivé"} : ${impact.documentedCount} événement${impact.documentedCount > 1 ? "s" : ""} sur ${impact.eventsCount} documenté${impact.documentedCount > 1 ? "s" : ""} (${impact.documentedRate} %).`
      : `Aucun compte rendu n'est archivé pour le moment : 0 événement sur ${impact.eventsCount} est documenté.`;
    const attendance = impact.eventsWithAttendance
      ? ` ${formatNumber(impact.attendeesTotal)} participants sont enregistrés sur ${impact.eventsWithAttendance} événement${impact.eventsWithAttendance > 1 ? "s" : ""}.`
      : " Aucun relevé de participants n'est saisi.";
    const lines = reports.map((d, i) => `• ${d.title} (${formatDate(d.date)}) [${i + 2}]`);
    return {
      answer: `${head}${attendance} [1]${lines.length ? `\n${lines.join("\n")}` : ""}`,
      citations: [
        { type: "indicateur" as const, id: "impact", title: "Indicateurs d'impact jeunesse", href: "/impact", extrait: head },
        ...reports.map((d) => ({ type: "document" as const, id: d.id, title: d.title, href: `/impact#${d.id}`, extrait: truncate(d.rawText, 200) })),
      ],
      source: "modele",
    };
  }

  /* Capacité et surface des espaces */
  if (/capacite|surface|superficie|\bm2\b|combien de places|nombre de places|places assises|accueillir|contenir/.test(q) || (venue && /\bplaces?\b/.test(q))) {
    if (venue && venue !== "hors-les-murs") {
      const s = SPACES[venue];
      const text = s.detail ? `${s.label}${COLON} ${s.detail}.` : `${s.label}${COLON} aucune capacité n'est publiée pour cet espace.`;
      return { answer: text, citations: [spaceCitation(venue)], source: "modele" };
    }
    return {
      answer: `Capacités des espaces de l'IFT${COLON}\n${OFFICIAL_SPACES.map((s) => `• ${SPACES[s].label}${COLON} ${SPACES[s].detail}`).join("\n")}`,
      citations: OFFICIAL_SPACES.map(spaceCitation),
      source: "modele",
    };
  }

  /* Participants, fréquentation, budget */
  if (/participant|frequentation|visiteur|entrees|budget|(combien|nombre|total).*(personne|public)/.test(q)) {
    const named = namedEvents(ctx.question, ctx.events);
    const discipline = detectDiscipline(q);
    const hitEvents = eventHits.map((h) => byId.get(h.item.id)).filter((e): e is Event => Boolean(e));
    let matched = named.length ? named : discipline || /cumul|total|enregistr|au total|tous/.test(q) || !hitEvents.length ? [...ctx.events] : hitEvents;
    if (discipline && !named.length) matched = matched.filter((e) => e.category === discipline);
    if (year) matched = matched.filter((e) => e.startDate.startsWith(year));
    matched.sort(byDate);
    const counted = matched.filter((e) => typeof e.actualAttendees === "number" || (typeof e.expectedAttendees === "number" && e.endDate >= ctx.today));
    if (!counted.length) {
      const subject = named.length === 1 ? ` pour «\u00A0${named[0].title}\u00A0»` : "";
      return {
        answer: `Aucun chiffre de participants ni de budget n'est enregistré${subject} pour le moment. Ces données s'ajouteront aux fiches une fois communiquées par l'équipe.`,
        citations: named.map(eventCitation),
        source: "modele",
      };
    }
    const past = counted.filter((e) => typeof e.actualAttendees === "number");
    const total = past.reduce((s, e) => s + (e.actualAttendees ?? 0), 0);
    const detail = counted.map((e, i) => `• ${e.title}${COLON} ${attendanceOf(e, ctx.today)} [${i + 1}]`);
    const n = counted.length;
    const scope = `${discipline ? ` (${CATEGORY_LABELS[discipline].toLowerCase()})` : ""}${year ? ` en ${year}` : ""}`;
    const upcomingCount = n - past.length;
    const head = past.length
      ? `Au total, ${formatNumber(total)} participants sur ${n} événement${n > 1 ? "s" : ""}${scope}${upcomingCount ? `, dont ${upcomingCount} à venir (participants attendus)` : ""}`
      : `${n} événement${n > 1 ? "s" : ""}${scope}, participants attendus`;
    return {
      answer: `${head}${COLON}\n${detail.join("\n")}`,
      citations: counted.map((e) => {
        const hit = eventHits.find((h) => h.item.id === e.id);
        return hit ? toCitation(hit) : eventCitation(e);
      }),
      source: "modele",
    };
  }

  /* Événement cité par son nom : où, quand, à quelle heure */
  const named = namedEvents(ctx.question, ctx.events).sort(byDate);
  if (named.length) {
    if (named.length === 1) {
      const e = named[0];
      return {
        answer: `${e.title}${COLON} ${whenOf(e)}, ${whereOf(e)}. ${truncate(e.summary, 240)} [1]`,
        citations: [eventHits.find((h) => h.item.id === e.id) ? toCitation(eventHits.find((h) => h.item.id === e.id) as SearchHit) : eventCitation(e)],
        source: "modele",
      };
    }
    const first = named[0].title.split(/\s?:/)[0];
    const sameDay = named.every((e) => e.startDate === named[0].startDate);
    return eventsAnswer(`${first} compte ${named.length} séances${sameDay ? ` le ${formatDate(named[0].startDate)}` : ""}`, named, eventHits);
  }

  /* Programmation d'un mois ou à venir */
  const monthIndex = MONTH_NAMES.findIndex((m) => new RegExp(`\\b${m}\\b`).test(q));
  const thisMonth = /\bce mois\b/.test(q);
  if (monthIndex >= 0 || thisMonth) {
    const month = monthIndex >= 0 ? monthIndex + 1 : Number(ctx.today.slice(5, 7));
    const y = year ?? ctx.today.slice(0, 4);
    const prefix = `${y}-${String(month).padStart(2, "0")}`;
    const list = ctx.events.filter((e) => (e.startDate.startsWith(prefix) || e.endDate.startsWith(prefix)) && e.status !== "annule").sort(byDate);
    const label = `${MONTH_LABELS[month - 1]} ${y}`;
    if (!list.length) return { answer: `Aucun événement n'est enregistré en ${label}.`, citations: [], source: "modele" };
    const past = list.every((e) => e.endDate < ctx.today);
    return eventsAnswer(`${list.length} événement${list.length > 1 ? "s" : ""} ${past ? (list.length > 1 ? "ont eu lieu" : "a eu lieu") : "à l'agenda"} en ${label}`, list, eventHits);
  }

  if (/(prochain|a venir|programme|agenda|bientot)/.test(q) && !venue) {
    const upcoming = ctx.events.filter((e) => e.endDate >= ctx.today && e.status !== "annule" && e.status !== "termine").sort(byDate).slice(0, 6);
    if (upcoming.length) return eventsAnswer("Prochains événements", upcoming, eventHits);
  }

  /* Espace de l'IFT : description et événements qui s'y tiennent */
  if (venue && !/document/.test(q)) {
    const s = SPACES[venue];
    const eventFocus = /evenement|programmation|spectacle|activite|rendez-vous/.test(q);
    const past = /ont eu lieu|a eu lieu|ont eu|passe|passes|deroule/.test(q);
    const list = ctx.events
      .filter((e) => e.space === venue && (!year || e.startDate.startsWith(year)) && (!past || e.endDate < ctx.today))
      .sort(byDate);
    const scope = `${past ? " passé" : ""}${year ? ` en ${year}` : ""}`;
    if (eventFocus) {
      if (!list.length) return { answer: `Aucun événement${scope} n'est archivé pour l'espace ${s.label}.`, citations: [], source: "modele" };
      return eventsAnswer(`${list.length} événement${list.length > 1 ? "s" : ""}${past ? (list.length > 1 ? " ont eu lieu" : " a eu lieu") : ""} à l'espace ${s.label}${year ? ` en ${year}` : ""}`, list, eventHits);
    }
    const intro = s.detail ? `${s.label}${COLON} ${s.detail}.` : s.label;
    if (!list.length) return { answer: `${intro}\nAucun événement n'est enregistré pour cet espace${year ? ` en ${year}` : ""}.`, citations: [spaceCitation(venue)], source: "modele" };
    const res = eventsAnswer(`À l'espace ${s.label}`, list, eventHits);
    return { ...res, answer: `${intro}\n${res.answer}`, citations: [spaceCitation(venue), ...res.citations] };
  }

  /* Organisations partenaires */
  if (/organisation|partenaire|communaute|association/.test(q) && ctx.communities?.length) {
    const list = ctx.communities;
    return {
      answer: `${list.length} organisations partenaires sont répertoriées${COLON}\n${list.map((c, i) => `• ${c.name} (${c.domain})${COLON} ${truncate(c.description, 150)} [${i + 1}]`).join("\n")}`,
      citations: list.map((c) => ({ type: "communaute" as const, id: c.id, title: c.name, href: `/communautes/${c.slug}`, extrait: truncate(c.description, 200) })),
      source: "modele",
    };
  }

  if (!ctx.hits.length) return { answer: NO_RESULT, citations: [], source: "modele" };
  const top = ctx.hits.slice(0, 4);
  const lines = top.map((h, i) => `• ${h.item.title} — ${truncate(h.snippet.replace(/^…/, ""), 160)} [${i + 1}]`);
  return {
    answer: `Voici les fiches les plus pertinentes pour votre question${COLON}\n${lines.join("\n")}`,
    citations: top.map(toCitation),
    source: "modele",
  };
}

/** Fréquentation lisible : réelle pour un événement passé, attendue pour un événement à venir. */
function attendanceOf(e: Event, today: string): string {
  const expected = typeof e.expectedAttendees === "number" ? e.expectedAttendees : null;
  if (typeof e.actualAttendees === "number") {
    return `${formatNumber(e.actualAttendees)} participants${expected !== null ? ` (${formatNumber(expected)} attendus)` : ""}`;
  }
  if (e.status === "annule") return "événement annulé";
  if (expected !== null && e.endDate >= today) return `${formatNumber(expected)} participants attendus (événement à venir, le ${formatDate(e.startDate)})`;
  return "fréquentation non renseignée";
}

function conventionCitation(communities: Community[] = []) {
  const names = new Map(communities.map((c) => [c.id, c.name]));
  return (c: Convention): Citation => ({
    type: "convention",
    id: c.id,
    title: c.title,
    href: `/conventions#${c.id}`,
    extrait: `${names.get(c.communityId) ?? "Communauté"} — ${CONVENTION_STATUS[c.status].label}${c.endDate ? `, échéance le ${formatDate(c.endDate)}` : ""}`,
  });
}

function eventCitation(e: Event) {
  return { type: "evenement" as const, id: e.id, title: e.title, href: `/evenements/${e.slug}`, extrait: truncate(e.summary, 200) };
}

const GENERIC_TITLE_WORDS = new Set(
  "rencontre rencontres atelier ateliers concert festival cine cinema projection lecture soiree journee forum nuit avec pour dans les des une edition lome togo ift institut francais".split(" "),
);

/**
 * Événements dont le nom est cité dans la question : soit le titre (ou sa partie avant « : »)
 * figure tel quel, soit un nom distinctif du titre (mot en capitales, nom propre) est présent.
 */
export function namedEvents(question: string, events: Event[]): Event[] {
  const q = ` ${normalize(question).replace(/[^a-z0-9]+/g, " ").trim()} `;
  const scored = events.map((e) => {
    const full = normalize(e.title).replace(/[^a-z0-9]+/g, " ").trim();
    const head = normalize(e.title.split(/\s[\u00A0:]?:/)[0]).replace(/[^a-z0-9]+/g, " ").trim();
    let score = 0;
    if (full.length > 3 && q.includes(` ${full} `)) score = 100 + full.length;
    else if (head.length >= 8 && head !== full && q.includes(` ${head} `)) score = 80 + head.length;
    else {
      const proper = e.title
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length >= 4 && (w === w.toUpperCase() || /^\p{Lu}/u.test(w)))
        .map((w) => normalize(w))
        .filter((w) => !GENERIC_TITLE_WORDS.has(w) && !/^\d+$/.test(w));
      const hits = proper.filter((w) => q.includes(` ${w} `));
      if (hits.length && hits.length === proper.length && proper.length > 0) score = 50 + hits.join("").length;
      else if (hits.some((w) => w.length >= 6)) score = 40 + hits.join("").length;
    }
    return { e, score };
  });
  const best = Math.max(0, ...scored.map((s) => s.score));
  if (!best) return [];
  return scored.filter((s) => s.score === best).map((s) => s.e).slice(0, 6);
}

const DISCIPLINE_PATTERNS: [EventCategory, RegExp][] = [
  ["numerique", /\b(numeriques?|digital|ia|intelligence artificielle|tech|no-code)\b/],
  ["litterature", /\b(litteratures?|litteraires?|lecture publique)\b/],
  ["cinema", /\b(cinemas?|cine|cinematographiques?|projections?)\b/],
  ["education", /\b(education|educati(f|fs|ve|ves)|jeunesse|scolaires?)\b/],
  ["festival", /\b(festivals?)\b/],
  ["musique", /\b(musique|musiques|musicaux|musical|musicales|concerts?)\b/],
  ["arts-visuels", /\b(arts visuels|expositions?|photographie)\b/],
  ["spectacle", /\b(spectacles?|theatre|danse|cirque)\b/],
  ["debat-idees", /\b(debats?|idees|conferences?)\b/],
  ["entrepreneuriat", /\b(entrepreneuriat|entrepreneurial)\b/],
];

/** Discipline mentionnée dans une question normalisée, s'il n'y en a qu'une. */
export function detectDiscipline(q: string): EventCategory | null {
  const found = DISCIPLINE_PATTERNS.filter(([, re]) => re.test(q)).map(([c]) => c);
  return found.length === 1 ? found[0] : null;
}

const VENUE_PATTERNS: [IftSpace, RegExp][] = [
  ["mediatheque", /\bmediatheque\b/],
  ["scene-jimi-hope", /\b(scene )?jimi hope\b|\bscene\b/],
  ["magic-mirrors", /\bmagic mirrors\b/],
  ["jardins", /\bjardins?\b/],
  ["salle-conference", /\bsalle de conference\b/],
  ["salle-bleue", /\bsalle bleue\b/],
  ["petite-salle", /\bpetite salle\b|\bsalles? de cours\b/],
  ["hors-les-murs", /\bhors les murs\b/],
];

/** Lieu de l'IFT mentionné dans une question normalisée, s'il n'y en a qu'un. */
export function detectVenue(q: string): IftSpace | null {
  const found = VENUE_PATTERNS.filter(([, re]) => re.test(q)).map(([s]) => s);
  return found.length === 1 ? found[0] : null;
}

/* Bilan */

/** Événement pas encore terminé à la date donnée (et non annulé). */
export function isUpcomingEvent(event: Event, today: string): boolean {
  return event.status !== "annule" && event.endDate >= today;
}

export function buildReportFromEvent(event: Event, communities: Community[], now = new Date()): EventReport {
  if (isUpcomingEvent(event, todayIso(now))) return buildForecastReport(event, communities, now);
  const partners = communities.filter((c) => event.communityIds.includes(c.id));
  const actual = typeof event.actualAttendees === "number" ? event.actualAttendees : null;
  const expected = typeof event.expectedAttendees === "number" ? event.expectedAttendees : null;
  const budget = typeof event.budgetFcfa === "number" ? event.budgetFcfa : null;
  const rate = actual !== null && expected ? Math.round((actual / expected) * 100) : null;
  const notes = event.notes
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const negative = /(saturé|insuffisant|lent|problème|retard|dépassement|à revoir|manque|incomplet|n'a pas|annul)/i;
  const strengths = notes.filter((s) => !negative.test(s));
  const weaknesses = notes.filter((s) => negative.test(s));

  const chiffres: EventReport["chiffresCles"] = [];
  if (actual !== null) chiffres.push({ libelle: "Participants", valeur: expected !== null ? `${formatNumber(actual)} (objectif : ${formatNumber(expected)})` : formatNumber(actual) });
  else if (expected !== null) chiffres.push({ libelle: "Public attendu", valeur: formatNumber(expected) });
  if (rate !== null) chiffres.push({ libelle: "Taux de réalisation", valeur: `${rate} %` });
  if (budget !== null) chiffres.push({ libelle: "Budget engagé", valeur: formatFcfa(budget) });
  if (actual && budget !== null) chiffres.push({ libelle: "Coût par participant", valeur: formatFcfa(Math.round(budget / actual)) });
  chiffres.push({ libelle: "Communautés partenaires", valeur: String(partners.length) });

  const tendance =
    rate === null ? "" : rate >= 100 ? ` La fréquentation dépasse l'objectif de ${rate - 100} %.` : ` La fréquentation atteint ${rate} % de l'objectif.`;

  return {
    syntheseExecutive: `« ${event.title} » (${CATEGORY_LABELS[event.category].toLowerCase()}) s'est tenu ${event.startDate === event.endDate ? `le ${formatDate(event.startDate)}` : `du ${formatDate(event.startDate)} au ${formatDate(event.endDate)}`} à l'IFT, espace ${SPACES[event.space].label}.${actual !== null ? ` Il a réuni ${formatNumber(actual)} participants.` : ""}${tendance}${partners.length ? ` L'événement a été porté avec ${partners.map((p) => p.name).join(", ")}.` : ""}`,
    chiffresCles: chiffres,
    pointsForts: strengths.length ? strengths.slice(0, 4) : [rate !== null && rate >= 100 ? "Objectif de fréquentation atteint." : "Événement réalisé dans les délais prévus."],
    axesAmelioration: weaknesses.length ? weaknesses.slice(0, 4) : ["Documenter systématiquement les retours du public (questionnaire court en sortie)."],
    retombeesPartenaires: partners.length
      ? partners.map((p) => `${p.name} : visibilité auprès du public de l'IFT et renforcement du partenariat (${p.domain.toLowerCase()}).`)
      : ["Aucune communauté partenaire associée : identifier un relais pour la prochaine édition."],
    recommandations: [
      rate !== null && rate > 110 ? "Prévoir un espace de plus grande capacité ou une inscription préalable." : "Renforcer la communication en amont auprès des communautés.",
      ...weaknesses.slice(0, 2).map((w) => `Traiter le point suivant avant la prochaine édition : ${w.charAt(0).toLowerCase()}${w.slice(1)}`),
      "Archiver photos, liste d'émargement et supports dans la fiche de l'événement.",
    ],
    generatedAt: now.toISOString(),
    source: "modele",
  };
}

/** Bilan prévisionnel (note de cadrage) pour un événement à venir : présent et futur. */
function buildForecastReport(event: Event, communities: Community[], now: Date): EventReport {
  const partners = communities.filter((c) => event.communityIds.includes(c.id));
  const when = event.startDate === event.endDate ? `le ${formatDate(event.startDate)}` : `du ${formatDate(event.startDate)} au ${formatDate(event.endDate)}`;
  const time = event.startTime ? ` à ${event.startTime.replace(":", " h ")}` : "";
  const withPartners = partners.length ? ` avec ${partners.map((p) => p.name).join(", ")}` : "";
  const notes = event.notes
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    syntheseExecutive: `Bilan prévisionnel — « ${event.title} » (${CATEGORY_LABELS[event.category].toLowerCase()}) est prévu ${when}${time} à l'IFT, espace ${SPACES[event.space].label}.${typeof event.expectedAttendees === "number" ? ` ${formatNumber(event.expectedAttendees)} participants sont attendus.` : ""}${partners.length ? ` La préparation se fait${withPartners}.` : " La préparation est assurée par l'équipe de l'IFT."} ${event.summary}`.trim(),
    chiffresCles: [
      ...(typeof event.expectedAttendees === "number" ? [{ libelle: "Participants attendus", valeur: formatNumber(event.expectedAttendees) }] : []),
      ...(typeof event.budgetFcfa === "number" ? [{ libelle: "Budget prévisionnel", valeur: formatFcfa(event.budgetFcfa) }] : []),
      { libelle: "Communautés partenaires", valeur: String(partners.length) },
      { libelle: "Date", valeur: `${formatDate(event.startDate)}${event.startTime ? ` · ${timeLabelOf(event.startTime, event.endTime)}` : ""}` },
    ],
    pointsForts: [
      `Programmation confirmée ${when}${withPartners}.`,
      ...(notes.length ? notes.slice(0, 3) : [`Format ${CATEGORY_LABELS[event.category].toLowerCase()} adapté au public de l'espace ${SPACES[event.space].label}.`]),
    ],
    axesAmelioration: ["Prévoir un point d'étape sur les inscriptions et la communication une semaine avant l'événement."],
    retombeesPartenaires: partners.length
      ? partners.map((p) => `${p.name} : mobilisation de sa communauté et visibilité partagée (${p.domain.toLowerCase()}).`)
      : ["Aucune communauté partenaire associée : un relais pourra être identifié pour élargir le public."],
    recommandations: [
      "Finaliser la communication en amont auprès des communautés et sur les réseaux de l'IFT.",
      "Préparer la liste d'émargement et le comptage du public pour le bilan définitif.",
      "Archiver photos, supports et retours du public dans la fiche dès la fin de l'événement.",
    ],
    generatedAt: now.toISOString(),
    source: "modele",
  };
}

/* Extraction et ingestion */

function section(text: string, heading: RegExp): string[] {
  const lines = text.split(/\n/);
  const start = lines.findIndex((l) => heading.test(normalize(l)));
  if (start < 0) return [];
  const out: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const t = line.trim();
    if (!t) {
      if (out.length) break;
      continue;
    }
    if (/^(article|\w[\w\s']{2,40}:\s*$)/i.test(t) && !t.startsWith("-")) break;
    out.push(t.replace(/^[-•*]\s*/, ""));
  }
  return out;
}

function inlineValue(text: string, label: RegExp): string | null {
  for (const line of text.split(/\n/)) {
    const n = normalize(line);
    if (label.test(n)) {
      const v = line.split(/:\s*/).slice(1).join(": ").trim();
      if (v) return v.replace(/[,;]\s*$/, "");
    }
  }
  return null;
}

function lineAround(text: string, index: number): string {
  const start = text.lastIndexOf("\n", index) + 1;
  const end = text.indexOf("\n", index);
  return truncate(text.slice(start, end < 0 ? undefined : end).trim().replace(/^[-•]\s*/, ""), 160);
}

export function extractFromText(text: string): ExtractedData {
  const dates = parseFrenchDates(text);
  const signatureMatch = text.match(/fait à [^,\n]+,\s*le\s+([^\n.]+)/i);
  const dateSignature = signatureMatch ? (parseFrenchDates(signatureMatch[1])[0]?.iso ?? null) : null;

  const dureeLines = section(text, /dur[ée]e|periode/);
  const periodDates = parseFrenchDates(dureeLines.join(" "));
  const parties: ExtractedData["parties"] = [];
  const entre = inlineValue(text, /^entre\b/);
  const et = inlineValue(text, /^et\b/);
  const participants = inlineValue(text, /^participants\b/);
  if (entre) parties.push({ nom: entre.split(/,/)[0].trim(), role: "Première partie" });
  if (et) parties.push({ nom: et.split(/,/)[0].trim(), role: "Partenaire" });
  if (!parties.length && participants) {
    for (const p of participants.split(/,/)) if (p.trim()) parties.push({ nom: p.trim().replace(/\.$/, ""), role: "Participant" });
  }

  const engagementsIft = [...section(text, /engagements de l.?ift|actions de l.?ift/), ...section(text, /^decisions/)];
  const engagementsPartenaire = section(text, /engagements (du|des) partenaire|actions des partenaires/);
  const moyensLines = section(text, /moyens|budget/);
  const moyens = moyensLines.map((l) => ({ description: l, montantFcfa: parseFcfa(l)[0] ?? null }));
  if (!moyens.length) {
    for (const m of text.matchAll(/[^\n.]*\d[\d\s\u00a0\u202f.]*\s*(?:FCFA|F CFA)[^\n.]*/gi)) {
      moyens.push({ description: m[0].trim().replace(/^[-•]\s*/, ""), montantFcfa: parseFcfa(m[0])[0] ?? null });
    }
  }
  const echeances = section(text, /^(article \d+\s*.\s*)?echeances/).map((l) => ({
    date: parseFrenchDates(l)[0]?.iso ?? null,
    libelle: l.replace(/^[^:]*\d{4}\s*:\s*/, ""),
  }));

  const lines = text.split(/\n/).map((l) => l.trim());
  const vigilance: string[] = [];
  lines.forEach((line, i) => {
    if (!/(point d.attention|point de vigilance|r[ée]siliation|ne pr[ée]cise pas|n.a pas [ée]t[ée]|non renouvelable|toujours pas)/i.test(line)) return;
    if (/^points? de vigilance\s*:?$/i.test(line)) return;
    // Titre d'article (« Article 7 — Résiliation ») : on retient la clause qui suit.
    const clause = /^article\b/i.test(line) ? lines.slice(i + 1).find((l) => l.length > 0) : line;
    if (clause) vigilance.push(clause.replace(/^[-•]\s*/, ""));
  });
  vigilance.push(...section(text, /^points? de vigilance/));
  if (!engagementsPartenaire.length && /convention/i.test(text)) vigilance.push("Engagements du partenaire non identifiés dans le texte.");
  if (!dateSignature && /convention/i.test(text)) vigilance.push("Date de signature absente.");

  const objet = inlineValue(text, /^objet\b/) ?? truncate(text.split(/\n/).find((l) => l.trim().length > 10)?.trim() ?? "Document sans objet identifié", 200);

  return {
    objet,
    parties,
    dateSignature,
    periode: { debut: periodDates[0]?.iso ?? null, fin: periodDates[1]?.iso ?? periodDates[0]?.iso ?? null },
    engagementsIft,
    engagementsPartenaire,
    moyens,
    echeances: echeances.length
      ? echeances
      : dates.slice(0, 6).map((d) => ({ date: d.iso, libelle: lineAround(text, d.index) })),
    pointsVigilance: [...new Set(vigilance)],
    source: "modele",
  };
}

const CATEGORY_KEYWORDS: [EventCategory, RegExp][] = [
  ["festival", /festival/],
  ["cinema", /cinema|projection|film|cine-club|cine club/],
  ["litterature", /litter|lecture|ecriture|auteur|autrice|livre/],
  ["arts-visuels", /exposition|photograph|arts visuels|vernissage|peinture/],
  ["musique", /concert|musique|orchestre|jazz/],
  ["spectacle", /spectacle|theatre|cirque|danse/],
  ["numerique", /numerique|notion|tech|no-code|nocode|intelligence artificielle|\bia\b|design d.interface|figma/],
  ["entrepreneuriat", /entrepreneuriat|porteurs de projet|modele economique/],
  ["education", /enfant|jeunesse|scolaire|eleves|lyceens/],
  ["debat-idees", /debat|conference|table ronde|nuit des idees/],
];

export function detectCategory(text: string): EventCategory {
  const n = normalize(text);
  return CATEGORY_KEYWORDS.find(([, re]) => re.test(n))?.[0] ?? "debat-idees";
}

/** Communautés citées dans un texte (nom complet ou forme courte). */
export function detectCommunities(text: string, communities: Community[]): Community[] {
  const n = normalize(text);
  return communities.filter((c) => {
    const name = normalize(c.name);
    const short = name.replace(/^(association des|les|le|la|l )\s*/, "");
    return n.includes(name) || (short.length > 6 && n.includes(short));
  });
}

export interface IngestionDetection {
  space: IftSpace | null;
  communities: Community[];
  category: EventCategory;
  startDate: string | null;
  endDate: string | null;
  title: string;
}

/** Titre court : première proposition, sans le type de document en préfixe. */
export function cleanTitle(source: string): string {
  const flat = source.replace(/\s+/g, " ").trim();
  const withoutType = flat.replace(/^(programme|compte rendu|convention( de partenariat)?|fiche technique|bilan)\s*[—–:-]\s*/i, "");
  const firstClause = withoutType.split(/[,;.](?:\s|$)/)[0].trim();
  const title = firstClause.length >= 8 ? firstClause : withoutType || flat;
  return truncate(title.charAt(0).toUpperCase() + title.slice(1), 150);
}

/** Repère l'espace IFT, les partenaires, la catégorie et les dates d'un document déposé. */
export function detectIngestionLinks(text: string, extracted: ExtractedData, communities: Community[]): IngestionDetection {
  const dates = parseFrenchDates(text).map((d) => d.iso);
  const startDate = extracted.periode.debut ?? extracted.echeances.find((e) => e.date)?.date ?? dates[0] ?? null;
  const endDate = extracted.periode.fin && startDate && extracted.periode.fin >= startDate ? extracted.periode.fin : startDate;
  const firstLine = text.split(/\n/).map((l) => l.trim()).find((l) => l.length > 5) ?? "";
  const titleSource = extracted.objet && extracted.objet.length < 140 ? extracted.objet : firstLine;
  return {
    space: detectSpace(text) ?? null,
    communities: detectCommunities(text, communities),
    category: detectCategory(`${extracted.objet} ${text}`),
    startDate,
    endDate,
    title: cleanTitle(titleSource),
  };
}
