import { ConventionsBoard } from "@/components/conventions-board";
import { Page, PageIntro } from "@/components/ui";
import { CONVENTION_ALERT_WINDOW_DAYS } from "@/lib/alerts";
import { todayIso } from "@/lib/dates";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "Conventions" };

export default async function ConventionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const repo = await getRepository();
  const [conventions, communities, alerts] = await Promise.all([repo.listConventions(), repo.listCommunities(), repo.getConventionAlerts()]);
  const options = communities.map((c) => ({ id: c.id, name: c.name, slug: c.slug })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return (
    <Page>
      <PageIntro
        eyebrow={`Conventions · ${conventions.length} suivie${conventions.length > 1 ? "s" : ""}`}
        title="Suivi des conventions signées"
        lead={`Conventions passées avec les communautés partenaires : statut, signature, échéance. Les échéances à moins de ${CONVENTION_ALERT_WINDOW_DAYS} jours sont signalées.`}
      />
      {alerts.length ? (
        <p className="mb-8 border-l-2 border-warn pl-4 text-[14.5px] leading-[23px] text-warn">
          {alerts.length} convention{alerts.length > 1 ? "s arrivent" : " arrive"} à échéance dans les {CONVENTION_ALERT_WINDOW_DAYS} prochains jours.
        </p>
      ) : null}
      <ConventionsBoard conventions={conventions} communities={options} today={todayIso()} openNew={params.nouvelle === "1"} />
    </Page>
  );
}
