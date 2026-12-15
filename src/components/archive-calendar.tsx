"use client";

import type { EventView } from "@/lib/views";

const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", timeZone: "UTC" });

function daysOf(e: EventView): string[] {
  const out: string[] = [];
  const end = new Date(`${e.endDate}T00:00:00Z`);
  for (let d = new Date(`${e.startDate}T00:00:00Z`); d <= end && out.length < 62; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}

/** Calendrier mensuel à filets (grille sur grand écran, agenda sur mobile). */
export function ArchiveCalendar({ events, today, onOpen }: { events: EventView[]; today: string; onOpen: (e: EventView) => void }) {
  const byDay = new Map<string, EventView[]>();
  for (const e of events) for (const day of daysOf(e)) byDay.set(day, [...(byDay.get(day) ?? []), e]);
  const months = [...new Set([...byDay.keys()].map((d) => d.slice(0, 7)))].sort();

  return (
    <div className="flex flex-col gap-12">
      {months.map((month) => {
        const first = new Date(`${month}-01T00:00:00Z`);
        const offset = (first.getUTCDay() + 6) % 7;
        const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
        const cells = Array.from({ length: Math.ceil((offset + daysInMonth) / 7) * 7 }, (_, i) => i - offset + 1);
        const monthDays = [...byDay.keys()].filter((d) => d.startsWith(month)).sort();
        return (
          <section key={month} aria-label={monthFmt.format(first)}>
            <h3 className="mb-4 text-[20px] font-bold leading-[28px] first-letter:uppercase">{monthFmt.format(first)}</h3>
            <div className="hidden grid-cols-7 border-l border-t border-line md:grid">
              {WEEKDAYS.map((w) => (
                <div key={w} className="border-b border-r border-line px-2.5 py-1.5 tabular-nums text-[10.5px] uppercase tracking-[0.08em] text-stone">{w}</div>
              ))}
              {cells.map((day, i) => {
                const iso = day >= 1 && day <= daysInMonth ? `${month}-${String(day).padStart(2, "0")}` : null;
                const list = iso ? byDay.get(iso) ?? [] : [];
                return (
                  <div key={i} className={`min-h-[96px] min-w-0 border-b border-r border-line p-2 ${iso ? "" : "bg-surface/50"}`}>
                    {iso ? <span className={`tabular-nums text-[11px] ${iso === today ? "text-blue" : "text-stone"}`}>{day}</span> : null}
                    <div className="mt-1 flex flex-col gap-1">
                      {list.map((e) => (
                        <button key={e.id} type="button" onClick={() => onOpen(e)} className="truncate text-left font-sans text-[15px] leading-[18px] transition-colors hover:text-blue" title={e.title}>
                          {e.title}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <ol className="border-t border-line md:hidden">
              {monthDays.map((iso) => (
                <li key={iso} className="flex gap-4 border-b border-line py-3">
                  <span className={`w-16 shrink-0 tabular-nums text-[11px] uppercase leading-[22px] tracking-[0.06em] ${iso === today ? "text-blue" : "text-stone"}`}>{dayFmt.format(new Date(`${iso}T00:00:00Z`))}</span>
                  <span className="flex min-w-0 flex-col gap-1">
                    {(byDay.get(iso) ?? []).map((e) => (
                      <button key={e.id} type="button" onClick={() => onOpen(e)} className="text-left font-sans text-[16px] font-semibold leading-[22px] hover:text-blue">{e.title}</button>
                    ))}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
