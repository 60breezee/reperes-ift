import Link from "next/link";
import { formatShortDate } from "@/lib/dates";
import { CATEGORY_LABELS, EVENT_STATUS, SPACES } from "@/lib/labels";
import { formatNumber } from "@/lib/text";
import type { Event } from "@/lib/types";
import { Badge, Empty } from "./ui";

export function EventTable({ events, empty }: { events: Event[]; empty?: string }) {
  if (!events.length) return <Empty>{empty ?? "Aucun événement."}</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-left">
        <thead className="bg-surface-2 text-[13px] text-fg-2">
          <tr>
            <th scope="col" className="px-5 py-2.5 font-medium">Réf.</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Événement</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Date</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Espace</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">Participants</th>
            <th scope="col" className="px-5 py-2.5 font-medium">Statut</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {events.map((e) => (
            <tr key={e.id} className="transition-colors duration-150 hover:bg-surface-2/60">
              <td className="px-5 py-3 font-mono text-[13px] whitespace-nowrap text-muted">{e.id}</td>
              <td className="px-3 py-3">
                <Link href={`/evenements/${e.slug}`} className="font-medium hover:text-accent">
                  {e.title}
                </Link>
                <span className="block text-[13px] text-muted">{CATEGORY_LABELS[e.category]}</span>
              </td>
              <td className="px-3 py-3 font-mono text-[13px] whitespace-nowrap text-fg-2">{formatShortDate(e.startDate)} {e.startDate.slice(0, 4)}</td>
              <td className="px-3 py-3 text-[13px] text-fg-2">{SPACES[e.space].label}</td>
              <td className="px-3 py-3 text-right font-mono text-[13px] tabular-nums">
                {e.actualAttendees !== null ? formatNumber(e.actualAttendees) : <span className="text-muted">{formatNumber(e.expectedAttendees)} att.</span>}
              </td>
              <td className="px-5 py-3">
                <Badge tone={EVENT_STATUS[e.status].tone}>{EVENT_STATUS[e.status].label}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
