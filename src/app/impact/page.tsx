import Link from "next/link";
import { buttonClass, Empty, Page, PageIntro, Panel, Stat, StatGrid, Status } from "@/components/ui";
import { ConfirmDeleteButton } from "@/components/confirm-delete";
import { ExtractButton, IngestionForm } from "@/components/extraction";
import { EditDocumentButton } from "@/components/forms/document-form";
import { formatDate } from "@/lib/dates";
import { computeImpact, REPORT_TYPES, type ImpactRow } from "@/lib/impact";
import { DOCUMENT_TYPE_LABELS, DOCUMENT_VISIBILITY } from "@/lib/labels";
import { documentVisibility, isAdmin } from "@/lib/access/policy";
import { getScopedData } from "@/lib/auth";
import { formatNumber, neutralCurrency } from "@/lib/text";

export const dynamic = "force-dynamic";
export const metadata = { title: "Impact & comptes rendus" };

function Breakdown({ rows, empty }: { rows: ImpactRow[]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  const byAttendees = rows.some((r) => r.attendees > 0);
  const max = Math.max(1, ...rows.map((r) => (byAttendees ? r.attendees : r.events)));
  return (
    <ul className="border-t border-line">
      {rows.map((r) => {
        const value = byAttendees ? r.attendees : r.events;
        return (
          <li key={r.id} className="border-b border-line py-3">
            <div className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 truncate">
                <Link href={r.href} className="text-[14.5px] font-semibold hover:text-blue">{r.label}</Link>
                {r.note ? <span className="ml-2 text-[12.5px] text-stone">{r.note}</span> : null}
              </span>
              <span className="shrink-0 tabular-nums text-[12px] text-ink-2">
                {r.events} événement{r.events > 1 ? "s" : ""} · {r.measured ? `${formatNumber(r.attendees)} participants` : "participants non relevés"}
              </span>
            </div>
            <div aria-hidden className="mt-2 h-[3px] bg-surface">
              <div className="h-full origin-left bg-blue" style={{ transform: `scaleX(${value / max})` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default async function ImpactPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  // Indicateurs et documents du périmètre du demandeur : un visiteur ne lit que les documents explicitement publics.
  const data = await getScopedData();
  const admin = isAdmin(data.actor);
  const manager = data.actor.role === "COMMUNITY_MANAGER";
  const account = admin || manager;
  const [events, communities, documents] = await Promise.all([data.listEvents({ sort: "date-desc" }), data.listCommunities(), data.listDocuments()]);
  const impact = computeImpact(events, communities, documents);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const communityById = new Map(communities.map((c) => [c.id, c]));
  const options = events.filter((e) => e.status !== "a-valider").map((e) => ({ id: e.id, title: e.title, startDate: e.startDate, slug: e.slug }));

  return (
    <Page>
      <PageIntro
        eyebrow="Impact & comptes rendus"
        title="Impact auprès de la jeunesse"
        lead={
          manager
            ? "Indicateurs de vos communautés, calculés à partir des fiches enregistrées : participants relevés, événements documentés par un compte rendu, notes d’impact."
            : "Indicateurs calculés uniquement à partir des fiches enregistrées : participants relevés, événements documentés par un compte rendu, notes d’impact saisies par l’équipe."
        }
        actions={
          <a href="/impact.csv" className={buttonClass.secondary}>
            Exporter le tableau
          </a>
        }
      />

      <StatGrid label="Indicateurs d'impact" className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Participants enregistrés"
          value={formatNumber(impact.attendeesTotal)}
          detail={impact.eventsWithAttendance ? `sur ${impact.eventsWithAttendance} événement${impact.eventsWithAttendance > 1 ? "s" : ""} relevé${impact.eventsWithAttendance > 1 ? "s" : ""}` : "Aucun relevé saisi"}
        />
        <Stat label="Événements documentés" value={`${impact.documentedCount} / ${impact.eventsCount}`} detail={`${impact.documentedRate} % disposent d’un compte rendu`} />
        <Stat label="Comptes rendus archivés" value={String(impact.reportsCount)} detail={impact.documentsCount ? `${impact.documentsCount} document${impact.documentsCount > 1 ? "s" : ""} au total` : "Aucun document archivé"} />
        <Stat label="Notes d’impact" value={String(impact.notes.length)} detail={impact.notes.length ? "saisies sur les fiches" : "Aucune note saisie"} />
      </StatGrid>

      <div className="mt-14 grid gap-14 lg:grid-cols-2 lg:gap-16">
        <Panel title="Par communauté">
          <Breakdown rows={impact.byCommunity} empty="Aucun événement n’est rattaché à une communauté." />
        </Panel>
        <Panel title="Par discipline">
          <Breakdown rows={impact.byCategory} empty="Aucun événement enregistré." />
        </Panel>
      </div>

      <Panel title="Participants et comptes rendus par événement" className="mt-14">
        {impact.events.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[14px]">
              <thead className="border-b border-line tabular-nums text-[10.5px] uppercase tracking-[0.08em] text-stone">
                <tr>
                  <th className="py-2.5 pr-4 font-normal">Date</th>
                  <th className="py-2.5 pr-4 font-normal">Événement</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Participants</th>
                  <th className="py-2.5 font-normal">Compte rendu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {impact.events.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap py-3 pr-4 tabular-nums text-[12px] text-ink-2">{formatDate(e.startDate)}</td>
                    <td className="py-3 pr-4"><Link href={`/evenements/${e.slug}`} className="font-semibold hover:text-blue">{e.title}</Link></td>
                    <td className="py-3 pr-4 text-right tabular-nums">{e.attendees === null ? <span className="text-stone">Non relevé</span> : formatNumber(e.attendees)}</td>
                    <td className="py-3">{e.documented ? <Status tone="ok">Documenté</Status> : <Status tone="neutral">À documenter</Status>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Aucun événement enregistré.</Empty>
        )}
      </Panel>

      <Panel title="Notes d’impact jeunesse" className="mt-14">
        {impact.notes.length ? (
          <ul className="border-t border-line">
            {impact.notes.map((n) => (
              <li key={n.id} className="border-b border-line py-4">
                <Link href={`/evenements/${n.slug}`} className="text-[15px] font-semibold hover:text-blue">{n.title}</Link>
                <p className="mt-1 max-w-[72ch] text-[14.5px] leading-[23px] text-ink-2">{n.impactNote}</p>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Aucune note d’impact n’est saisie. Ajoutez-la depuis la fiche d’un événement (bouton « Modifier »).</Empty>
        )}
      </Panel>

      <div className="mt-16 grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
        <section id="depot" aria-labelledby="depot-titre" className="scroll-mt-28 min-w-0">
          <h2 id="depot-titre" className="pb-2 text-[20px] font-bold leading-[28px] tracking-[-0.01em]">Déposer un compte rendu</h2>
          <p className="mb-5 max-w-[62ch] text-[14.5px] leading-[23px] text-ink-2">
            {manager
              ? "Déposez le compte rendu d’un événement de vos communautés (PDF, Word ou texte) : il est analysé, archivé et rattaché à l’événement choisi."
              : "Déposez le fichier (PDF, Word ou texte) ou collez son texte : il est analysé, archivé et rattaché à l’événement choisi. Sans événement, une fiche « À valider » peut être créée."}
          </p>
          <IngestionForm events={options} autoFocus={params.depot === "1"} />
        </section>
        <Panel title={`Comptes rendus et documents · ${documents.length}`}>
          {documents.length ? (
            <ol className="border-t border-line">
              {documents.map((d) => {
                const event = d.eventId ? eventById.get(d.eventId) : undefined;
                const community = d.communityId ? communityById.get(d.communityId) : undefined;
                return (
                  <li key={d.id} id={d.id} className="scroll-mt-28 border-b border-line py-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="mono-label">{formatDate(d.date)}</p>
                      <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        {account ? <Status tone={DOCUMENT_VISIBILITY[documentVisibility(d)].tone}>{DOCUMENT_VISIBILITY[documentVisibility(d)].label}</Status> : null}
                        <Status tone={REPORT_TYPES.includes(d.type) ? "ok" : "neutral"}>{DOCUMENT_TYPE_LABELS[d.type]}</Status>
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-[17px] font-bold leading-[25px]">{d.title}</h3>
                    {event || community ? (
                      <p className="mt-1 text-[13.5px] text-stone">
                        {event ? <Link href={`/evenements/${event.slug}`} className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-blue">{event.title}</Link> : null}
                        {event && community ? " · " : null}
                        {community ? <Link href={`/communautes/${community.slug}`} className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-blue">{community.name}</Link> : null}
                      </p>
                    ) : null}
                    <details className="mt-3">
                      <summary className="cursor-pointer text-[13.5px] text-ink-2">Lire le texte</summary>
                      <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-card bg-surface p-4 font-sans text-[13.5px] leading-[21px] text-ink-2">{neutralCurrency(d.rawText)}</pre>
                    </details>
                    {admin && !d.extractedData ? <div className="mt-3"><ExtractButton documentId={d.id} /></div> : null}
                    <div className="mt-3 flex flex-wrap items-center gap-5">
                      <EditDocumentButton document={d} events={options} />
                      <ConfirmDeleteButton
                        url={`/api/documents/${encodeURIComponent(d.id)}`}
                        name={d.title}
                        consequence="Le document et son texte seront retirés des archives. L'événement rattaché est conservé."
                        variant="link"
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <Empty>{account ? "Aucun compte rendu n’est archivé pour le moment." : "Aucun document public n’est diffusé pour le moment."}</Empty>
          )}
        </Panel>
      </div>
    </Page>
  );
}
