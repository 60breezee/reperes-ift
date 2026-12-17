import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Check, Globe, Mail } from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete";
import { EditCommunityButton } from "@/components/forms/community-form";
import { Empty, Eyebrow, Meta, Page, Panel, Status } from "@/components/ui";
import { COMMUNITY_VISUALS } from "@/lib/community-images";
import { formatDate, todayIso } from "@/lib/dates";
import { COMMUNITY_LINK_LABELS, CONVENTION_STATUS, DOCUMENT_TYPE_LABELS, PARTNERSHIP_STATUS } from "@/lib/labels";
import { Restricted } from "@/components/restricted";
import { audit, getScopedData, recordPageDenial } from "@/lib/auth";
import { PUBLIC_ACTOR } from "@/lib/access/roles";
import { formatNumber } from "@/lib/text";
import { toEventViews, type EventView } from "@/lib/views";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Les métadonnées n'exposent que la fiche publique, quel que soit le compte connecté.
  const found = await (await getScopedData(PUBLIC_ACTOR)).findCommunity(decodeURIComponent(slug));
  return found.status === "ok" ? { title: found.value.name, description: found.value.description || undefined } : { title: "Communauté introuvable" };
}

/** Liste d'événements d'une fiche : date, titre, puis effectif relevé ou lieu. */
function EventRows({ events }: { events: EventView[] }) {
  return (
    <ul className="border-t border-line">
      {events.map((e) => (
        <li key={e.id}>
          <Link href={`/evenements/${e.slug}`} className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 border-b border-line py-3.5 transition-colors hover:bg-surface md:grid-cols-[130px_minmax(0,1fr)_auto]">
            <span className="text-[13.5px] text-stone">{e.dateLabel}</span>
            <span className="col-span-2 truncate font-sans text-[16px] font-semibold leading-[24px] md:col-span-1">{e.title}</span>
            <span className="text-[13.5px] text-stone tabular-nums">{e.status === "annule" ? "Annulé" : e.actual !== null ? `${formatNumber(e.actual)} participants` : e.place}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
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
  const today = todayIso();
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
  const views = toEventViews(events, communities, allDocuments, today);
  // À venir : du plus proche au plus lointain ; passées : de la plus récente à la plus ancienne.
  const upcoming = views.filter((e) => e.endDate >= today).reverse();
  const past = views.filter((e) => e.endDate < today);
  const partnership = community.partnershipStatus ? PARTNERSHIP_STATUS[community.partnershipStatus] : null;
  const ownAlerts = alerts.filter((a) => a.communityId === community.id);
  // Seul un visuel publié par la communauté elle-même illustre sa fiche.
  const visual = COMMUNITY_VISUALS[community.slug]?.kind === "officiel" ? COMMUNITY_VISUALS[community.slug] : null;
  const links = community.links ?? [];
  const highlights = community.highlights ?? [];
  const hasContacts = Boolean(community.website || community.publicEmail || links.length);
  const aside = hasContacts || admin || documents.length > 0;
  const contact = "group flex items-center justify-between gap-3 border-b border-line py-3 text-[15px] font-semibold leading-[23px] transition-colors hover:text-blue";

  return (
    <Page>
      <Link href="/communautes" className="mt-6 inline-flex items-center gap-2 text-[13.5px] text-stone hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" strokeWidth={1.4} /> Communautés
      </Link>
      <header className={`grid gap-10 pb-10 pt-6 ${visual ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-14" : ""}`}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <Eyebrow>{community.domain}</Eyebrow>
            {community.iftPartner ? <Status tone="ok">Partenaire de l&apos;IFT</Status> : null}
            {partnership ? <Status tone={partnership.tone}>Suivi : {partnership.label}</Status> : null}
          </div>
          <h1 className="mt-3 text-balance text-[32px] font-bold leading-[40px] tracking-[-0.02em] md:text-[44px] md:leading-[54px]">{community.name}</h1>
          {community.description ? <p className="mt-5 max-w-[640px] text-[16px] leading-[26px] text-ink-2">{community.description}</p> : null}
          {community.themes?.length ? (
            <ul aria-label="Technologies et thématiques" className="mt-5 flex flex-wrap gap-2">
              {community.themes.map((t) => (
                <li key={t}>
                  <Link href={`/communautes?theme=${encodeURIComponent(t)}`} className="inline-flex h-8 items-center rounded-card border border-line px-3 text-[13px] font-medium text-ink-2 transition-colors hover:border-blue hover:text-blue">{t}</Link>
                </li>
              ))}
            </ul>
          ) : null}
          {admin ? (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <EditCommunityButton community={community} />
              <ConfirmDeleteButton
                url={`/api/communities/${encodeURIComponent(community.id)}`}
                name={community.name}
                consequence="La communauté sera retirée du portail, ainsi que ses conventions. Ses événements sont conservés, sans ce partenaire."
                redirectTo="/communautes"
              />
            </div>
          ) : null}
          {ownAlerts.map((a) => (
            <p key={a.conventionId} className={`mt-6 border-l-2 pl-4 text-[14px] leading-[22px] ${a.severity === "critique" ? "border-err text-err" : "border-warn text-warn"}`}>
              {a.conventionTitle} : {a.message} Échéance le {formatDate(a.endDate)}.
            </p>
          ))}
        </div>
        {visual ? (
          <figure className="min-w-0">
            <div className="relative aspect-[3/2] overflow-hidden border border-line bg-surface">
              <Image src={visual.src} alt="" fill priority sizes="(min-width: 1024px) 420px, 100vw" className="photo object-cover" />
            </div>
            <figcaption className="mt-2 text-[12.5px] leading-[18px] text-stone">{visual.credit}</figcaption>
          </figure>
        ) : null}
      </header>

      <div className="grid grid-cols-2 border-t border-line md:grid-cols-4">
        <Meta label="Événements">{events.length}</Meta>
        <Meta label="Participants relevés">{measured.length ? `${formatNumber(attendees)} sur ${measured.length} événement${measured.length > 1 ? "s" : ""}` : "Aucun relevé saisi"}</Meta>
        {admin ? <Meta label="Conventions">{conventions.length || "Aucune enregistrée"}</Meta> : null}
        {community.contactName ? (
          <Meta label="Référent">
            {community.contactName}{community.contactRole ? `, ${community.contactRole}` : ""}
            {community.contactEmail ? <a href={`mailto:${community.contactEmail}`} className="mt-0.5 block break-all text-[13.5px] font-medium text-blue hover:text-blue-hover">{community.contactEmail}</a> : null}
          </Meta>
        ) : null}
        {typeof community.memberCount === "number" ? <Meta label="Membres déclarés">{formatNumber(community.memberCount)}</Meta> : null}
      </div>

      <div className={`mt-14 grid gap-14 ${aside ? "lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16" : "max-w-[860px]"}`}>
        <div className="flex min-w-0 flex-col gap-12">
          <Panel title="Rendez-vous à venir">
            {upcoming.length ? <EventRows events={upcoming} /> : <Empty>Aucun rendez-vous n&apos;est annoncé pour l&apos;instant.</Empty>}
          </Panel>
          <Panel title="Activités passées">
            {past.length ? <EventRows events={past} /> : <Empty>Aucune activité passée n&apos;est enregistrée avec cette communauté.</Empty>}
          </Panel>
          {highlights.length ? (
            <Panel title="Réalisations et collaborations">
              <ul className="border-t border-line">
                {highlights.map((h) => (
                  <li key={h} className="grid grid-cols-[20px_minmax(0,1fr)] gap-x-2 border-b border-line py-3 text-[15px] leading-[24px] text-ink-2">
                    <Check aria-hidden className="mt-1 size-4 text-blue" strokeWidth={2} />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
        {aside ? (
        <div className="flex min-w-0 flex-col gap-12">
          {hasContacts ? (
            <Panel title="Contacts et réseaux">
              <ul className="border-t border-line">
                {community.website ? (
                  <li>
                    <a href={community.website} target="_blank" rel="noopener noreferrer" className={contact}>
                      <span className="flex min-w-0 items-center gap-2.5"><Globe aria-hidden className="size-4 shrink-0 text-blue" strokeWidth={1.7} /> <span className="truncate">Site ou page publique</span></span>
                      <ArrowUpRight aria-hidden className="size-4 shrink-0 text-blue" strokeWidth={1.8} />
                    </a>
                  </li>
                ) : null}
                {community.publicEmail ? (
                  <li>
                    <a href={`mailto:${community.publicEmail}`} className={contact}>
                      <span className="flex min-w-0 items-center gap-2.5"><Mail aria-hidden className="size-4 shrink-0 text-blue" strokeWidth={1.7} /> <span className="truncate">{community.publicEmail}</span></span>
                    </a>
                  </li>
                ) : null}
                {links.map((l) => (
                  <li key={`${l.kind}-${l.url}`}>
                    <a href={l.url} target="_blank" rel="noopener noreferrer" className={contact}>
                      <span className="min-w-0 truncate">{COMMUNITY_LINK_LABELS[l.kind]}</span>
                      <ArrowUpRight aria-hidden className="size-4 shrink-0 text-blue" strokeWidth={1.8} />
                    </a>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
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
        ) : null}
      </div>
    </Page>
  );
}
