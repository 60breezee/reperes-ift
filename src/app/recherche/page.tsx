import { AskPanel } from "@/components/ask-panel";
import { Page, PageIntro } from "@/components/ui";
import { BRAND } from "@/lib/brand";

export const metadata = { title: `${BRAND.memoryName} · Recherche dans les archives` };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { q } = await searchParams;
  const initial = Array.isArray(q) ? q[0] : q;
  return (
    <Page>
      <PageIntro
        eyebrow={`${BRAND.memoryName} · recherche sourcée`}
        title={<>Interroger la <em className="not-italic text-blue">mémoire</em> de l’IFT</>}
        lead="Posez une question sur la programmation, les espaces et les organisations partenaires. Chaque réponse cite ses sources, cliquables."
      />
      <section aria-label="Questions et réponses" className="min-w-0 max-w-[860px]">
        <AskPanel initialQuestion={initial} />
      </section>
    </Page>
  );
}
