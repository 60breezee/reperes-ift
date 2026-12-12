import Link from "next/link";
import { EVENT_STATUS } from "@/lib/labels";
import type { Event } from "@/lib/types";
import { Empty } from "./ui";

const WEEKDAYS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
const monthFormatter = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

function daysOf(e: Event): string[] {
  const out: string[] = [];
  const end = new Date(`${e.endDate}T00:00:00Z`);
  for (let d = new Date(`${e.startDate}T00:00:00Z`); d <= end && out.length < 62; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** Vue calendrier mensuelle des événements filtrés. */
export function EventCalendar({ events }: { events: Event[] }) {
  if (!events.length) return <Empty>Aucun événement pour ces filtres.</Empty>;
  const byDay = new Map<string, Event[]>();
  for (const e of events) for (const day of daysOf(e)) byDay.set(day, [...(byDay.get(day) ?? []), e]);
  const months = [...new Set([...byDay.keys()].map((d) => d.slice(0, 7)))].sort();

  return (
    <div className="flex flex-col gap-8 p-5">
      {months.map((month) => {
        const first = new Date(`${month}-01T00:00:00Z`);
        const offset = (first.getUTCDay() + 6) % 7;
        const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
        const cells = Array.from({ length: Math.ceil((offset + daysInMonth) / 7) * 7 }, (_, i) => i - offset + 1);
        return (
          <section key={month} aria-label={monthFormatter.format(first)}>
            <h3 className="mb-3 font-serif text-lg first-letter:uppercase">{monthFormatter.format(first)}</h3>
            <div className="grid grid-cols-7 overflow-hidden rounded-panel border border-line text-[13px]">
              {WEEKDAYS.map((w) => (
                <div key={w} className="border-b border-line bg-surface-2 px-2 py-1.5 text-fg-2">
                  {w}
                </div>
              ))}
              {cells.map((day, i) => {
                const iso = `${month}-${String(day).padStart(2, "0")}`;
                const list = day >= 1 && day <= daysInMonth ? (byDay.get(iso) ?? []) : [];
                return (
                  <div key={i} className={`min-h-20 border-line p-1.5 ${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${day < 1 || day > daysInMonth ? "bg-bg" : ""}`}>
                    {day >= 1 && day <= daysInMonth ? <span className="font-mono text-xs text-muted">{day}</span> : null}
                    <ul className="mt-1 flex flex-col gap-1">
                      {list.slice(0, 3).map((e) => (
                        <li key={e.id}>
                          <Link
                            href={`/evenements/${e.slug}`}
                            title={`${e.title} — ${EVENT_STATUS[e.status].label}`}
                            className="block truncate rounded bg-accent-soft px-1.5 py-0.5 text-xs text-accent hover:bg-accent hover:text-white"
                          >
                            {e.title}
                          </Link>
                        </li>
                      ))}
                      {list.length > 3 ? <li className="text-xs text-muted">+{list.length - 3}</li> : null}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
