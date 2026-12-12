import { ArchiveExplorer, type ArchiveFilters } from "@/components/archive-explorer";
import { Page, PageIntro } from "@/components/ui";
import { todayIso } from "@/lib/dates";
import { CATEGORY_LABELS, EVENT_STATUS, SPACES } from "@/lib/labels";
import { getRepository } from "@/lib/repository";
import type { EventCategory, EventStatus, IftSpace } from "@/lib/types";
import { toEventViews } from "@/lib/views";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agenda & archives" };

const pick = <T extends string>(value: string | undefined, allowed: Record<T, unknown>): T | "" => (value && value in allowed ? (value as T) : "");

export default async function EventsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const repo = await getRepository();
  const today = todayIso();
  const [allEvents, communities, documents] = await Promise.all([repo.listEvents({ sort: "date-desc" }), repo.listCommunities(), repo.listDocuments()]);
  const events = allEvents.filter((e) => e.status !== "a-valider");
  const initial: Partial<ArchiveFilters> = {
    space: pick<IftSpace>(raw.espace ?? raw.space, SPACES),
    category: pick<EventCategory>(raw.categorie ?? raw.category, CATEGORY_LABELS),
    status: pick<EventStatus>(raw.statut ?? raw.status, EVENT_STATUS),
    year: /^\d{4}$/.test(raw.annee ?? raw.year ?? "") ? (raw.annee ?? raw.year)! : "",
    community: communities.some((c) => c.id === (raw.communaute ?? raw.communityId)) ? (raw.communaute ?? raw.communityId)! : "",
    q: (raw.q ?? "").slice(0, 120),
    month: /^\d{4}-(0[1-9]|1[0-2])$/.test(raw.mois ?? "") ? raw.mois! : "",
    view: raw.vue === "calendrier" || raw.vue === "liste" ? raw.vue : "cartes",
  };
  return (
    <Page>
      <PageIntro
        eyebrow={`Agenda & archives · ${events.length} événements`}
        title="Tous les événements de l’IFT"
        lead="À venir ou passés : filtrez par lieu, discipline, année ou organisation, puis ouvrez une fiche pour en lire le détail."
      />
      <ArchiveExplorer
        events={toEventViews(events, communities, documents, today)}
        today={today}
        variant="full"
        communities={communities.map((c) => ({ id: c.id, name: c.name }))}
        initialFilters={initial}
      />
    </Page>
  );
}
