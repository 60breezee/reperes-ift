import Link from "next/link";
import { ConventionAlerts } from "@/components/convention-alerts";
import { EventTable } from "@/components/event-table";
import { Badge, PageHeader, Panel, buttonClass } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { formatDate, todayIso } from "@/lib/dates";
import { getRepository } from "@/lib/repository";
import { formatNumber } from "@/lib/text";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const repo = await getRepository();
  const today = todayIso();
  const [stats, alerts, upcoming, toValidate, missingReports] = await Promise.all([
    repo.getStats(today),
    repo.getConventionAlerts({ today }),
    repo.listEvents({ from: today, sort: "date-asc", limit: 6 }),
    repo.listEvents({ status: "a-valider" }),
    repo.listEvents({ status: "termine", hasReport: false, limit: 5 }),
  ]);
  const kpis = [
    { label: "Événements archivés", value: stats.eventsArchived, note: `${stats.eventsUpcoming} à venir` },
    { label: "Participants cumulés", value: stats.attendeesTotal, note: "événements archivés" },
    { label: "Communautés actives", value: stats.communitiesActive, note: "partenariats en cours" },
    { label: "Conventions signées", value: stats.conventionsSigned, note: `${stats.conventionAlerts} à renouveler sous 60 jours` },
  ];

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        description={`${formatDate(today)} · ${BRAND.tagline}`}
        actions={
          <>
            <Link href="/documents#depot" className={buttonClass.secondary}>
              Déposer un document
            </Link>
            <Link href="/recherche" className={buttonClass.primary}>
              Interroger les archives
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 rounded-panel border border-line bg-surface lg:grid-cols-4">
        {kpis.map((k, i) => (
          <div key={k.label} className={`px-5 py-4 ${i % 2 ? "border-l border-line" : ""} ${i > 1 ? "border-t border-line lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""}`}>
            <p className="text-[13px] text-fg-2">{k.label}</p>
            <p className="mt-1 font-serif text-[34px] leading-[42px] tracking-[-0.02em] tabular-nums">{formatNumber(k.value)}</p>
            <p className="text-xs text-muted">{k.note}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_400px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Prochains événements" action={<Link href="/evenements?vue=calendrier" className="text-[13px] font-medium text-accent hover:underline">Calendrier</Link>}>
            <EventTable events={upcoming} empty="Aucun événement à venir. Déposez un programme ou importez-le depuis Notion." />
          </Panel>
          <Panel title="Bilans à rédiger" action={<Badge tone={missingReports.length ? "warn" : "ok"}>{stats.reportsMissing} sans bilan</Badge>}>
            <EventTable events={missingReports} empty="Tous les événements archivés ont un bilan." />
          </Panel>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <ConventionAlerts alerts={alerts} />
          <Panel title="Fiches à valider" action={<Badge tone={toValidate.length ? "warn" : "neutral"}>{toValidate.length}</Badge>}>
            {toValidate.length ? (
              <ul className="divide-y divide-line">
                {toValidate.map((e) => (
                  <li key={e.id} className="px-5 py-3">
                    <Link href={`/evenements/${e.slug}`} className="font-medium hover:text-accent">
                      {e.title}
                    </Link>
                    <p className="font-mono text-[13px] text-muted">{e.id}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-muted">Les fiches créées depuis un document déposé apparaissent ici avant publication.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
