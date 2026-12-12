"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { BRAND, PHOTOS, type Venue } from "@/lib/brand";
import { EASE_OUT } from "@/lib/motion";
import type { EventView } from "@/lib/views";

export type VenueSlide = Venue & { events: number; attendees: number };

const PHOTO = PHOTOS.sceneLarge;

/** Hero : photo pleine largeur, panneau blanc net en bas à droite, motif géométrique bleu discret. */
export function Hero({ next, onAgenda }: { next: EventView | null; onAgenda: () => void }) {
  return (
    <section aria-label="Présentation" className="relative bg-white">
      <div className="relative h-[300px] w-full overflow-hidden sm:h-[440px] lg:h-[640px]">
        <motion.div initial={{ scale: 1.04 }} animate={{ scale: 1 }} transition={{ duration: 1.4, ease: EASE_OUT }} className="absolute inset-0">
          <Image src={PHOTO.src} alt={PHOTO.alt} fill priority sizes="100vw" className="photo object-cover" />
        </motion.div>
        <p className="absolute left-4 top-3 bg-white/95 sm:bottom-3 sm:top-auto px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-stone lg:left-[max(2.5rem,calc((100vw-1280px)/2))]">
          {PHOTO.credit}
        </p>
      </div>

      <div className="relative mx-auto max-w-[1280px] px-gutter lg:px-0">
        {/* Motif : arc + trame de points, à droite du panneau */}
        <svg aria-hidden viewBox="0 0 200 200" className="pointer-events-none absolute -top-[560px] right-[-40px] hidden size-[260px] text-white/70 lg:block">
          <path d="M 10 190 A 180 180 0 0 1 190 10" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.15 }}
          className="relative z-10 -mt-10 border border-line bg-white p-7 sm:-mt-16 sm:ml-auto sm:max-w-[560px] md:p-10 lg:-mt-[340px] lg:mr-gutter"
        >
          <div aria-hidden className="dot-motif absolute -right-px -top-[56px] hidden h-14 w-28 opacity-80 lg:block" />
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-stone">{BRAND.institution} · Lomé</p>
          <h1 className="mt-4 text-balance text-[30px] font-bold leading-[38px] tracking-[-0.02em] text-blue md:text-[40px] md:leading-[48px]">
            La mémoire vivante de la programmation de l’IFT
          </h1>
          <p className="mt-4 text-[15.5px] leading-[26px] text-ink-2">
            Agenda, archives, communautés partenaires et conventions, réunis en un seul endroit et synchronisés avec Notion.
          </p>
          <button type="button" onClick={onAgenda} className="group mt-6 inline-flex items-center gap-3 text-[15px] font-semibold text-blue hover:text-blue-hover">
            Voir l’agenda du mois
            <ArrowRight aria-hidden className="size-5 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-[3px]" strokeWidth={1.4} />
          </button>
          {next ? (
            <div className="mt-7 border-t border-line pt-5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-stone">Prochain rendez-vous</p>
              <p className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-mono text-[12px] font-medium uppercase tracking-[0.06em] text-blue">{next.dateTag}</span>
                <span className="text-[15px] font-semibold text-ink">{next.title}</span>
              </p>
            </div>
          ) : null}
        </motion.div>
      </div>
    </section>
  );
}
