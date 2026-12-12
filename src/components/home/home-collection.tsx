"use client";

import Image from "next/image";
import { ArrowRight, MapPin } from "lucide-react";
import { useState } from "react";
import { CONTACT } from "@/lib/brand";
import { SPACES } from "@/lib/labels";
import type { IftSpace } from "@/lib/types";
import type { EventView } from "@/lib/views";
import { ArchiveExplorer, EMPTY_FILTERS, type ArchiveFilters } from "../archive-explorer";
import { RevealGrid, RevealItem } from "../reveal";
import { Band, SectionHead } from "../ui";
import { Hero, type VenueSlide } from "./hero";

function scrollToAgenda() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("agenda")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

/** Hero + agenda mensuel + espaces : le clic sur un espace filtre l'agenda. */
export function HomeCollection({ venues, events, today }: { venues: VenueSlide[]; events: EventView[]; today: string }) {
  const [filters, setFilters] = useState<ArchiveFilters>({ ...EMPTY_FILTERS, month: today.slice(0, 7) });
  const next = events.filter((e) => e.startDate >= today && e.status !== "annule").sort((a, b) => a.startDate.localeCompare(b.startDate) || (a.startTime ?? "").localeCompare(b.startTime ?? ""))[0] ?? null;
  const selectVenue = (space: IftSpace) => {
    setFilters((f) => ({ ...f, space, month: "" }));
    scrollToAgenda();
  };
  return (
    <>
      <Hero next={next} onAgenda={scrollToAgenda} />
      <Band tone="grey" id="agenda" label="Agenda" className="mt-16 md:mt-24">
        <SectionHead eyebrow="Agenda culturel" title="Les rendez-vous de l’IFT" lead="Spectacles, rencontres, cinéma et ateliers : chaque événement a sa fiche." />
        <ArchiveExplorer events={events} today={today} variant="home" filters={filters} onFiltersChange={setFilters} />
      </Band>
      <Band id="lieux" label="Espaces de l'IFT">
        <SectionHead eyebrow="Espaces" title="Les espaces de l’IFT" lead="Six espaces accueillent la programmation. Choisissez-en un pour afficher ses événements dans l’agenda." />
        <RevealGrid className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {venues.map((v) => {
            const detail = SPACES[v.space].detail;
            const body = (
              <>
                <span className="relative block aspect-[3/2] overflow-hidden bg-surface">
                  {v.src ? (
                    <Image src={v.src} alt={v.alt ?? v.name} fill sizes="(min-width: 1280px) 33vw, (min-width: 640px) 50vw, 100vw" className="photo object-cover transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.03]" />
                  ) : (
                    <span className="absolute inset-0 grid place-items-center">
                      <MapPin aria-hidden className="size-8 text-blue/40" strokeWidth={1.2} />
                    </span>
                  )}
                </span>
                <span className="flex flex-1 flex-col px-5 py-4">
                  <span className="text-[17px] font-bold">{v.name}</span>
                  <span className="mt-1 text-[14px] leading-[22px] text-ink-2">{detail}</span>
                  <span className="mt-4 flex items-center justify-between border-t border-line pt-3">
                    <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-stone">{v.events > 0 ? `${v.events} événement${v.events > 1 ? "s" : ""} à l'agenda` : "Aucun événement à l'agenda"}</span>
                    {v.events > 0 ? <ArrowRight aria-hidden className="size-4 text-blue transition-transform duration-200 group-hover:translate-x-[3px]" strokeWidth={1.8} /> : null}
                  </span>
                </span>
              </>
            );
            return (
              <RevealItem key={v.space} className="min-w-0">
                {v.events > 0 ? (
                  <button type="button" onClick={() => selectVenue(v.space)} aria-label={`Afficher les événements : ${v.name}`} className="group flex h-full w-full flex-col border border-line bg-white text-left transition-colors hover:border-ink/40">
                    {body}
                  </button>
                ) : (
                  <div className="flex h-full w-full flex-col border border-line bg-white">{body}</div>
                )}
              </RevealItem>
            );
          })}
        </RevealGrid>
        <p className="mt-8 max-w-[720px] text-[14.5px] leading-[24px] text-ink-2">
          Pour réserver un espace, écrivez à{" "}
          <a href={`mailto:${CONTACT.bookingEmail}`} className="font-semibold text-blue underline-offset-4 hover:underline">{CONTACT.bookingEmail}</a>.
        </p>
      </Band>
    </>
  );
}
