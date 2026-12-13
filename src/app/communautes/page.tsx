import { CommunitiesGrid } from "@/components/communities-grid";
import { NewCommunityButton } from "@/components/forms/community-form";
import { Page, PageIntro } from "@/components/ui";
import { communityStats } from "@/lib/community-stats";
import { getRepository } from "@/lib/repository";
import { isTechCommunity } from "@/lib/tech";

export const dynamic = "force-dynamic";
export const metadata = { title: "Communautés" };

export default async function CommunitiesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const repo = await getRepository();
  const [all, events, conventions] = await Promise.all([repo.listCommunities(), repo.listEvents(), repo.listConventions()]);
  // Communautés tech d'abord, puis les autres partenaires (culture, enseignement supérieur…).
  const communities = [...all.filter(isTechCommunity), ...all.filter((c) => !isTechCommunity(c))];
  const techCount = all.filter(isTechCommunity).length;
  return (
    <Page>
      <PageIntro
        eyebrow={`Communautés · ${techCount} tech sur ${communities.length} recensée${communities.length > 1 ? "s" : ""}`}
        title="Communautés partenaires"
        lead="Communautés tech, associations et collectifs de Lomé qui collaborent avec l’Institut Français du Togo : événements, participants relevés et conventions."
        actions={<NewCommunityButton initiallyOpen={params.nouvelle === "1"} />}
      />
      <CommunitiesGrid communities={communities} stats={communityStats(communities, events, conventions)} />
    </Page>
  );
}
