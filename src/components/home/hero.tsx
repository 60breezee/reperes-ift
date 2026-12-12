"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { BRAND, type Venue } from "@/lib/brand";
import { DUR, EASE_OUT, openMemory } from "@/lib/motion";
import { formatNumber } from "@/lib/text";

export type VenueSlide = Venue & { events: number; attendees: number };

const TITLE: { text: string; em?: boolean }[] = [
  { text: "La" }, { text: "mémoire" }, { text: "vivante" }, { text: "de" },
  { text: "l’Institut", em: true }, { text: "Français" }, { text: "du" }, { text: "Togo" },
];

export function Hero({ venues, onSelectVenue }: { venues: VenueSlide[]; onSelectVenue: (space: Venue["space"]) => void }) {
  const [index, setIndex] = useState(0);
  const current = venues[index];
  const go = (i: number) => setIndex((i + venues.length) % venues.length);

  return (
    <section aria-label="Collection" className="relative overflow-hidden pb-14 pl-gutter lg:pb-16">
      <div aria-hidden className="pointer-events-none absolute -left-[210px] -top-[250px] size-[380px] rounded-full border border-line" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:gap-9 xl:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
        <div className="relative z-[1] pr-gutter pt-6 lg:pr-0 lg:pt-10">
          <p className="mono-label">{BRAND.heroEyebrow}</p>
          <h1 className="mt-4 font-serif text-[54px] font-light leading-[54px] tracking-[-0.015em] sm:text-[68px] sm:leading-[66px] xl:mt-[18px] xl:text-[86px] xl:leading-[84px]">
            {TITLE.map((w, i) => (
              <span key={w.text}>
                <motion.span
                  className={`inline-block ${w.em ? "font-normal italic" : ""}`}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: DUR.word, ease: EASE_OUT, delay: 0.1 + i * 0.07 }}
                >
                  {w.text}
                </motion.span>
                {i < TITLE.length - 1 ? " " : null}
              </span>
            ))}
          </h1>
          <p className="mt-6 max-w-[430px] text-[16.5px] leading-[27px] text-ink-2">
            Chaque concert, projection, lecture et rencontre de l’IFT, gardé avec ses participants, ses bilans, ses conventions et ses images.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-3 text-[14.5px]">
            <a href="#archives" className="inline-flex items-center gap-2 border-b border-blue pb-[3px] text-blue transition-colors hover:text-blue-hover">
              Explorer les archives <ArrowRight aria-hidden className="size-4" strokeWidth={1.4} />
            </a>
            <button type="button" onClick={() => openMemory()} className="border-b border-line-strong pb-[3px] text-ink transition-colors hover:border-ink">
              Interroger la {BRAND.memoryName}
            </button>
          </div>
        </div>

        <div
          className="min-w-0 lg:pt-[22px]"
          role="region"
          aria-roledescription="carrousel"
          aria-label="Lieux de l'IFT"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") go(index + 1);
            if (e.key === "ArrowLeft") go(index - 1);
          }}
        >
          <div className="h-[260px] overflow-hidden sm:h-[360px] xl:h-[450px]">
            <div
              className="flex h-full gap-[var(--gap)] transition-transform duration-[900ms] ease-[var(--ease-out)] [--gap:16px] [--slide:86%] md:[--gap:28px] xl:[--slide:80%]"
              style={{ transform: `translateX(calc(${-index} * (var(--slide) + var(--gap))))` }}
            >
              {venues.map((v, i) => {
                const active = i === index;
                return (
                  <div key={v.space} className="group relative h-full shrink-0 basis-[var(--slide)] overflow-hidden rounded-media bg-surface" aria-hidden={!active}>
                    <button
                      type="button"
                      tabIndex={active ? 0 : -1}
                      onClick={() => (active ? onSelectVenue(v.space) : go(i))}
                      aria-label={active ? `Ouvrir les archives : ${v.name}` : `Afficher ${v.name}`}
                      className="absolute inset-0 cursor-pointer"
                    >
                      <Image
                        src={v.src}
                        alt={v.alt}
                        fill
                        priority={i === 0}
                        sizes="(min-width: 1280px) 760px, (min-width: 1024px) 60vw, 90vw"
                        className={`object-cover transition-transform duration-[1200ms] ease-[var(--ease-out)] group-hover:scale-[1.03] photo`}
                      />
                    </button>
                    <div
                      className={`pointer-events-none absolute bottom-4 left-4 min-w-0 rounded-card bg-paper-2 px-4 py-3 transition-[opacity,transform] duration-500 ease-[var(--ease-out)] sm:bottom-6 sm:left-6 sm:min-w-[300px] sm:px-5 sm:py-4 ${active ? "opacity-100" : "translate-y-2 opacity-0"}`}
                    >
                      <p className="mono-label">N° {String(i + 1).padStart(2, "0")} · Lieu de l’IFT</p>
                      <p className="mb-1 mt-1 font-serif text-[26px] leading-[30px] sm:text-[30px] sm:leading-[32px]">{v.name}</p>
                      <p className="text-[13px] text-stone">
                        {v.events} événement{v.events > 1 ? "s" : ""} au catalogue{v.attendees > 0 ? ` · ${formatNumber(v.attendees)} spectateurs` : " · à venir"}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-10 gap-y-4 pr-gutter xl:mt-[22px] xl:max-w-[calc(80%+28px)] xl:flex-nowrap xl:pr-0">
            <div className="flex gap-8 sm:gap-10">
              {venues.map((v, i) => (
                <button
                  key={v.space}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`${String(i + 1).padStart(2, "0")} — ${v.name}`}
                  aria-current={i === index}
                  className={`relative px-1 pb-3 font-serif text-[30px] font-light leading-none transition-colors duration-300 hover:text-ink sm:text-[32px] ${i === index ? "text-ink" : "text-stone-2"}`}
                >
                  {String(i + 1).padStart(2, "0")}
                  {i === index ? <motion.span layoutId="index-underline" transition={{ duration: 0.5, ease: EASE_OUT }} className="absolute -inset-x-3.5 bottom-0 h-px bg-ink" /> : null}
                </button>
              ))}
            </div>
            <p className="min-w-0 flex-1 basis-[220px] text-[13.5px] leading-[22px] text-stone" aria-live="polite">
              <b className="font-medium text-ink">{current.name}</b> — {current.programme}
              <br />
              <button type="button" onClick={() => onSelectVenue(current.space)} className="text-left underline-offset-[3px] hover:text-ink hover:underline">
                Cliquez l’image pour ouvrir ses archives.
              </button>
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => go(index - 1)} aria-label="Lieu précédent" className="grid size-10 place-items-center rounded-full border border-line-strong transition-colors hover:border-ink hover:bg-paper-2">
                <ArrowLeft aria-hidden className="size-4" strokeWidth={1.4} />
              </button>
              <button type="button" onClick={() => go(index + 1)} aria-label="Lieu suivant" className="grid size-10 place-items-center rounded-full border border-line-strong transition-colors hover:border-ink hover:bg-paper-2">
                <ArrowRight aria-hidden className="size-4" strokeWidth={1.4} />
              </button>
            </div>
          </div>
          <p className="mt-3 pr-gutter text-[11.5px] text-stone">{current.credit}</p>
        </div>
      </div>
    </section>
  );
}
