import Link from "next/link";
import type { ConventionAlert } from "@/lib/alerts";
import { formatDate } from "@/lib/dates";
import type { Community } from "@/lib/types";
import { CONVENTION_SHORT } from "@/lib/views";
import { RevealGrid, RevealItem } from "./reveal";
import { Status } from "./ui";

/** Grille à filets 3 × 2 des communautés partenaires. */
export function CommunitiesGrid({ communities, eventCounts }: { communities: Community[]; eventCounts: Record<string, number> }) {
  return (
    <RevealGrid as="ul" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {communities.map((c, i) => {
        const conv = CONVENTION_SHORT[c.conventionStatus];
        return (
          <RevealItem as="li" key={c.id} className="min-w-0">
            <Link href={`/communautes/${c.slug}`} className="group flex h-full flex-col border border-line bg-white px-6 py-6 transition-colors hover:border-ink/40">
              <p className="mono-label">N° {String(i + 1).padStart(2, "0")} · {c.domain}</p>
              <h3 className="mt-2 text-[19px] font-bold leading-[27px] transition-colors group-hover:text-blue">{c.name}</h3>
              <p className="mb-5 mt-1.5 text-[13.5px] text-stone">Référent : {c.contactName}, {c.contactRole.toLowerCase()}</p>
              <div className="mt-auto flex items-end gap-6 border-t border-line pt-4 text-[13px] text-ink-2">
                <span>
                  <b className="block text-[22px] font-bold leading-none text-blue">{eventCounts[c.id] ?? c.eventsCount}</b>
                  événements co-organisés
                </span>
                <span className="pb-0.5">
                  <Status tone={conv.tone}>{conv.label}</Status>
                  {c.conventionEndDate ? <span className="block">jusqu&apos;au {formatDate(c.conventionEndDate)}</span> : <span className="block">convention</span>}
                </span>
              </div>
            </Link>
          </RevealItem>
        );
      })}
    </RevealGrid>
  );
}

/** Veille des conventions : échéances sous 60 jours, au format registre. */
export function ConventionWatch({ alerts }: { alerts: ConventionAlert[] }) {
  if (!alerts.length) {
    return <p className="border border-line bg-white px-6 py-5 text-[14px] text-stone">Aucune convention n&apos;arrive à échéance dans les 60 prochains jours.</p>;
  }
  return (
    <div className="border border-line bg-white px-6">
      <p className="flex items-center gap-2 pt-5 font-mono text-[11.5px] uppercase tracking-[0.08em] text-warn">
        <span aria-hidden className="size-1.5 rounded-full bg-warn" />
        Veille · {alerts.length} convention{alerts.length > 1 ? "s" : ""} à renouveler sous 60 jours
      </p>
      <ul>
        {alerts.map((a) => (
          <li key={a.communityId} className="flex flex-col gap-1 border-b border-line py-3.5 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-6">
            <span className="w-[120px] shrink-0 font-mono text-[12px] text-ink-2">J − {a.daysLeft}</span>
            <Link href={`/communautes/${a.communitySlug}`} className="min-w-0 flex-1 text-[15.5px] font-semibold leading-[24px] hover:text-blue">
              {a.communityName}
            </Link>
            <span className="text-[13.5px] text-stone">échéance le {formatDate(a.endDate)}</span>
            <Status tone={a.severity === "critique" ? "err" : "warn"}>{a.severity === "critique" ? "Urgent" : "À anticiper"}</Status>
          </li>
        ))}
      </ul>
    </div>
  );
}
