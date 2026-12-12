import Link from "next/link";
import { ConventionAlerts } from "@/components/convention-alerts";
import { Badge, PageHeader, Panel } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { CONVENTION_STATUS, PARTNERSHIP_STATUS } from "@/lib/labels";
import { getRepository } from "@/lib/repository";
import { formatNumber } from "@/lib/text";

export const dynamic = "force-dynamic";
export const metadata = { title: "Communautés" };

export default async function CommunitiesPage() {
  const repo = await getRepository();
  const [communities, alerts] = await Promise.all([repo.listCommunities(), repo.getConventionAlerts()]);
  const alertIds = new Map(alerts.map((a) => [a.communityId, a]));
  return (
    <>
      <PageHeader title="Communautés" description="Annuaire des communautés partenaires de l'IFT et suivi de leurs conventions." />
      <div className="mb-6">
        <ConventionAlerts alerts={alerts} />
      </div>
      <Panel>
        <ul className="grid divide-line md:grid-cols-2 md:[&>li:nth-child(even)]:border-l [&>li]:border-b [&>li]:border-line">
          {communities.map((c) => {
            const alert = alertIds.get(c.id);
            return (
              <li key={c.id} className="flex flex-col gap-2 px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link href={`/communautes/${c.slug}`} className="font-medium hover:text-accent">
                      {c.name}
                    </Link>
                    <p className="text-[13px] text-muted">
                      {c.domain} · {c.eventsCount} événement{c.eventsCount > 1 ? "s" : ""}
                      {c.memberCount ? ` · ${formatNumber(c.memberCount)} membres` : ""}
                    </p>
                  </div>
                  <Badge tone={PARTNERSHIP_STATUS[c.partnershipStatus].tone}>{PARTNERSHIP_STATUS[c.partnershipStatus].label}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-fg-2">
                  <Badge tone={CONVENTION_STATUS[c.conventionStatus].tone}>{CONVENTION_STATUS[c.conventionStatus].label}</Badge>
                  {c.conventionEndDate ? <span>jusqu&apos;au {formatDate(c.conventionEndDate)}</span> : null}
                  {alert ? <Badge tone={alert.severity === "critique" ? "err" : "warn"}>J-{alert.daysLeft}</Badge> : null}
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>
    </>
  );
}
