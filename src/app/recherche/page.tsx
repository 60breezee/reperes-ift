import { AskPanel } from "@/components/ask-panel";
import { IngestionForm } from "@/components/extraction";
import { Eyebrow, Page, PageIntro } from "@/components/ui";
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
        lead="Posez une question sur les événements, les communautés et les conventions. Chaque réponse cite ses fiches, cliquables."
      />
      <div className="grid gap-16 xl:grid-cols-[minmax(0,1fr)_420px] xl:gap-20">
        <section aria-label="Questions et réponses" className="min-w-0">
          <AskPanel initialQuestion={initial} />
        </section>
        <section id="depot" aria-labelledby="depot-titre" className="min-w-0 scroll-mt-6 border-t border-line pt-5 xl:border-l xl:border-t-0 xl:pl-10 xl:pt-0">
          <Eyebrow>Ingestion documentaire</Eyebrow>
          <h2 id="depot-titre" className="mt-2 text-[26px] font-bold leading-[34px] tracking-[-0.02em]">Déposer un document</h2>
          <p className="mt-2 text-[14.5px] leading-[23px] text-ink-2">
            Programme, convention ou compte rendu : le texte est analysé, puis une fiche « À valider » est créée et reliée au lieu et à la communauté détectés.
          </p>
          <div className="mt-5">
            <IngestionForm />
          </div>
        </section>
      </div>
    </Page>
  );
}
