import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete";
import { EditCommunityButton } from "@/components/forms/community-form";
import { Empty, Eyebrow, Meta, Page, Panel, Status } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { CONVENTION_STATUS, DOCUMENT_TYPE_LABELS, PARTNERSHIP_STATUS } from "@/lib/labels";
import { Restricted } from "@/components/restricted";
import { audit, getScopedData, recordPageDenial } from "@/lib/auth";
import { PUBLIC_ACTOR } from "@/lib/access/roles";
import { formatNumber } from "@/lib/text";
import { toEventViews } from "@/lib/views";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Les métadonnées n'exposent que la fiche publique, quel que soit le compte connecté.
  const found = await (await getScopedData(PUBLIC_ACTOR)).findCommunity(decodeURIComponent(slug));
  return found.status === "ok" ? { title: found.value.name, description: found.value.description || undefined } : { title: "Communauté introuvable" };
}

export default async function CommunityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getScopedData();
  const found = await data.findCommunity(decodeURIComponent(slug));
  if (found.status === "not_found") notFound();
  if (found.status === "forbidden") {
    // Un responsable ne consulte que les communautés qui lui sont attribuées.
    await recordPageDenial(data.actor, { action: "community.read", resourceType: "community", resourceId: decodeURIComponent(slug) });
    return (
      <Restricted
        actor={data.actor}
        eyebrow="Communautés"
        title="Communauté hors de votre périmètre"
        lead="Votre compte donne accès aux seules communautés dont vous êtes responsable."
        path={`/communautes/${slug}`}
        exit={{ href: "/communautes", label: "Vos communautés" }}
      />
    );
  }
  const community = found.value;
  const admin = found.access === "full";
  const [allEvents, documents, allDocuments, communities, conventions, alerts] = await Promise.all([
    data.listEvents({ communityId: community.id, sort: "date-desc" }),
    data.listDocuments({ communityId: community.id }),
    data.listDocuments(),
    data.listCommunities(),
    data.listConventions({ communityId: community.id }),
    data.getConventionAlerts(),
  ]);
  if (admin) await audit(data.actor, { action: "convention.list", resourceType: "convention", detail: { communityId: community.id, total: conventions.length, via: "page" } });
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
        {admin ? <Meta label="Conventions">{conventions.length || "Aucune enregistrée"}</Meta> : null}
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
          {admin ? (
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
          ) : null}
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
