import { AskPanel } from "@/components/ask-panel";
import { Page, PageIntro } from "@/components/ui";
import { isAdmin } from "@/lib/access/policy";
import { getActor } from "@/lib/auth";
import { BRAND } from "@/lib/brand";

export const metadata = { title: `${BRAND.memoryName} · Recherche dans les archives` };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { q } = await searchParams;
  const initial = Array.isArray(q) ? q[0] : q;
  const actor = await getActor();
  return (
    <Page>
      <PageIntro
        eyebrow={`${BRAND.memoryName} · recherche sourcée`}
        title="Interroger les données du portail"
        lead={
          isAdmin(actor)
            ? "Posez une question sur les événements, les espaces, les communautés, les conventions, les comptes rendus ou les indicateurs d’impact. Chaque réponse cite ses sources, cliquables."
            : actor.role === "COMMUNITY_MANAGER"
              ? "Posez une question sur les événements, les comptes rendus et les indicateurs de vos communautés. La Mémoire ne répond qu’à partir des données accessibles à votre compte ; chaque réponse cite ses sources."
              : "Posez une question sur les événements, les espaces, les communautés ou les indicateurs d’impact publics. La Mémoire ne répond qu’à partir des informations publiques ; chaque réponse cite ses sources."
        }
      />
      <section aria-label="Questions et réponses" className="min-w-0 max-w-[860px]">
        <AskPanel initialQuestion={initial} />
      </section>
    </Page>
  );
}
