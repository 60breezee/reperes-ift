import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Empty, Eyebrow, Meta, Page, Panel, Status } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { DOCUMENT_TYPE_LABELS, PARTNERSHIP_STATUS } from "@/lib/labels";
import { getRepository } from "@/lib/repository";
import { formatNumber } from "@/lib/text";
import { CONVENTION_SHORT, toEventViews } from "@/lib/views";

export const dynamic = "force-dynamic";

export default async function CommunityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const repo = await getRepository();
  const community = await repo.getCommunity(decodeURIComponent(slug));
  if (!community) notFound();
  const [events, documents, allDocuments, communities, alerts] = await Promise.all([
    repo.listEvents({ communityId: community.id, sort: "date-desc" }),
    repo.listDocuments({ communityId: community.id }),
    repo.listDocuments(),
    repo.listCommunities(),
    repo.getConventionAlerts(),
  ]);
  const alert = alerts.find((a) => a.communityId === community.id);
  const views = toEventViews(events, communities, allDocuments);
  const partnership = PARTNERSHIP_STATUS[community.partnershipStatus];
  const conv = CONVENTION_SHORT[community.conventionStatus];

  return (
    <Page>
      <Link href="/communautes" className="mt-6 inline-flex items-center gap-2 text-[13.5px] text-stone hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" strokeWidth={1.4} /> Communautés
      </Link>
      <header className="pb-10 pt-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <Eyebrow>{community.domain}</Eyebrow>
          <Status tone={partnership.tone}>{partnership.label}</Status>
        </div>
        <h1 className="mt-3 text-[32px] font-bold leading-[40px] tracking-[-0.02em] md:text-[44px] md:leading-[54px]">{community.name}</h1>
        <p className="mt-5 max-w-[640px] text-[16px] leading-[26px] text-ink-2">{community.description}</p>
        {alert ? (
          <p className={`mt-6 border-l-2 pl-4 text-[14px] leading-[22px] ${alert.severity === "critique" ? "border-err text-err" : "border-warn text-warn"}`}>
            {alert.message} Échéance le {formatDate(alert.endDate)}.
          </p>
        ) : null}
      </header>

      <div className="grid grid-cols-2 border-t border-line md:grid-cols-5">
        <Meta label="Référent">{community.contactName}</Meta>
        <Meta label="Fonction">{community.contactRole}</Meta>
        <Meta label="Contact"><span className="break-all">{community.contactEmail || "Non renseigné"}</span></Meta>
        <Meta label="Membres">{community.memberCount ? formatNumber(community.memberCount) : "—"}</Meta>
        <Meta label="Convention">
          <Status tone={conv.tone}>{conv.label}</Status>
          {community.conventionEndDate ? <span className="block text-[13px] font-normal text-stone">jusqu&apos;au {formatDate(community.conventionEndDate)}</span> : null}
        </Meta>
      </div>

      <div className="mt-14 grid gap-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16">
        <Panel title={`Événements co-organisés · ${views.length}`}>
          {views.length ? (
            <ul className="border-t border-line">
              {views.map((e) => (
                <li key={e.id}>
                  <Link href={`/evenements/${e.slug}`} className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 border-b border-line py-3.5 transition-colors hover:bg-surface md:grid-cols-[130px_110px_minmax(0,1fr)_auto]">
                    <span className="mono-label">{e.cote}</span>
                    <span className="text-right text-[13.5px] text-stone md:text-left">{e.dateLabel}</span>
                    <span className="col-span-2 truncate font-sans text-[16px] font-semibold leading-[24px] md:col-span-1">{e.title}</span>
                    <span className="text-[13.5px] text-stone">{e.spaceLabel}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Aucun événement co-organisé pour l&apos;instant.</Empty>
          )}
        </Panel>
        <Panel title="Conventions et documents">
          {documents.length ? (
            <ul className="border-t border-line">
              {documents.map((d) => (
                <li key={d.id} className="border-b border-line py-3">
                  <Link href={`/documents#${d.id}`} className="font-sans text-[16px] font-semibold leading-[24px] hover:text-blue">{d.title}</Link>
                  <p className="mt-0.5"><Status>{DOCUMENT_TYPE_LABELS[d.type]}</Status> <span className="text-[13px] text-stone">· {formatDate(d.date)}</span></p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Aucun document archivé.</Empty>
          )}
        </Panel>
      </div>
    </Page>
  );
}
