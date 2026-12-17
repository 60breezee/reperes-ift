"use client";

import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { MonthActivity } from "@/lib/dashboard";
import { EASE_OUT } from "@/lib/motion";
import { formatNumber } from "@/lib/text";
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

/** Intervalle entre deux relectures automatiques du tableau de bord. */
export const LIVE_REFRESH_SECONDS = 60;
/**
 * Sans geste de l'utilisateur pendant ce délai, la relecture automatique s'arrête :
 * un onglet oublié ne doit pas prolonger la session au-delà de son délai d'inactivité.
 */
export const LIVE_IDLE_MINUTES = 10;

/**
 * Tableau de bord vivant : relit les données du serveur à intervalle régulier et au retour sur l'onglet,
 * tant que l'utilisateur est actif. Aucune donnée ne transite ici : le serveur recalcule la page pour le rôle connecté.
 */
export function LiveStatus({ updatedAt }: { updatedAt: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [paused, setPaused] = useState(false);
  const lastInput = useRef(0);

  const refresh = useCallback(() => startTransition(() => router.refresh()), [router]);

  useEffect(() => {
    lastInput.current = Date.now();
    const idle = () => Date.now() - lastInput.current > LIVE_IDLE_MINUTES * 60_000;
    const onInput = () => {
      const wasIdle = idle();
      lastInput.current = Date.now();
      if (wasIdle) {
        setPaused(false);
        refresh();
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && !idle()) refresh();
    };
    const timer = window.setInterval(() => {
      if (idle()) setPaused(true);
      else if (document.visibilityState === "visible") refresh();
    }, LIVE_REFRESH_SECONDS * 1000);
    const inputs = ["pointerdown", "pointermove", "keydown", "scroll"] as const;
    for (const name of inputs) window.addEventListener(name, onInput, { passive: true });
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      for (const name of inputs) window.removeEventListener(name, onInput);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px] leading-[16px] text-white/80">
      <span className="inline-flex items-center gap-2 tabular-nums" role="status">
        <span aria-hidden className="relative grid size-2 place-items-center">
          {paused ? null : <span className="live-dot absolute inset-0 rounded-full bg-[#7CE0A6]" />}
          <span className={`relative size-2 rounded-full ${paused ? "bg-white/50" : "bg-[#7CE0A6]"}`} />
        </span>
        {paused ? "Actualisation en pause" : "En direct"} · mis à jour à {updatedAt}
      </span>
      <button
        type="button"
        onClick={() => {
          lastInput.current = Date.now();
          setPaused(false);
          refresh();
        }}
        disabled={pending}
        className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-white/30 bg-white/10 px-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-70"
      >
        <RefreshCw aria-hidden className={`size-3 ${pending ? "spin" : ""}`} strokeWidth={2} />
        Actualiser
      </button>
    </div>
  );
}

/**
 * Nombre du tableau de bord : affiche la valeur du serveur telle quelle, puis défile vers la nouvelle
 * valeur et la surligne un instant lorsqu'une actualisation la fait changer.
 */
export function LiveNumber({ value, className = "" }: { value: number; className?: string }) {
  const [target, setTarget] = useState(value);
  const [roll, setRoll] = useState<{ from: number; to: number } | null>(null);
  const [shown, setShown] = useState(value);
  if (target !== value) {
    setTarget(value);
    setRoll({ from: target, to: value });
    setShown(target);
  }

  useEffect(() => {
    if (!roll) return;
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 700;
    const began = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = duration ? Math.min(1, (now - began) / duration) : 1;
      setShown(Math.round(roll.from + (roll.to - roll.from) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    const done = window.setTimeout(() => setRoll(null), 2400);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(done);
    };
  }, [roll]);

  return (
    <span data-value={value} className={`${className} rounded-[2px] transition-[color,background-color] duration-500 ${roll ? "bg-[#EEF2FA] text-blue" : ""}`}>
      {formatNumber(roll ? shown : value)}
    </span>
  );
}

/** Rythme des événements : une barre par mois, hauteur proportionnelle au nombre d'événements enregistrés. */
export function MonthChart({ months }: { months: MonthActivity[] }) {
  const max = Math.max(1, ...months.map((m) => m.events));
  return (
    <ol className="grid flex-1 grid-flow-col auto-cols-fr gap-2 px-5 pb-4 pt-3" aria-label="Événements enregistrés par mois">
      {months.map((m, i) => {
        const detail = `${m.longLabel} : ${m.events} événement${m.events > 1 ? "s" : ""}${m.attendees ? `, ${formatNumber(m.attendees)} participant${m.attendees > 1 ? "s" : ""} relevé${m.attendees > 1 ? "s" : ""}` : ""}`;
        return (
          <li key={m.month} className="flex min-w-0">
            <Link href={`/evenements?programme=tout&mois=${m.month}`} title={detail} className="group flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span className="sr-only">{detail}</span>
              <span aria-hidden className={`text-[12px] font-semibold tabular-nums ${m.events ? "text-ink" : "text-[#94A3B8]"}`}>{m.events}</span>
              <span aria-hidden className="flex min-h-[92px] w-full flex-1 items-end rounded-[2px] bg-[#F1F4F8]">
                <motion.span
                  className={`block w-full origin-bottom rounded-[2px] transition-colors ${m.current ? "bg-blue" : m.upcoming ? "bg-[#9FB3DC]" : "bg-[#6F8BC6]"} group-hover:bg-blue-hover`}
                  style={{ height: `${m.events ? Math.max(6, Math.round((m.events / max) * 100)) : 0}%` }}
                  initial={{ scaleY: 0 }}
                  whileInView={{ scaleY: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.7, ease: EASE_OUT, delay: i * 0.05 }}
                />
              </span>
              <span aria-hidden className={`text-[11px] leading-[14px] ${m.current ? "font-bold text-blue" : "text-[#64748B]"}`}>{m.label}</span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
