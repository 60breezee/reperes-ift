import { ArchiveExplorer, type ArchiveFilters } from "@/components/archive-explorer";
import { SubscribeCalendarLink } from "@/components/calendar-links";
import { NewEventButton } from "@/components/forms/event-form";
import { Page, PageIntro } from "@/components/ui";
import { todayIso } from "@/lib/dates";
import { CATEGORY_LABELS, EVENT_STATUS, SPACES } from "@/lib/labels";
import { getRepository } from "@/lib/repository";
import type { EventCategory, EventStatus, IftSpace } from "@/lib/types";
import { techCommunityIds } from "@/lib/tech";
import { toEventViews } from "@/lib/views";

export const dynamic = "force-dynamic";
export const metadata = { title: "Événements" };

const pick = <T extends string>(value: string | undefined, allowed: Record<T, unknown>): T | "" => (value && value in allowed ? (value as T) : "");

export default async function EventsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const repo = await getRepository();
  const today = todayIso();
  const [events, communities, documents] = await Promise.all([repo.listEvents({ sort: "date-desc" }), repo.listCommunities(), repo.listDocuments()]);
  const techIds = techCommunityIds(communities);
  const communityOptions = communities.map((c) => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const initial: Partial<ArchiveFilters> = {
    // Par défaut : numérique et communautés tech ; « programme=tout » ou une discipline non tech ouvre toute la programmation.
    scope: raw.programme === "tout" || Boolean(raw.espace ?? raw.space) || (raw.categorie && raw.categorie !== "numerique") || (raw.communaute && !techIds.has(raw.communaute)) ? "" : "tech",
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
        eyebrow={`Événements · ${events.length} fiche${events.length > 1 ? "s" : ""}`}
        title="Événements historisés"
        lead="Programmation passée et à venir de l’IFT. Filtrez, ouvrez une fiche pour la mettre à jour, relevez les participants et la note d’impact jeunesse."
        actions={
          <>
            <SubscribeCalendarLink />
            <NewEventButton />
          </>
        }
      />
      <ArchiveExplorer
        events={toEventViews(events, communities, documents, today)}
        today={today}
        variant="full"
        communities={communityOptions}
        initialFilters={initial}
        admin={{ communities: communityOptions, openNew: raw.nouveau === "1" }}
      />
    </Page>
  );
}
