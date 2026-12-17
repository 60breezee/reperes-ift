import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { AttendanceImport } from "@/components/attendance";
import { AddToCalendarLink, ShareWhatsAppLink, shareText } from "@/components/calendar-links";
import { ConfirmDeleteButton } from "@/components/confirm-delete";
import { CONTACT } from "@/lib/brand";
import { Restricted } from "@/components/restricted";
import { PUBLIC_EVENT_STATUSES } from "@/lib/access/policy";
import { PUBLIC_ACTOR } from "@/lib/access/roles";
import { getScopedData, recordPageDenial } from "@/lib/auth";
import { attendanceBreakdown } from "@/lib/participants";
import { ExportNotionButton } from "@/components/export-notion-button";
import { EditEventButton } from "@/components/forms/event-form";
import { GenerateReportButton } from "@/components/report-generator";
import { ReportView } from "@/components/report-view";
import { Eyebrow, Meta, Page, Panel, Status, buttonClass } from "@/components/ui";
import { formatDateRange, todayIso } from "@/lib/dates";
import { DOCUMENT_TYPE_LABELS, OFFICIAL_SPACES } from "@/lib/labels";
import { originFromHeaders } from "@/lib/site";
import { formatNumber } from "@/lib/text";
import { eventVisual, toEventView } from "@/lib/views";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Les métadonnées (titre, aperçu de partage) n'exposent que la fiche publique.
  const found = await (await getScopedData(PUBLIC_ACTOR)).findEvent(decodeURIComponent(slug));
  if (found.status !== "ok") return { title: "Événement introuvable" };
  const event = found.value;
  const image = eventVisual(event);
  const description = event.summary || undefined;
  return {
    title: event.title,
    description,
    openGraph: { title: event.title, description, images: [{ url: image.src, alt: image.alt }] },
    twitter: { card: "summary_large_image", title: event.title, description, images: [image.src] },
  };
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getScopedData();
  const found = await data.findEvent(decodeURIComponent(slug));
  if (found.status === "not_found") notFound();
  if (found.status === "forbidden") {
    await recordPageDenial(data.actor, { action: "event.read", resourceType: "event", resourceId: decodeURIComponent(slug) });
    return (
      <Restricted
        actor={data.actor}
        eyebrow="Événements"
        title="Événement hors de votre périmètre"
        lead="Votre compte donne accès aux seuls événements rattachés aux communautés dont vous êtes responsable."
        path={`/evenements/${slug}`}
        exit={{ href: "/evenements", label: "Vos événements" }}
      />
    );
  }
  const event = found.value;
  const admin = found.access === "full";
  // Fiche de travail (bilan, notes, dépôt) : administration et responsable de la communauté.
  const internal = found.access !== "public";
  const [communities, documents] = await Promise.all([data.listCommunities(), data.listDocuments()]);
  const v = toEventView(event, communities, documents);
  const partners = communities.filter((c) => event.communityIds.includes(c.id));
  // La liste nominative n'est transmise qu'à l'administration ; les autres rôles ne reçoivent que l'effectif.
  const list = admin ? (event.participants ?? []) : [];
  const listCount = admin ? list.length : (event.participantsCount ?? 0);
  const breakdown = attendanceBreakdown(list);
  const published = PUBLIC_EVENT_STATUSES.includes(event.status);
  const upcoming = event.endDate >= todayIso() && event.status !== "annule";
  const atInstitute = event.space === "ift" || OFFICIAL_SPACES.includes(event.space);
  const hasPractical = atInstitute || Boolean(v.practicalInfo || (v.infoUrl && !upcoming));
  const requestHeaders = await headers();
  const share = shareText({
    title: event.title,
    date: formatDateRange(event.startDate, event.endDate),
    time: v.timeLabel,
    place: v.place,
    url: `${originFromHeaders((name) => requestHeaders.get(name))}/evenements/${encodeURIComponent(event.slug)}`,
  });
  const participants =
    v.actual !== null ? (v.expected !== null ? `${formatNumber(v.actual)} sur ${formatNumber(v.expected)}` : formatNumber(v.actual)) : v.expected !== null ? `${formatNumber(v.expected)} attendus` : null;

  return (
    <Page>
      <Link href="/evenements" className="mt-6 inline-flex items-center gap-2 text-[13.5px] text-stone hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" strokeWidth={1.4} /> Événements
      </Link>
      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:gap-14">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <Eyebrow>{v.categoryLabel}</Eyebrow>
            <Status tone={v.archive.tone}>{v.archive.label}</Status>
          </div>
          <h1 className="mt-3 text-balance text-[32px] font-bold leading-[40px] tracking-[-0.02em] md:text-[44px] md:leading-[54px]">{v.title}</h1>
          {event.summary ? <p className="mt-5 max-w-[620px] text-[16px] leading-[26px] text-ink-2">{event.summary}</p> : null}
          {event.status === "a-valider" ? (
            <p className="mt-6 border-l-2 border-warn pl-4 text-[14px] leading-[22px] text-warn">
              Fiche à valider : elle attend la relecture de l&apos;équipe de l&apos;IFT avant publication.
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            {v.infoUrl && upcoming ? (
              <a href={v.infoUrl} target="_blank" rel="noopener noreferrer" className={buttonClass.primary}>
                S&apos;informer ou s&apos;inscrire <ArrowUpRight aria-hidden className="size-4" strokeWidth={1.8} />
              </a>
            ) : null}
            <AddToCalendarLink slug={event.slug} />
            {published ? <ShareWhatsAppLink text={share} /> : null}
          </div>
          {internal ? (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <EditEventButton event={v} communities={communities.map((c) => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name, "fr"))} today={todayIso()} />
              <ExportNotionButton eventId={event.id} />
              <ConfirmDeleteButton
                url={`/api/events/${encodeURIComponent(event.id)}`}
                name={event.title}
                consequence="La fiche et son bilan seront supprimés de Repères. Les documents liés restent archivés, sans rattachement. La page Notion éventuelle n'est pas modifiée."
                redirectTo="/evenements"
              />
            </div>
          ) : null}
        </div>
        {v.poster ? (
          // Affiche envoyée par l'équipe : montrée en entier, à ses proportions, et ouvrable en grand.
          <a href={v.poster.src} target="_blank" rel="noopener noreferrer" aria-label="Ouvrir l'affiche en grand" className="block self-start overflow-hidden rounded-card border border-line bg-surface">
            <Image src={v.poster.src} alt={v.image.alt} width={v.poster.width} height={v.poster.height} priority sizes="(min-width: 1024px) 460px, 100vw" className="mx-auto h-auto max-h-[680px] w-auto max-w-full" />
          </a>
        ) : (
          <div className="relative aspect-[3/2] overflow-hidden rounded-card border border-line">
            <Image src={v.image.src} alt={v.image.alt} fill priority sizes="(min-width: 1024px) 460px, 100vw" className="photo object-cover" />
          </div>
        )}
      </div>

      <div className="mt-10 grid grid-cols-2 border-t border-line md:grid-cols-4">
        <Meta label="Date">{formatDateRange(event.startDate, event.endDate)}</Meta>
        {v.timeLabel ? <Meta label="Horaire">{v.timeLabel}</Meta> : null}
        {v.place ? <Meta label="Lieu">{v.place}</Meta> : null}
        {participants ? <Meta label="Participants">{participants}</Meta> : null}
      </div>

      <div className={`mt-14 grid gap-14 ${partners.length ? "lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16" : "max-w-[860px]"}`}>
        <div className="flex min-w-0 flex-col gap-12">
          {hasPractical ? (
            <Panel title="Informations pratiques">
              <div className="flex max-w-[68ch] flex-col gap-4 text-[15px] leading-[25px] text-ink-2">
                {atInstitute ? (
                  <p>
                    <strong className="text-ink">Institut Français du Togo</strong>
                    {v.place && v.place !== "Institut Français du Togo" ? ` · ${v.place}` : ""}
                    <br />
                    {CONTACT.address}
                  </p>
                ) : null}
                {v.practicalInfo ? <p className="whitespace-pre-line">{v.practicalInfo}</p> : null}
                {v.infoUrl && !upcoming ? (
                  <p>
                    <a href={v.infoUrl} target="_blank" rel="noopener noreferrer" className={buttonClass.link}>
                      Page d&apos;information de l&apos;événement <ArrowUpRight aria-hidden className="size-4" strokeWidth={1.8} />
                    </a>
                  </p>
                ) : null}
              </div>
            </Panel>
          ) : null}
          {v.speakers.length ? (
            <Panel title="Intervenants">
              <ul className="max-w-[680px] border-t border-line">
                {v.speakers.map((p, i) => (
                  <li key={`${p.name}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-3">
                    <div className="min-w-0">
                      <p className="text-[16px] font-semibold leading-[24px]">{p.name}</p>
                      {p.role ? <p className="text-[13.5px] leading-[21px] text-ink-2">{p.role}</p> : null}
                    </div>
                    {internal ? <Status tone={p.consent ? "ok" : "warn"}>{p.consent ? "Publié" : "Non publié · accord à recueillir"}</Status> : null}
                  </li>
                ))}
              </ul>
              {internal ? (
                <p className="mt-3 max-w-[68ch] text-[12.5px] leading-[19px] text-stone">
                  Seuls les intervenants ayant donné leur accord explicite figurent sur la page publique.
                </p>
              ) : null}
            </Panel>
          ) : null}
          {event.impactNote ? (
            <Panel title="Impact jeunesse">
              <p className="max-w-[68ch] border-l-2 border-blue pl-4 text-[15px] leading-[25px] text-ink-2">{event.impactNote}</p>
            </Panel>
          ) : null}
          {internal ? (
            <Panel title="Participants">
              {listCount ? (
                <div className="flex flex-col gap-4">
                  <p className="text-[15px] leading-[25px] text-ink-2">
                    Feuille de présence : <strong className="text-ink">{formatNumber(listCount)} participants</strong>.
                  </p>
                  <ul className="max-w-[520px] border-t border-line empty:hidden">
                    {breakdown.slice(0, 12).map((b) => (
                      <li key={b.label} className="flex items-baseline justify-between gap-4 border-b border-line py-2 text-[14px]">
                        <span className="min-w-0 truncate">{b.label}</span>
                        <span className="shrink-0 tabular-nums text-[12px] text-ink-2">{b.count}</span>
                      </li>
                    ))}
                  </ul>
                  {admin ? (
                    <details>
                      <summary className="cursor-pointer text-[13.5px] text-ink-2">Liste nominative (visible par l&apos;administrateur seulement)</summary>
                      <ol className="mt-2 max-h-72 list-decimal overflow-auto pl-6 text-[13.5px] leading-[22px] text-ink-2">
                        {list.map((p, i) => (
                          <li key={i}>{p.name}{p.organisation ? ` · ${p.organisation}` : ""}{p.community ? ` · ${p.community}` : ""}</li>
                        ))}
                      </ol>
                    </details>
                  ) : null}
                </div>
              ) : (
                <p className="max-w-[68ch] text-[15px] leading-[25px] text-ink-2">
                  {typeof event.actualAttendees === "number" ? `${formatNumber(event.actualAttendees)} participants relevés, sans feuille de présence importée.` : "Aucune feuille de présence n'est importée pour cet événement."}
                </p>
              )}
              <div className="mt-6">
                <AttendanceImport eventId={event.id} hasList={listCount > 0} />
              </div>
            </Panel>
          ) : null}
          {internal ? (
            <Panel title="Bilan">
              {event.report ? (
                <ReportView report={event.report} />
              ) : (
                <p className="max-w-[68ch] text-[15px] leading-[25px] text-ink-2">Aucun bilan n&apos;a encore été rédigé pour cet événement. Il est établi à partir de la fiche, des participants et des documents liés.</p>
              )}
              <div className="mt-6">
                <GenerateReportButton eventId={event.id} hasReport={Boolean(event.report)} />
              </div>
            </Panel>
          ) : null}
          {internal && event.notes ? (
            <Panel title="Notes de l'équipe">
              <p className="max-w-[68ch] text-[15px] leading-[25px] text-ink-2">{event.notes}</p>
            </Panel>
          ) : null}
          {v.documents.length ? (
            <Panel title="Documents liés">
              <ul className="border-t border-line">
                {v.documents.map((d) => (
                  <li key={d.id} className="flex items-baseline justify-between gap-3 border-b border-line py-3">
                    <Link href={`/impact#${d.id}`} className="min-w-0 font-sans text-[16px] font-semibold leading-[24px] hover:text-blue">{d.title}</Link>
                    <Status>{DOCUMENT_TYPE_LABELS[d.type]}</Status>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
        {partners.length ? (
          <div className="min-w-0">
            <Panel title="Organisé avec">
              <ul className="border-t border-line">
                {partners.map((c) => (
                  <li key={c.id} className="border-b border-line py-3">
                    <Link href={`/communautes/${c.slug}`} className="font-sans text-[18px] font-semibold leading-[26px] hover:text-blue">{c.name}</Link>
                    <p className="text-[13px] text-stone">{c.domain}</p>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        ) : null}
      </div>
    </Page>
  );
}
