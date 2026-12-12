"use client";

import { motion } from "motion/react";
import { EASE_OUT } from "@/lib/motion";
import type { Season } from "@/lib/demo/seasons";

/** Frise chronologique : la ligne se trace au premier passage à l'écran. */
export function Timeline({ seasons, currentYear }: { seasons: Season[]; currentYear: number }) {
  return (
    <motion.div initial="hidden" whileInView="shown" viewport={{ once: true, amount: 0.2 }} className="relative mt-12 overflow-x-auto pb-2 md:mt-[60px]">
      <ol className="relative grid min-w-[880px] grid-cols-8 gap-4">
        <motion.span
          aria-hidden
          variants={{ hidden: { scaleX: 0 }, shown: { scaleX: 1, transition: { duration: 1.6, ease: EASE_OUT } } }}
          className="absolute inset-x-0 top-10 h-px origin-left bg-ink"
        />
        {seasons.map((s, i) => {
          const current = s.year === currentYear;
          return (
            <motion.li
              key={s.year}
              variants={{ hidden: { opacity: 0, y: 8 }, shown: { opacity: 1, y: 0, transition: { duration: 0.7, delay: 0.2 + i * 0.11, ease: EASE_OUT } } }}
              className="relative min-w-0"
            >
              <span className={`block font-serif text-[30px] font-light leading-[30px] ${current ? "text-blue" : ""}`}>{s.year}</span>
              <span aria-hidden className={`absolute left-0 top-9 size-[9px] rounded-full border ${current ? "border-blue bg-blue" : "border-ink bg-paper"}`} />
              <p className="mt-7 text-[13px] leading-[19px] text-stone">
                <span className="mb-1 block font-serif text-[18px] leading-[22px] text-ink">{s.events} événements</span>
                {s.highlight}
                <span className="block">{s.detail}</span>
              </p>
            </motion.li>
          );
        })}
      </ol>
    </motion.div>
  );
}
