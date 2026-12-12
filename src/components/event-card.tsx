"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { ArrowRight, MapPin } from "lucide-react";
import { EASE_OUT } from "@/lib/motion";
import type { EventView } from "@/lib/views";
import { Status, Tag } from "./ui";

/** Carte d'événement : photo 3:2 en tête, bloc blanc net en dessous, angles droits. */
export function EventCard({ e, onOpen, showYear = false }: { e: EventView; onOpen: (e: EventView) => void; showYear?: boolean }) {
  const tag = showYear ? e.dateTag.replace(/^(\d+ \S+)/, `$1 ${e.year}`) : e.dateTag;
  return (
    <button
      type="button"
      onClick={() => onOpen(e)}
      aria-label={`${e.title}, ${tag}, ${e.venue}`}
      className="group flex h-full w-full min-w-0 flex-col border border-line bg-white text-left transition-colors duration-200 hover:border-ink/40 focus-visible:border-blue"
    >
      <motion.div layoutId={`photo-${e.id}`} transition={{ duration: 0.48, ease: EASE_OUT }} className="relative aspect-[3/2] w-full overflow-hidden bg-surface">
        <Image
          src={e.image.src}
          alt=""
          fill
          sizes="(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw"
          className="photo object-cover transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.03]"
        />
        {e.image.illustration ? <span className="absolute left-2 top-2 bg-white px-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-stone">Illustration</span> : null}
      </motion.div>
      <span className="flex flex-1 flex-col px-5 pb-4 pt-4">
        <span className="flex items-center justify-between gap-3">
          <span className="whitespace-nowrap font-mono text-[12px] font-medium uppercase tracking-[0.06em] text-blue">{tag}</span>
          <Tag>{e.categoryLabel}</Tag>
        </span>
        <span className="mt-3 line-clamp-2 min-h-[48px] text-[16.5px] font-bold leading-[24px] tracking-[-0.01em] text-ink">{e.title}</span>
        <span className="mb-4 mt-2 flex min-w-0 items-center gap-1.5 text-[13.5px] text-ink-2">
          <MapPin aria-hidden className="size-3.5 shrink-0 text-stone" strokeWidth={1.8} />
          <span className="truncate">{e.venue}</span>
        </span>
        <span className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3.5">
          <Status tone={e.archive.tone}>{e.archive.label}</Status>
          <ArrowRight aria-hidden className="size-4 text-blue transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-[3px]" strokeWidth={1.8} />
        </span>
      </span>
    </button>
  );
}
