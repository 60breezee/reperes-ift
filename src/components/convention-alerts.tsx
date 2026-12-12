import Link from "next/link";
import type { ConventionAlert } from "@/lib/alerts";
import { formatDate } from "@/lib/dates";
import { Badge, Empty, Panel } from "./ui";

export function ConventionAlerts({ alerts }: { alerts: ConventionAlert[] }) {
  return (
    <Panel title="Conventions à renouveler sous 60 jours" action={<Badge tone={alerts.length ? "warn" : "ok"}>{alerts.length ? `${alerts.length} à traiter` : "Rien à signaler"}</Badge>}>
      {alerts.length ? (
        <ul className="divide-y divide-line">
          {alerts.map((a) => (
            <li key={a.communityId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div>
                <Link href={`/communautes/${a.communitySlug}`} className="font-medium hover:text-accent">
                  {a.communityName}
                </Link>
                <p className="text-[13px] text-muted">
                  Échéance le <span className="font-mono">{formatDate(a.endDate)}</span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone={a.severity === "critique" ? "err" : "warn"}>{a.daysLeft >= 0 ? `J-${a.daysLeft}` : "Expirée"}</Badge>
                {a.documentId ? (
                  <Link href={`/documents#${a.documentId}`} className="text-[13px] font-medium text-accent hover:underline">
                    Relire la convention
                  </Link>
                ) : (
                  <Link href={`/communautes/${a.communitySlug}`} className="text-[13px] font-medium text-accent hover:underline">
                    Ouvrir la fiche
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Aucune convention n&apos;arrive à échéance dans les 60 prochains jours.</Empty>
      )}
    </Panel>
  );
}
