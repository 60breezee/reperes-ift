import Link from "next/link";
import { notFound } from "next/navigation";
import { EventActions } from "@/components/event-actions";
import { ReportView } from "@/components/report-view";
import { Badge, Empty, PageHeader, Panel } from "@/components/ui";
import { formatDateRange, formatDateTime } from "@/lib/dates";
import { CATEGORY_LABELS, DOCUMENT_TYPE_LABELS, EVENT_STATUS, SPACES } from "@/lib/labels";
import { getRepository } from "@/lib/repository";
import { formatFcfa, formatNumber } from "@/lib/text";

export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const repo = await getRepository();
  const event = await repo.getEvent(decodeURIComponent(slug));
  if (!event) notFound();
  const [communities, documents] = await Promise.all([repo.listCommunities(), repo.listDocuments({ eventId: event.id })]);
  const partners = communities.filter((c) => event.communityIds.includes(c.id));
  const status = EVENT_STATUS[event.status];

  const meta: [string, React.ReactNode][] = [
    ["Référence", <span key="id" className="font-mono">{event.id}</span>],
    ["Dates", formatDateRange(event.startDate, event.endDate)],
    ["Espace IFT", `${SPACES[event.space].label} — ${event.venue}`],
    ["Catégorie", CATEGORY_LABELS[event.category]],
    ["Participants", event.actualAttendees !== null ? `${formatNumber(event.actualAttendees)} sur ${formatNumber(event.expectedAttendees)} attendus` : `${formatNumber(event.expectedAttendees)} attendus`],
    ["Budget", formatFcfa(event.budgetFcfa)],
    ["Notion", event.notionPageId ? <span key="n" className="font-mono text-xs break-all">{event.notionPageId}</span> : "Non synchronisé"],
    ["Dernière synchro", event.syncedAt ? formatDateTime(event.syncedAt) : "—"],
  ];

  return (
    <>
      <p className="mb-3 text-[13px]">
        <Link href="/evenements" className="text-accent hover:underline">
          Archives
        </Link>
      </p>
      <PageHeader
        title={event.title}
        description={event.summary}
        actions={<Badge tone={status.tone}>{status.label}</Badge>}
      />
      {event.status === "a-valider" ? (
        <p className="mb-6 rounded-panel border border-warn/30 bg-warn-soft px-4 py-3 text-warn">
          Fiche créée à partir d&apos;un document déposé : vérifiez les informations avant publication.
        </p>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Bilan" action={event.report ? <span className="text-xs text-muted">{event.report.source === "manuel" ? "Rédigé par l'équipe" : "Généré, à relire"}</span> : null}>
            {event.report ? <ReportView report={event.report} /> : <Empty>Aucun bilan pour l&apos;instant. Générez-le en un clic à partir des données de la fiche.</Empty>}
          </Panel>
          {event.notes ? (
            <Panel title="Notes de l'équipe">
              <p className="max-w-[68ch] px-5 py-4 text-fg-2">{event.notes}</p>
            </Panel>
          ) : null}
          <Panel title="Documents liés">
            {documents.length ? (
              <ul className="divide-y divide-line">
                {documents.map((d) => (
                  <li key={d.id} className="flex justify-between gap-3 px-5 py-3">
                    <Link href={`/documents#${d.id}`} className="font-medium hover:text-accent">
                      {d.title}
                    </Link>
                    <span className="text-[13px] text-muted">{DOCUMENT_TYPE_LABELS[d.type]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Aucun document lié.</Empty>
            )}
          </Panel>
        </div>
        <aside className="flex min-w-0 flex-col gap-6">
          <Panel title="Actions">
            <div className="px-5 py-4">
              <EventActions eventId={event.id} hasReport={Boolean(event.report)} />
            </div>
          </Panel>
          <Panel title="Métadonnées">
            <dl className="divide-y divide-line">
              {meta.map(([k, v]) => (
                <div key={k} className="px-5 py-2.5">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="mt-0.5">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel title="Communautés partenaires">
            {partners.length ? (
              <ul className="divide-y divide-line">
                {partners.map((c) => (
                  <li key={c.id} className="px-5 py-2.5">
                    <Link href={`/communautes/${c.slug}`} className="font-medium hover:text-accent">
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Aucune.</Empty>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
