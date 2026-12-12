import { ArchiveExplorer, type ArchiveFilters } from "@/components/archive-explorer";
import { Page, PageIntro } from "@/components/ui";
import { todayIso } from "@/lib/dates";
import { CATEGORY_LABELS, EVENT_STATUS, SPACES } from "@/lib/labels";
import { getRepository } from "@/lib/repository";
import type { EventCategory, EventStatus, IftSpace } from "@/lib/types";
import { toEventViews } from "@/lib/views";

export const dynamic = "force-dynamic";
export const metadata = { title: "Archives" };

const pick = <T extends string>(value: string | undefined, allowed: Record<T, unknown>): T | "" => (value && value in allowed ? (value as T) : "");

export default async function EventsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const repo = await getRepository();
  const [events, communities, documents] = await Promise.all([repo.listEvents({ sort: "date-desc" }), repo.listCommunities(), repo.listDocuments()]);
  const initial: Partial<ArchiveFilters> = {
    space: pick<IftSpace>(raw.espace ?? raw.space, SPACES),
    category: pick<EventCategory>(raw.categorie ?? raw.category, CATEGORY_LABELS),
    status: pick<EventStatus>(raw.statut ?? raw.status, EVENT_STATUS),
    year: /^\d{4}$/.test(raw.annee ?? raw.year ?? "") ? (raw.annee ?? raw.year)! : "",
    community: communities.some((c) => c.id === (raw.communaute ?? raw.communityId)) ? (raw.communaute ?? raw.communityId)! : "",
    q: (raw.q ?? "").slice(0, 120),
    view: raw.vue === "calendrier" ? "calendrier" : "liste",
  };
  return (
    <Page>
      <PageIntro
        eyebrow={`Archives · ${events.length} fiches`}
        title={<>Catalogue <em className="font-normal italic">raisonné</em></>}
        lead="Toutes les fiches de l’IFT, par lieu, année, pôle, statut et communauté. Ouvrez une fiche pour lire son bilan, le générer ou l’exporter vers Notion."
      />
      <ArchiveExplorer
        events={toEventViews(events, communities, documents)}
        today={todayIso()}
        variant="full"
        communities={communities.map((c) => ({ id: c.id, name: c.name }))}
        initialFilters={initial}
      />
    </Page>
  );
}
