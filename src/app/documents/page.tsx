import Link from "next/link";
import { ConventionWatch } from "@/components/communities-grid";
import { ExtractButton, IngestionForm } from "@/components/extraction";
import { Eyebrow, Page, PageIntro, Status } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { DOCUMENT_TYPE_LABELS } from "@/lib/labels";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "Conventions et documents" };

export default async function DocumentsPage() {
  const repo = await getRepository();
  const [documents, communities, events, alerts] = await Promise.all([repo.listDocuments(), repo.listCommunities(), repo.listEvents(), repo.getConventionAlerts()]);
  const communityById = new Map(communities.map((c) => [c.id, c]));
  const eventById = new Map(events.map((e) => [e.id, e]));
  const alertByCommunity = new Map(alerts.map((a) => [a.communityId, a]));
  const sorted = documents.toSorted((a, b) => (a.type === "convention" ? 0 : 1) - (b.type === "convention" ? 0 : 1) || b.date.localeCompare(a.date));

  return (
    <Page>
      <PageIntro
        eyebrow={`Conventions et documents · ${documents.length}`}
        title={<>Le registre des <em className="not-italic text-blue">engagements</em></>}
        lead="Conventions de partenariat, comptes rendus et fiches techniques. Chaque texte peut être analysé pour en extraire parties, engagements, budget et échéances."
      />
      <ConventionWatch alerts={alerts} />

      <div className="mt-14 grid gap-14 xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-20">
        <section aria-label="Registre" className="min-w-0">
          <ol className="border-t border-line">
            {sorted.map((d) => {
              const community = d.communityId ? communityById.get(d.communityId) : undefined;
              const event = d.eventId ? eventById.get(d.eventId) : undefined;
              const alert = d.type === "convention" && community ? alertByCommunity.get(community.id) : undefined;
              return (
                <li key={d.id} id={d.id} className="scroll-mt-6 border-b border-line py-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="mono-label">{d.id} · {formatDate(d.date)}</p>
                    <span className="flex gap-4">
                      {alert ? <Status tone={alert.severity === "critique" ? "err" : "warn"}>Échéance J − {alert.daysLeft}</Status> : null}
                      <Status tone="neutral">{DOCUMENT_TYPE_LABELS[d.type]}</Status>
                    </span>
                  </div>
                  <h2 className="mt-2 text-[19px] font-bold leading-[28px]">{d.title}</h2>
                  {community || event ? (
                    <p className="mt-1.5 text-[13.5px] text-stone">
                      {community ? <Link href={`/communautes/${community.slug}`} className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:decoration-ink">{community.name}</Link> : null}
                      {community && event ? " · " : null}
                      {event ? <Link href={`/evenements/${event.slug}`} className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:decoration-ink">{event.title}</Link> : null}
                    </p>
                  ) : null}
                  <details className="mt-3">
                    <summary className="cursor-pointer text-[13.5px] text-ink-2">Lire le texte</summary>
                    <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-card bg-surface p-4 font-sans text-[13.5px] leading-[21px] text-ink-2">{d.rawText}</pre>
                  </details>
                  <div className="mt-4">
                    <ExtractButton documentId={d.id} />
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
        <section id="depot" aria-labelledby="depot-titre" className="min-w-0 scroll-mt-6 xl:sticky xl:top-6 xl:self-start">
          <Eyebrow>Ingestion documentaire</Eyebrow>
          <h2 id="depot-titre" className="mt-2 text-[26px] font-bold leading-[34px] tracking-[-0.02em]">Déposer un document</h2>
          <p className="mb-5 mt-2 text-[14.5px] leading-[23px] text-ink-2">Le texte est analysé puis archivé ; une fiche « À valider » peut être créée automatiquement.</p>
          <IngestionForm />
        </section>
      </div>
    </Page>
  );
}
