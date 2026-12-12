import { CommunitiesGrid } from "@/components/communities-grid";
import { Page, PageIntro } from "@/components/ui";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "Communautés" };

export default async function CommunitiesPage() {
  const repo = await getRepository();
  const [communities, allEvents] = await Promise.all([repo.listCommunities(), repo.listEvents()]);
  const events = allEvents.filter((e) => e.status !== "a-valider");
  const eventCounts = Object.fromEntries(communities.map((c) => [c.id, events.filter((e) => e.communityIds.includes(c.id)).length]));
  return (
    <Page>
      <PageIntro
        eyebrow={`Organisations partenaires · ${communities.length}`}
        title={<>Celles et ceux qui font <em className="not-italic text-blue">vivre</em> l’IFT</>}
        lead="Associations, collectifs et communautés qui collaborent avec l’Institut Français du Togo."
      />
      <div className="mt-12">
        <CommunitiesGrid communities={communities} eventCounts={eventCounts} />
      </div>
    </Page>
  );
}
