"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, FileText, Pencil, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { DUR, EASE_OUT } from "@/lib/motion";
import { AddToCalendarLink } from "./calendar-links";
import { ExportNotionButton } from "./export-notion-button";
import { formatNumber } from "@/lib/text";
import type { EventReport } from "@/lib/types";
import type { EventView } from "@/lib/views";
import { Meta, Status, Tag } from "./ui";

export function ReportSummary({ report }: { report: EventReport }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[14.5px] leading-[23px] text-ink-2">{report.syntheseExecutive}</p>
      {report.chiffresCles.length ? (
        <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-3">
          {report.chiffresCles.slice(0, 6).map((c) => (
            <div key={c.libelle} className="min-w-0 border-b border-line py-2.5 pr-3">
              <dt className="tabular-nums text-[10.5px] uppercase tracking-[0.08em] text-stone">{c.libelle}</dt>
              <dd className="text-[20px] font-bold leading-[28px] text-blue">{c.valeur}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {report.pointsForts.length ? (
        <div>
          <p className="mono-label mb-1.5">Points forts</p>
          <ul className="flex flex-col gap-1 text-[14px] leading-[22px] text-ink-2">
            {report.pointsForts.slice(0, 3).map((p) => (
              <li key={p} className="flex gap-2"><span aria-hidden className="text-stone">—</span>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Fiche événement en surimpression. L'image partage son identifiant de mise en page
 * avec la carte cliquée : la fiche « s'ouvre depuis » la photographie.
 */
export function EventDrawer({ event, onClose, onEdit }: { event: EventView | null; onClose: () => void; onEdit?: (e: EventView) => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const eventId = event?.id;

  useEffect(() => {
    if (!eventId) return;
    const previous = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      // Piège de focus : Tab et Maj+Tab restent dans la fiche.
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')].filter(
        (el) => el.getClientRects().length > 0,
      );
      if (!focusable.length) {
        e.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = active ? dialogRef.current.contains(active) : false;
      if (e.shiftKey && (active === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [eventId, onClose]);

  return (
    <AnimatePresence>
      {event ? (
        <>
          <motion.div
            key="scrim"
            aria-hidden
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: reduce ? 0 : DUR.ficheOut } }}
            transition={{ duration: reduce ? 0 : 0.35, ease: EASE_OUT }}
            className="fixed inset-0 z-40 bg-[var(--scrim)]"
          />
          <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center md:p-8">
            <motion.div
              key={event.id}
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="fiche-titre"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: reduce ? 1 : 0.98, transition: { duration: reduce ? 0 : DUR.ficheOut, ease: EASE_OUT } }}
              transition={{ duration: reduce ? 0 : DUR.fiche, ease: EASE_OUT }}
              className="pointer-events-auto relative grid h-dvh w-full grid-rows-[180px_minmax(0,1fr)] overflow-hidden bg-white shadow-fiche md:h-[min(760px,90vh)] md:max-w-[1080px] md:grid-cols-[minmax(0,40%)_1fr] md:grid-rows-1 md:rounded-card"
            >
              <button ref={closeRef} type="button" onClick={onClose} aria-label="Fermer la fiche" className="absolute right-4 top-4 z-10 grid size-10 place-items-center border border-line bg-white transition-colors hover:border-blue hover:text-blue md:right-5 md:top-[18px]">
                <X aria-hidden className="size-4" strokeWidth={1.8} />
              </button>
              <motion.div layoutId={reduce ? undefined : `photo-${event.id}`} transition={{ duration: reduce ? 0 : DUR.fiche, ease: EASE_OUT }} className="relative overflow-hidden">
                <Image src={event.image.src} alt={event.image.alt} fill sizes="(min-width: 768px) 420px, 100vw" className="object-cover photo" />
                {event.image.credit ? <p className="absolute bottom-3 left-3 bg-white px-2 py-0.5 tabular-nums text-[10px] tracking-[0.04em] text-ink-2">{event.image.credit}</p> : null}
              </motion.div>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: reduce ? 0 : 0.35, delay: reduce ? 0 : 0.15, ease: EASE_OUT } }}
                exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.1 } }}
                className="flex min-h-0 flex-col overflow-hidden"
              >
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-6 md:px-11 md:pt-10">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-2 pr-12">
                  <span className="tabular-nums text-[12px] font-medium uppercase tracking-[0.06em] text-blue">{event.dateTag.replace(/^(\d+ \S+)/, `$1 ${event.year}`)}</span>
                  <Tag>{event.categoryLabel}</Tag>
                  <Status tone={event.archive.tone}>{event.archive.label}</Status>
                </p>
                <h2 id="fiche-titre" className="mb-5 mt-4 text-balance pr-10 text-[26px] font-bold leading-[33px] tracking-[-0.02em] text-ink md:mb-6 md:text-[32px] md:leading-[40px]">
                  {event.title}
                </h2>
                <div className="grid grid-cols-2 border-t border-line sm:grid-cols-3">
                  {event.timeLabel ? <Meta label="Horaire">{event.timeLabel}</Meta> : null}
                  {event.place ? <Meta label="Lieu">{event.place}</Meta> : null}
                  {event.actual !== null ? <Meta label="Participants">{formatNumber(event.actual)}</Meta> : event.expected !== null ? <Meta label="Participants">{formatNumber(event.expected)} attendus</Meta> : null}
                  {event.communities.length ? <Meta label="Communauté">{event.communities.map((c) => c.name).join(", ")}</Meta> : null}
                  {event.documents.length ? <Meta label="Documents">{event.documents.length} document{event.documents.length > 1 ? "s" : ""}</Meta> : null}
                </div>

                {event.summary ? <p className="mt-6 text-[15px] leading-[25px] text-ink-2">{event.summary}</p> : null}
                {event.impactNote ? (
                  <div className="mt-6 border-l-2 border-blue pl-4">
                    <p className="mono-label">Impact jeunesse</p>
                    <p className="mt-1 text-[14.5px] leading-[23px] text-ink-2">{event.impactNote}</p>
                  </div>
                ) : null}
                {event.report ? (
                  <>
                    <h3 className="mb-2 mt-7 text-[17px] font-bold leading-[26px]">Bilan</h3>
                    <ReportSummary report={event.report} />
                  </>
                ) : null}

                {event.documents.length ? (
                  <ul className="mt-5 border-t border-line">
                    {event.documents.map((d) => (
                      <li key={d.id} className="flex items-center gap-3 border-b border-line py-2 text-[13.5px]">
                        <FileText aria-hidden className="size-4 shrink-0 text-stone" strokeWidth={1.4} />
                        <span className="min-w-0 truncate">{d.title}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}

              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-line bg-white px-5 pb-4 pt-4 md:px-11 md:pb-5">
                {onEdit ? (
                  <button type="button" onClick={() => onEdit(event)} className="inline-flex h-11 items-center gap-2 rounded-card border border-line-strong px-4 text-[14px] font-semibold text-ink transition-colors hover:border-blue hover:text-blue">
                    <Pencil aria-hidden className="size-4" strokeWidth={1.6} /> Modifier
                  </button>
                ) : null}
                <AddToCalendarLink slug={event.slug} />
                <ExportNotionButton eventId={event.id} />
                <Link href={`/evenements/${event.slug}`} className="ml-auto inline-flex h-11 items-center gap-1.5 text-[14.5px] font-semibold text-blue underline-offset-4 hover:underline">
                  Fiche complète <ArrowUpRight aria-hidden className="size-4" strokeWidth={1.6} />
                </Link>
              </div>
              </motion.div>
            </motion.div>
          </div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
