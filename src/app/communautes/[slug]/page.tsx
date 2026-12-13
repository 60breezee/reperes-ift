import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete";
import { EditCommunityButton } from "@/components/forms/community-form";
import { Empty, Eyebrow, Meta, Page, Panel, Status } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { CONVENTION_STATUS, DOCUMENT_TYPE_LABELS, PARTNERSHIP_STATUS } from "@/lib/labels";
import { getRepository } from "@/lib/repository";
import { formatNumber } from "@/lib/text";
import { toEventViews } from "@/lib/views";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const community = await (await getRepository()).getCommunity(decodeURIComponent(slug));
  return community ? { title: community.name, description: community.description || undefined } : { title: "Communauté introuvable" };
}

export default async function CommunityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const repo = await getRepository();
  const community = await repo.getCommunity(decodeURIComponent(slug));
  if (!community) notFound();
  const [allEvents, documents, allDocuments, communities, conventions, alerts] = await Promise.all([
    repo.listEvents({ communityId: community.id, sort: "date-desc" }),
    repo.listDocuments({ communityId: community.id }),
    repo.listDocuments(),
    repo.listCommunities(),
    repo.listConventions({ communityId: community.id }),
    repo.getConventionAlerts(),
  ]);
  const events = allEvents.filter((e) => e.status !== "a-valider");
  const measured = events.filter((e) => typeof e.actualAttendees === "number");
  const attendees = measured.reduce((s, e) => s + (e.actualAttendees ?? 0), 0);
  const views = toEventViews(events, communities, allDocuments);
  const partnership = community.partnershipStatus ? PARTNERSHIP_STATUS[community.partnershipStatus] : null;
  const ownAlerts = alerts.filter((a) => a.communityId === community.id);

  return (
    <Page>
      <Link href="/communautes" className="mt-6 inline-flex items-center gap-2 text-[13.5px] text-stone hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" strokeWidth={1.4} /> Communautés
      </Link>
      <header className="pb-10 pt-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <Eyebrow>{community.domain}</Eyebrow>
          {partnership ? <Status tone={partnership.tone}>{partnership.label}</Status> : null}
        </div>
        <h1 className="mt-3 text-[32px] font-bold leading-[40px] tracking-[-0.02em] md:text-[44px] md:leading-[54px]">{community.name}</h1>
        {community.description ? <p className="mt-5 max-w-[640px] text-[16px] leading-[26px] text-ink-2">{community.description}</p> : null}
        {community.website ? (
          <a href={community.website} target="_blank" rel="noreferrer" className="mt-4 inline-block break-all text-[14px] font-semibold text-blue hover:underline">{community.website}</a>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <EditCommunityButton community={community} />
          <ConfirmDeleteButton
            url={`/api/communities/${encodeURIComponent(community.id)}`}
            name={community.name}
            consequence="La communauté sera retirée du portail, ainsi que ses conventions. Ses événements sont conservés, sans ce partenaire."
            redirectTo="/communautes"
          />
        </div>
        {ownAlerts.map((a) => (
          <p key={a.conventionId} className={`mt-6 border-l-2 pl-4 text-[14px] leading-[22px] ${a.severity === "critique" ? "border-err text-err" : "border-warn text-warn"}`}>
            {a.conventionTitle} : {a.message} Échéance le {formatDate(a.endDate)}.
          </p>
        ))}
      </header>

      <div className="grid grid-cols-2 border-t border-line md:grid-cols-4">
        <Meta label="Événements">{events.length}</Meta>
        <Meta label="Participants relevés">{measured.length ? `${formatNumber(attendees)} sur ${measured.length} événement${measured.length > 1 ? "s" : ""}` : "Aucun relevé saisi"}</Meta>
        <Meta label="Conventions">{conventions.length || "Aucune enregistrée"}</Meta>
        {community.contactName ? <Meta label="Référent">{community.contactName}{community.contactRole ? `, ${community.contactRole}` : ""}</Meta> : null}
      </div>

      <div className="mt-14 grid gap-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16">
        <Panel title="Événements liés">
          {views.length ? (
            <ul className="border-t border-line">
              {views.map((e) => (
                <li key={e.id}>
                  <Link href={`/evenements/${e.slug}`} className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 border-b border-line py-3.5 transition-colors hover:bg-surface md:grid-cols-[130px_minmax(0,1fr)_auto]">
                    <span className="text-[13.5px] text-stone">{e.dateLabel}</span>
                    <span className="col-span-2 truncate font-sans text-[16px] font-semibold leading-[24px] md:col-span-1">{e.title}</span>
                    <span className="text-[13.5px] text-stone tabular-nums">{e.actual !== null ? `${formatNumber(e.actual)} participants` : e.place}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Aucun événement n&apos;est rattaché à cette communauté pour l&apos;instant.</Empty>
          )}
        </Panel>
        <div className="flex min-w-0 flex-col gap-12">
          <Panel title="Conventions" action={<Link href="/conventions?nouvelle=1" className="text-[13.5px] font-semibold text-blue hover:text-blue-hover">Enregistrer</Link>}>
            {conventions.length ? (
              <ul className="border-t border-line">
                {conventions.map((c) => (
                  <li key={c.id} className="border-b border-line py-3">
                    <Link href={`/conventions#${c.id}`} className="font-sans text-[15.5px] font-semibold leading-[23px] hover:text-blue">{c.title}</Link>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-stone">
                      <Status tone={CONVENTION_STATUS[c.status].tone}>{CONVENTION_STATUS[c.status].label}</Status>
                      {c.endDate ? <span>· échéance le {formatDate(c.endDate)}</span> : null}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Aucune convention n&apos;est enregistrée avec cette communauté.</Empty>
            )}
          </Panel>
          {documents.length ? (
            <Panel title="Comptes rendus et documents">
              <ul className="border-t border-line">
                {documents.map((d) => (
                  <li key={d.id} className="border-b border-line py-3">
                    <Link href={`/impact#${d.id}`} className="font-sans text-[15.5px] font-semibold leading-[23px] hover:text-blue">{d.title}</Link>
                    <p className="mt-0.5"><Status>{DOCUMENT_TYPE_LABELS[d.type]}</Status> <span className="text-[13px] text-stone">· {formatDate(d.date)}</span></p>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
      </div>
    </Page>
  );
}
