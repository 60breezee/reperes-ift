import Link from "next/link";
import { notFound } from "next/navigation";
import { EventTable } from "@/components/event-table";
import { Badge, Empty, PageHeader, Panel } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { CONVENTION_STATUS, DOCUMENT_TYPE_LABELS, PARTNERSHIP_STATUS } from "@/lib/labels";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function CommunityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const repo = await getRepository();
  const community = await repo.getCommunity(decodeURIComponent(slug));
  if (!community) notFound();
  const [events, documents, alerts] = await Promise.all([
    repo.listEvents({ communityId: community.id }),
    repo.listDocuments({ communityId: community.id }),
    repo.getConventionAlerts(),
  ]);
  const alert = alerts.find((a) => a.communityId === community.id);
  return (
    <>
      <p className="mb-3 text-[13px]">
        <Link href="/communautes" className="text-accent hover:underline">
          Communautés
        </Link>
      </p>
      <PageHeader
        title={community.name}
        description={community.description}
        actions={<Badge tone={PARTNERSHIP_STATUS[community.partnershipStatus].tone}>{PARTNERSHIP_STATUS[community.partnershipStatus].label}</Badge>}
      />
      {alert ? (
        <p className={`mb-6 rounded-panel px-4 py-3 ${alert.severity === "critique" ? "bg-err-soft text-err" : "bg-warn-soft text-warn"}`}>
          {alert.message} Échéance le {formatDate(alert.endDate)}.
        </p>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Événements co-organisés">
            <EventTable events={events} empty="Aucun événement co-organisé pour l'instant." />
          </Panel>
          <Panel title="Conventions et documents">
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
              <Empty>Aucun document archivé.</Empty>
            )}
          </Panel>
        </div>
        <Panel title="Référent et convention">
          <dl className="divide-y divide-line">
            {[
              ["Référent", `${community.contactName} — ${community.contactRole}`],
              ["Contact", community.contactEmail || "Non renseigné"],
              ["Domaine", community.domain],
              ["Convention", CONVENTION_STATUS[community.conventionStatus].label],
              ["Échéance", community.conventionEndDate ? formatDate(community.conventionEndDate) : "—"],
            ].map(([k, v]) => (
              <div key={k} className="px-5 py-2.5">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="mt-0.5 break-words">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </>
  );
}
