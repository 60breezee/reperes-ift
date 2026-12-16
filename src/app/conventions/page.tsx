import { ConventionsBoard } from "@/components/conventions-board";
import { Restricted } from "@/components/restricted";
import { Page, PageIntro } from "@/components/ui";
import { CONVENTION_ALERT_WINDOW_DAYS } from "@/lib/alerts";
import { audit, authorizePage, getScopedData } from "@/lib/auth";
import { todayIso } from "@/lib/dates";

export const dynamic = "force-dynamic";
export const metadata = { title: "Conventions", robots: { index: false, follow: false } };

/** Conventions : rubrique strictement réservée à ADMIN_IFT ; chaque consultation est consignée. */
export default async function ConventionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const target = { action: "convention.list", resourceType: "convention" };
  const { actor, granted } = await authorizePage("conventions:read", target);
  if (!granted) {
    return (
      <Restricted
        actor={actor}
        eyebrow="Conventions"
        title="Conventions"
        lead="Le suivi des conventions signées avec les communautés partenaires est confidentiel : il est réservé à l'administration de l'Institut Français du Togo."
        path="/conventions"
      />
    );
  }
  const params = await searchParams;
  const data = await getScopedData(actor);
  const [conventions, communities, alerts] = await Promise.all([data.listConventions(), data.listCommunities(), data.getConventionAlerts()]);
  await audit(actor, { ...target, detail: { total: conventions.length, via: "page" } });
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
