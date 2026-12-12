import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EventActions } from "@/components/event-actions";
import { ReportView } from "@/components/report-view";
import { Empty, Eyebrow, Meta, Page, Panel, Status } from "@/components/ui";
import { formatDateRange, formatDateTime } from "@/lib/dates";
import { DOCUMENT_TYPE_LABELS } from "@/lib/labels";
import { getRepository } from "@/lib/repository";
import { formatFcfa, formatNumber } from "@/lib/text";
import { toEventView } from "@/lib/views";

/** Lieu affiché sans doublon : « Scène Jimi Hope et salle de conférence » plutôt que « Scène Jimi Hope — Scène Jimi Hope et … ». */
function lieuLabel(spaceLabel: string, venue: string): string {
  const venueText = venue.trim();
  if (!venueText) return spaceLabel;
  const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (fold(venueText).includes(fold(spaceLabel))) return venueText;
  if (fold(spaceLabel).includes(fold(venueText))) return spaceLabel;
  return `${spaceLabel} — ${venueText}`;
}

export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const repo = await getRepository();
  const event = await repo.getEvent(decodeURIComponent(slug));
  if (!event) notFound();
  const [communities, documents] = await Promise.all([repo.listCommunities(), repo.listDocuments()]);
  const v = toEventView(event, communities, documents);
  const partners = communities.filter((c) => event.communityIds.includes(c.id));

  return (
    <Page>
      <Link href="/evenements" className="mt-6 inline-flex items-center gap-2 text-[13.5px] text-stone hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" strokeWidth={1.4} /> Archives
      </Link>
      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:gap-14">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <Eyebrow>{v.cote} · {v.categoryLabel}</Eyebrow>
            <Status tone={v.statusTone}>{v.statusLabel}</Status>
          </div>
          <h1 className="mt-3 text-balance text-[32px] font-bold leading-[40px] tracking-[-0.02em] md:text-[44px] md:leading-[54px]">{v.title}</h1>
          <p className="mt-5 max-w-[620px] text-[16px] leading-[26px] text-ink-2">{event.summary}</p>
          {event.status === "a-valider" ? (
            <p className="mt-6 border-l-2 border-warn pl-4 text-[14px] leading-[22px] text-warn">
              Fiche créée à partir d&apos;un document déposé : vérifiez les informations avant publication.
            </p>
          ) : null}
        </div>
        <div className="relative h-[240px] overflow-hidden rounded-card border border-line sm:h-[300px]">
          <Image src={v.image.src} alt={v.image.alt} fill priority sizes="(min-width: 1024px) 460px, 100vw" className={`object-cover photo`} />
        </div>
      </div>

      <div className="mt-10 grid grid-cols-2 border-t border-line md:grid-cols-4">
        <Meta label="Dates">{formatDateRange(event.startDate, event.endDate)}</Meta>
        <Meta label="Lieu">{lieuLabel(v.spaceLabel, event.venue)}</Meta>
        <Meta label="Participants">{event.actualAttendees !== null ? `${formatNumber(event.actualAttendees)} sur ${formatNumber(event.expectedAttendees)}` : `${formatNumber(event.expectedAttendees)} attendus`}</Meta>
        <Meta label="Budget">{formatFcfa(event.budgetFcfa)}</Meta>
        <Meta label="Communauté">{partners.length ? partners.map((c) => c.name).join(", ") : "IFT seul"}</Meta>
        <Meta label="Convention"><Status tone={v.convention.tone}>{v.convention.label}</Status></Meta>
        <Meta label="Page Notion">{event.notionPageId ? <span className="break-all font-mono text-[12px] font-normal">{event.notionPageId}</span> : "Non synchronisée"}</Meta>
        <Meta label="Dernière synchro">{event.syncedAt ? formatDateTime(event.syncedAt) : "—"}</Meta>
      </div>

      <div className="mt-14 grid gap-14 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-16">
        <div className="flex min-w-0 flex-col gap-12">
          <Panel title="Bilan" action={event.report ? <span className="text-[12.5px] text-stone">{event.report.source === "manuel" ? "Rédigé par l'équipe" : "Généré, à relire"}</span> : null}>
            {event.report ? <ReportView report={event.report} /> : <Empty>Aucun bilan pour l&apos;instant. Générez-le en un clic à partir des données de la fiche.</Empty>}
          </Panel>
          {event.notes ? (
            <Panel title="Notes de l'équipe">
              <p className="max-w-[68ch] text-[15px] leading-[25px] text-ink-2">{event.notes}</p>
            </Panel>
          ) : null}
          <Panel title="Documents liés">
            {v.documents.length ? (
              <ul className="border-t border-line">
                {v.documents.map((d) => (
                  <li key={d.id} className="flex items-baseline justify-between gap-3 border-b border-line py-3">
                    <Link href={`/documents#${d.id}`} className="min-w-0 font-sans text-[16px] font-semibold leading-[24px] hover:text-blue">{d.title}</Link>
                    <Status>{DOCUMENT_TYPE_LABELS[d.type]}</Status>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Aucun document lié.</Empty>
            )}
          </Panel>
        </div>
        <aside className="flex min-w-0 flex-col gap-12">
          <Panel title="Actions">
            <EventActions eventId={event.id} hasReport={Boolean(event.report)} />
          </Panel>
          <Panel title="Partenaires">
            {partners.length ? (
              <ul className="border-t border-line">
                {partners.map((c) => (
                  <li key={c.id} className="border-b border-line py-3">
                    <Link href={`/communautes/${c.slug}`} className="font-sans text-[18px] font-semibold leading-[26px] hover:text-blue">{c.name}</Link>
                    <p className="text-[13px] text-stone">{c.contactName} · {c.domain}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Aucun partenaire.</Empty>
            )}
          </Panel>
        </aside>
      </div>
    </Page>
  );
}
