"use client";

import { useState } from "react";
import type { IftSpace } from "@/lib/types";
import type { EventView } from "@/lib/views";
import { ArchiveExplorer, EMPTY_FILTERS, type ArchiveFilters } from "../archive-explorer";
import { Hero, type VenueSlide } from "./hero";

/** Hero + archives : le clic sur un lieu du carrousel filtre directement les archives. */
export function HomeCollection({ venues, events, today }: { venues: VenueSlide[]; events: EventView[]; today: string }) {
  const [filters, setFilters] = useState<ArchiveFilters>(EMPTY_FILTERS);
  const selectVenue = (space: IftSpace) => {
    setFilters((f) => ({ ...f, space }));
    const target = document.getElementById("archives");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };
  return (
    <>
      <Hero venues={venues} onSelectVenue={selectVenue} />
      <section id="archives" aria-label="Archives" className="scroll-mt-4 px-gutter">
        <ArchiveExplorer events={events} today={today} variant="home" filters={filters} onFiltersChange={setFilters} />
      </section>
    </>
  );
}
