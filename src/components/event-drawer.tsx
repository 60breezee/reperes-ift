"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, FileText, RefreshCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DUR, EASE_OUT } from "@/lib/motion";
import type { BlockPreview } from "@/lib/notion/blocks";
import { formatNumber } from "@/lib/text";
import type { EventReport } from "@/lib/types";
import type { EventView } from "@/lib/views";
import { buttonClass, Meta, Status, Tag } from "./ui";

type Notice = { id: string; tone: "ok" | "err" | "info"; text: string } | null;

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Opération impossible.");
  return data as T;
}

export function ReportSummary({ report }: { report: EventReport }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[14.5px] leading-[23px] text-ink-2">{report.syntheseExecutive}</p>
      {report.chiffresCles.length ? (
        <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-3">
          {report.chiffresCles.slice(0, 6).map((c) => (
            <div key={c.libelle} className="min-w-0 border-b border-line py-2.5 pr-3">
              <dt className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-stone">{c.libelle}</dt>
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
export function EventDrawer({ event, onClose, onUpdate }: { event: EventView | null; onClose: () => void; onUpdate: (e: EventView) => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [busy, setBusy] = useState<"bilan" | "notion" | null>(null);
    const [previewState, setPreviewState] = useState<{ id: string; blocks: BlockPreview[] } | null>(null);
  const [noticeState, setNoticeState] = useState<Notice>(null);
  const notice = noticeState && noticeState.id === event?.id ? noticeState : null;
  const preview = previewState && previewState.id === event?.id ? previewState.blocks : null;
  const setNotice = (n: Omit<NonNullable<Notice>, "id"> | null) => setNoticeState(n && event ? { ...n, id: event.id } : null);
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

  async function generate() {
    if (!event) return;
    setBusy("bilan");
    setNotice(null);
    try {
      const data = await post<{ report: EventReport; engine: "ia" | "modele"; warning?: string }>("/api/ai/bilan", { eventId: event.id, save: true });
      onUpdate({ ...event, report: data.report, archive: event.archive.label === "Terminé" ? { label: "Archivé", tone: "ok" } : event.archive });
      setNotice({ tone: "ok", text: data.warning ?? (data.engine === "ia" ? "Bilan généré et enregistré dans la fiche." : "Bilan rédigé à partir des données de la fiche et enregistré.") });
    } catch (error) {
      setNotice({ tone: "err", text: error instanceof Error ? error.message : "Opération impossible." });
    } finally {
      setBusy(null);
    }
  }

  async function exportNotion() {
    if (!event) return;
    setBusy("notion");
    setNotice(null);
    try {
      const data = await post<{ mode: "live" | "demo"; blocksCount: number; preview: BlockPreview[]; url: string | null; event: { notionPageId: string | null; syncedAt: string | null } }>("/api/notion/export", { eventId: event.id });
      onUpdate({ ...event, notionPageId: data.event.notionPageId, syncedAt: data.event.syncedAt });
      setPreviewState({ id: event.id, blocks: data.preview });
      setNotice({
        tone: data.mode === "live" ? "ok" : "info",
        text: data.mode === "live" ? `Page Notion à jour · ${data.blocksCount} blocs envoyés.` : `Mode démonstration · ${data.blocksCount} blocs Notion prêts, aucun envoi.`,
      });
    } catch (error) {
      setNotice({ tone: "err", text: error instanceof Error ? error.message : "Opération impossible." });
    } finally {
      setBusy(null);
    }
  }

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
                <p className="absolute bottom-3 left-3 bg-white px-2 py-0.5 font-mono text-[10px] tracking-[0.04em] text-ink-2">{event.image.illustration ? "Visuel d'illustration" : "© Institut français du Togo"}</p>
              </motion.div>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: reduce ? 0 : 0.35, delay: reduce ? 0 : 0.15, ease: EASE_OUT } }}
                exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.1 } }}
                className="flex min-h-0 flex-col overflow-hidden"
              >
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-6 md:px-11 md:pt-10">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-2 pr-12">
                  <span className="font-mono text-[12px] font-medium uppercase tracking-[0.06em] text-blue">{event.dateTag.replace(/^(\d+ \S+)/, `$1 ${event.year}`)}</span>
                  <Tag>{event.categoryLabel}</Tag>
                  <Status tone={event.archive.tone}>{event.archive.label}</Status>
                </p>
                <h2 id="fiche-titre" className="mb-5 mt-4 text-balance pr-10 text-[26px] font-bold leading-[33px] tracking-[-0.02em] text-ink md:mb-6 md:text-[32px] md:leading-[40px]">
                  {event.title}
                </h2>
                <div className="grid grid-cols-2 border-t border-line sm:grid-cols-3">
                  <Meta label="Cote">{event.cote}</Meta>
                  <Meta label="Lieu">{event.venue}</Meta>
                  <Meta label="Participants">{event.actual !== null ? formatNumber(event.actual) : `${formatNumber(event.expected)} attendus`}</Meta>
                  <Meta label="Communauté">{event.communities.length ? event.communities.map((c) => c.name).join(", ") : "IFT seul"}</Meta>
                  <Meta label="Convention">
                    <Status tone={event.convention.tone}>{event.convention.label}</Status>
                  </Meta>
                  <Meta label="Médias">
                    {event.documents.length ? `${event.documents.length} document${event.documents.length > 1 ? "s" : ""}` : "1 visuel"}
                  </Meta>
                </div>

                <h3 className="mb-2 mt-7 text-[17px] font-bold leading-[26px]">Bilan</h3>
                {event.report ? (
                  <ReportSummary report={event.report} />
                ) : (
                  <p className="text-[14.5px] leading-[23px] text-ink-2">
                    {event.summary} <span className="text-stone">Aucun bilan n&apos;est encore rédigé pour cet événement.</span>
                  </p>
                )}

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
              <div className="shrink-0 border-t border-line bg-white px-5 pb-4 pt-4 md:px-11 md:pb-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" onClick={exportNotion} disabled={busy !== null} className={buttonClass.primary}>
                      {busy === "notion" ? <RefreshCw aria-hidden className="spin size-4" strokeWidth={1.5} /> : null}
                      {busy === "notion" ? "Export en cours…" : "Exporter vers Notion"}
                    </button>
                    <button type="button" onClick={generate} disabled={busy !== null} className={buttonClass.secondary}>
                      {busy === "bilan" ? <RefreshCw aria-hidden className="spin size-4" strokeWidth={1.5} /> : null}
                      {busy === "bilan" ? "Rédaction du bilan…" : event.report ? "Régénérer le bilan IA" : "Générer le bilan IA"}
                    </button>
                    <Link href={`/evenements/${event.slug}`} className="inline-flex h-11 items-center gap-1.5 px-2 text-[14px] text-ink-2 underline-offset-4 hover:text-ink hover:underline">
                      Fiche complète <ArrowUpRight aria-hidden className="size-4" strokeWidth={1.4} />
                    </Link>
                  </div>
                  <p role="status" aria-live="polite" className={`mt-3 min-h-5 text-[13px] ${notice?.tone === "err" ? "text-err" : notice?.tone === "ok" ? "text-ok" : "text-blue"}`}>
                    {notice?.text}
                    {event.syncedAt && !notice ? <span className="text-stone">Dernière synchronisation Notion enregistrée.</span> : null}
                  </p>
                  {preview ? (
                    <details className="mt-2 border-t border-line">
                      <summary className="cursor-pointer py-2.5 text-[13px] text-ink-2">Aperçu des {preview.length} blocs Notion</summary>
                      <ol className="max-h-56 overflow-y-auto pb-2 font-mono text-[11.5px] leading-5 text-ink-2">
                        {preview.map((b, i) => (
                          <li key={i} className={b.type.startsWith("heading") ? "mt-2 text-ink" : ""}>
                            <span className="text-stone">{b.type}</span> {b.text}
                          </li>
                        ))}
                      </ol>
                    </details>
                  ) : null}
              </div>
              </motion.div>
            </motion.div>
          </div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
