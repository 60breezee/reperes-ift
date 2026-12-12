import Link from "next/link";
import { ExtractButton, IngestionForm } from "@/components/extraction";
import { Badge, PageHeader, Panel } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { DOCUMENT_TYPE_LABELS } from "@/lib/labels";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documents" };

export default async function DocumentsPage() {
  const repo = await getRepository();
  const [documents, communities, events, alerts] = await Promise.all([
    repo.listDocuments(),
    repo.listCommunities(),
    repo.listEvents(),
    repo.getConventionAlerts(),
  ]);
  const communityById = new Map(communities.map((c) => [c.id, c]));
  const eventById = new Map(events.map((e) => [e.id, e]));
  const alertByCommunity = new Map(alerts.map((a) => [a.communityId, a]));

  return (
    <>
      <PageHeader title="Documents" description="Conventions, comptes rendus et fiches techniques. Déposez un texte pour en extraire les informations clés et créer la fiche correspondante." />
      <Panel title="Déposer un document" className="mb-6 scroll-mt-6">
        <div id="depot" />
        <IngestionForm />
      </Panel>
      <div className="flex flex-col gap-4">
        {documents.map((d) => {
          const community = d.communityId ? communityById.get(d.communityId) : undefined;
          const event = d.eventId ? eventById.get(d.eventId) : undefined;
          const alert = d.type === "convention" && community ? alertByCommunity.get(community.id) : undefined;
          return (
            <article key={d.id} id={d.id} className="scroll-mt-6 rounded-panel border border-line bg-surface">
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-3.5">
                <div>
                  <h2 className="font-serif text-base font-medium">{d.title}</h2>
                  <p className="text-[13px] text-muted">
                    <span className="font-mono">{d.id}</span> · {formatDate(d.date)}
                    {community ? (
                      <>
                        {" · "}
                        <Link href={`/communautes/${community.slug}`} className="text-accent hover:underline">
                          {community.name}
                        </Link>
                      </>
                    ) : null}
                    {event ? (
                      <>
                        {" · "}
                        <Link href={`/evenements/${event.slug}`} className="text-accent hover:underline">
                          {event.title}
                        </Link>
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="flex gap-2">
                  {alert ? <Badge tone={alert.severity === "critique" ? "err" : "warn"}>Échéance J-{alert.daysLeft}</Badge> : null}
                  <Badge tone="neutral">{DOCUMENT_TYPE_LABELS[d.type]}</Badge>
                </div>
              </header>
              <div className="flex flex-col gap-3 px-5 py-4">
                <details>
                  <summary className="cursor-pointer text-[13px] text-fg-2">Lire le texte</summary>
                  <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap font-sans text-[13px] leading-5 text-fg-2">{d.rawText}</pre>
                </details>
                <ExtractButton documentId={d.id} />
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
