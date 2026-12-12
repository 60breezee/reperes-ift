import Link from "next/link";
import { ExtractButton } from "@/components/extraction";
import { Empty, Page, PageIntro, Status } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { DOCUMENT_TYPE_LABELS } from "@/lib/labels";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documents" };

export default async function DocumentsPage() {
  const repo = await getRepository();
  const [documents, communities, events] = await Promise.all([repo.listDocuments(), repo.listCommunities(), repo.listEvents()]);
  const communityById = new Map(communities.map((c) => [c.id, c]));
  const eventById = new Map(events.map((e) => [e.id, e]));
  const sorted = documents.toSorted((a, b) => b.date.localeCompare(a.date));

  return (
    <Page>
      <PageIntro
        eyebrow={documents.length ? `Documents · ${documents.length}` : "Documents"}
        title={<>Les documents <em className="not-italic text-blue">archivés</em></>}
        lead="Conventions, comptes rendus et fiches techniques rattachés aux événements et aux organisations partenaires."
      />
      {sorted.length ? (
        <ol className="border-t border-line">
          {sorted.map((d) => {
            const community = d.communityId ? communityById.get(d.communityId) : undefined;
            const event = d.eventId ? eventById.get(d.eventId) : undefined;
            return (
              <li key={d.id} id={d.id} className="scroll-mt-6 border-b border-line py-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="mono-label">{formatDate(d.date)}</p>
                  <Status tone="neutral">{DOCUMENT_TYPE_LABELS[d.type]}</Status>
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
      ) : (
        <Empty>Aucun document n’est archivé pour le moment.</Empty>
      )}
    </Page>
  );
}
