import { CommunityDirectory } from "@/components/community-directory";
import { NewCommunityButton } from "@/components/forms/community-form";
import { Empty, Page, PageIntro } from "@/components/ui";
import { communityStats } from "@/lib/community-stats";
import { isAdmin } from "@/lib/access/policy";
import { getScopedData } from "@/lib/auth";
import { isTechCommunity } from "@/lib/tech";

export const dynamic = "force-dynamic";
export const metadata = { title: "Communautés" };

export default async function CommunitiesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const data = await getScopedData();
  const admin = isAdmin(data.actor);
  const manager = data.actor.role === "COMMUNITY_MANAGER";
  const [all, events, conventions] = await Promise.all([data.listCommunities(), data.listEvents(), data.listConventions()]);
  const communities = all;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const techCount = all.filter(isTechCommunity).length;
  return (
    <Page>
      <PageIntro
        eyebrow={manager ? `Communautés · ${communities.length} attribuée${communities.length > 1 ? "s" : ""} à votre compte` : `Communautés · ${techCount} tech sur ${communities.length} recensée${communities.length > 1 ? "s" : ""}`}
        title={manager ? "Vos communautés" : "Annuaire des communautés"}
        lead={
          admin
            ? "Communautés tech, associations et collectifs de Lomé qui collaborent avec l’Institut Français du Togo : événements, participants relevés et conventions."
            : manager
              ? "Les communautés dont vous êtes responsable : leurs événements, leurs participants relevés et leurs comptes rendus."
              : "Communautés tech, associations et collectifs qui collaborent avec l’Institut Français du Togo. Cherchez par nom, par domaine ou par thématique."
        }
        actions={<NewCommunityButton initiallyOpen={params.nouvelle === "1"} />}
      />
      {communities.length ? (
        <CommunityDirectory
          communities={communities}
          stats={communityStats(communities, events, conventions)}
          showConventions={admin}
          initialFilters={{ q: first(params.q) ?? "", domain: first(params.domaine) ?? "", theme: first(params.theme) ?? "" }}
        />
      ) : (
        <Empty>{manager ? "Aucune communauté n’est encore attribuée à votre compte. Adressez-vous à l’administration de l’IFT." : "Aucune communauté n’est enregistrée pour le moment."}</Empty>
      )}
    </Page>
  );
}
