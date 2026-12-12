import { CommunitiesGrid } from "@/components/communities-grid";
import { HomeCollection } from "@/components/home/home-collection";
import { Band, SectionHead, buttonClass } from "@/components/ui";
import { VENUES } from "@/lib/brand";
import { todayIso } from "@/lib/dates";
import { getRepository } from "@/lib/repository";
import { toEventViews, venueStats } from "@/lib/views";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const repo = await getRepository();
  const today = todayIso();
  const [allEvents, communities, documents] = await Promise.all([repo.listEvents({ sort: "date-desc" }), repo.listCommunities(), repo.listDocuments()]);
  const events = allEvents.filter((e) => e.status !== "a-valider");

  const venues = VENUES.map((v) => ({ ...v, ...venueStats(events, v.space) }));
  const featured = communities.slice(0, 6);
  const eventCounts = Object.fromEntries(communities.map((c) => [c.id, events.filter((e) => e.communityIds.includes(c.id)).length]));

  return (
    <>
      <HomeCollection venues={venues} events={toEventViews(events, communities, documents, today)} today={today} />

      <Band tone="grey" id="communautes" label="Organisations partenaires">
        <SectionHead
          eyebrow="Organisations partenaires"
          title="Celles et ceux qui font vivre l’IFT"
          lead="Associations, collectifs et communautés qui collaborent avec l’Institut Français du Togo."
          aside={<Link href="/communautes" className={buttonClass.secondary}>Toutes les organisations</Link>}
        />
        <CommunitiesGrid communities={featured} eventCounts={eventCounts} />
      </Band>
    </>
  );
}
