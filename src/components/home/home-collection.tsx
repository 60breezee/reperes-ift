"use client";

import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import type { IftSpace } from "@/lib/types";
import type { EventView } from "@/lib/views";
import { formatNumber } from "@/lib/text";
import { ArchiveExplorer, EMPTY_FILTERS, type ArchiveFilters } from "../archive-explorer";
import { RevealGrid, RevealItem } from "../reveal";
import { Band, SectionHead } from "../ui";
import { Hero, type VenueSlide } from "./hero";

function scrollToAgenda() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("agenda")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

/** Hero + agenda mensuel + lieux : le clic sur un lieu filtre l'agenda. */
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
        <SectionHead eyebrow="Agenda culturel" title="Les rendez-vous de l’IFT" lead="Spectacles, rencontres, cinéma et ateliers : chaque événement devient une fiche d’archive." />
        <ArchiveExplorer events={events} today={today} variant="home" filters={filters} onFiltersChange={setFilters} />
      </Band>
      <Band id="lieux" label="Lieux de l'IFT">
        <SectionHead eyebrow="Lieux" title="Quatre lieux, une programmation" lead="Choisissez un lieu pour afficher ses événements dans l’agenda." />
        <RevealGrid className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {venues.map((v) => (
            <RevealItem key={v.space} className="min-w-0">
              <button type="button" onClick={() => selectVenue(v.space)} aria-label={`Afficher les événements : ${v.name}`} className="group flex h-full w-full flex-col border border-line bg-white text-left transition-colors hover:border-ink/40">
                <span className="relative block aspect-[3/2] overflow-hidden bg-surface">
                  <Image src={v.src} alt={v.alt} fill sizes="(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw" className="photo object-cover transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.03]" />
                  {v.illustration ? <span className="absolute left-2 top-2 bg-white px-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-stone">Illustration</span> : null}
                </span>
                <span className="flex flex-1 flex-col px-5 py-4">
                  <span className="text-[17px] font-bold">{v.name}</span>
                  <span className="mt-1 text-[14px] leading-[22px] text-ink-2">{v.programme}</span>
                  <span className="mt-4 flex items-center justify-between border-t border-line pt-3">
                    <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-stone">{v.events} événements · {formatNumber(v.attendees)} entrées</span>
                    <ArrowRight aria-hidden className="size-4 text-blue transition-transform duration-200 group-hover:translate-x-[3px]" strokeWidth={1.8} />
                  </span>
                </span>
              </button>
            </RevealItem>
          ))}
        </RevealGrid>
      </Band>
    </>
  );
}
