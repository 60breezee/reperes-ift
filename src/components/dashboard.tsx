"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { useCallback, useState } from "react";
import { EASE_OUT } from "@/lib/motion";
import type { EventView } from "@/lib/views";
import { EventDrawer } from "./event-drawer";

/** Prochains rendez-vous : miniatures des affiches officielles, ouverture de la fiche en surimpression. */
export function UpcomingList({ events, today }: { events: EventView[]; today: string }) {
  const [selected, setSelected] = useState<EventView | null>(null);
  const close = useCallback(() => setSelected(null), []);

  return (
    <>
      <ul className="flex flex-1 flex-col justify-between px-2.5 pb-3">
        {events.map((e) => {
          const ongoing = e.startDate <= today && e.endDate >= today;
          const meta = [e.place, e.communities.map((c) => c.name).join(", ")].filter(Boolean).join(" · ");
          return (
            <li key={e.id} className="border-t border-[#F1F4F8] first:border-t-0">
              <button
                type="button"
                onClick={() => setSelected(e)}
                aria-haspopup="dialog"
                className="grid w-full grid-cols-[58px_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 rounded-[2px] px-2.5 py-2.5 text-left transition-colors hover:bg-[#F8F9FC] sm:grid-cols-[58px_minmax(0,1fr)_auto]"
              >
                <span className="relative row-span-2 block h-11 w-[58px] overflow-hidden rounded-[2px] border border-[#E2E8F0] bg-[#EEF2FA] sm:row-span-1">
                  <Image src={e.image.src} alt="" fill sizes="58px" className="photo object-cover [object-position:center_35%]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[10.5px] font-semibold uppercase leading-[14px] tracking-[0.02em] text-blue tabular-nums">{e.dateTag}</span>
                  <span className="mt-0.5 block text-[13.5px] font-semibold leading-[19px] text-ink sm:truncate">{e.title}</span>
                  {meta ? <span className="mt-px block truncate text-[12px] leading-[16px] text-[#64748B]">{meta}</span> : null}
                </span>
                <span
                  className={`inline-flex h-[22px] items-center gap-[5px] justify-self-start whitespace-nowrap rounded-[2px] px-[9px] text-[11px] font-semibold sm:justify-self-end ${ongoing ? "bg-blue text-white" : "bg-[#EEF2FA] text-blue"}`}
                >
                  <i aria-hidden className="size-[5px] rounded-full bg-current" />
                  {ongoing ? "Aujourd'hui" : "À venir"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <EventDrawer event={selected} onClose={close} />
    </>
  );
}

/** Barre de progression de la documentation : l'échelle s'anime une seule fois (transform uniquement). */
export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const value = Math.max(0, Math.min(100, percent));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} className="mt-2 h-[7px] overflow-hidden rounded-[2px] bg-[#E6EAF3]">
      <motion.div
        className="h-full origin-left rounded-[2px] bg-blue"
        style={{ width: `${value}%` }}
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, ease: EASE_OUT }}
      />
    </div>
  );
}
