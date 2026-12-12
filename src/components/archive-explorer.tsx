"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { VENUES } from "@/lib/brand";
import { CATEGORY_LABELS, EVENT_STATUS } from "@/lib/labels";
import { EASE_OUT } from "@/lib/motion";
import { formatNumber } from "@/lib/text";
import type { EventCategory, EventStatus, IftSpace } from "@/lib/types";
import type { EventView } from "@/lib/views";
import { ArchiveCalendar } from "./archive-calendar";
import { EventDrawer } from "./event-drawer";
import { Status } from "./ui";

export interface ArchiveFilters {
  space: IftSpace | "";
  year: string;
  category: EventCategory | "";
  status: EventStatus | "";
  community: string;
  q: string;
  view: "liste" | "calendrier";
}

export const EMPTY_FILTERS: ArchiveFilters = { space: "", year: "", category: "", status: "", community: "", q: "", view: "liste" };

function matches(e: EventView, f: ArchiveFilters) {
  if (f.space && e.space !== f.space) return false;
  if (f.year && String(e.year) !== f.year) return false;
  if (f.category && e.category !== f.category) return false;
  if (f.status && e.status !== f.status) return false;
  if (f.community && !e.communities.some((c) => c.id === f.community)) return false;
  if (f.q) {
    const hay = `${e.title} ${e.summary} ${e.venue} ${e.communities.map((c) => c.name).join(" ")}`.toLowerCase();
    if (!f.q.toLowerCase().split(/\s+/).every((t) => hay.includes(t))) return false;
  }
  return true;
}

function toQuery(f: ArchiveFilters) {
  const p = new URLSearchParams();
  if (f.space) p.set("espace", f.space);
  if (f.year) p.set("annee", f.year);
  if (f.category) p.set("categorie", f.category);
  if (f.status) p.set("statut", f.status);
  if (f.community) p.set("communaute", f.community);
  if (f.q) p.set("q", f.q);
  if (f.view === "calendrier") p.set("vue", "calendrier");
  return p.toString();
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-[14px] text-ink-2">
      <span className="shrink-0">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="min-w-0 max-w-[180px] cursor-pointer appearance-none bg-transparent text-ink underline decoration-line-strong underline-offset-4 outline-none hover:decoration-ink">
        {children}
      </select>
    </label>
  );
}

function Card({ e, onOpen }: { e: EventView; onOpen: (e: EventView) => void }) {
  return (
    <button type="button" onClick={() => onOpen(e)} className="group block w-full min-w-0 text-left">
      <motion.div layoutId={`photo-${e.id}`} transition={{ duration: 0.48, ease: EASE_OUT }} className="relative h-[132px] overflow-hidden rounded-card border border-line transition-colors duration-300 group-hover:border-ink-2">
        <Image src={e.image.src} alt="" fill sizes="(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw" className={`object-cover transition-transform duration-1000 ease-[var(--ease-out)] group-hover:scale-[1.03] photo`} />
      </motion.div>
      <span className="mt-3 flex items-center justify-between gap-3">
        <span className="mono-label truncate">{e.cote} · {e.dateLabel}</span>
        <Status tone={e.convention.tone}>{e.convention.label}</Status>
      </span>
      <span className="mt-1.5 block truncate font-serif text-[23px] leading-[26px]">{e.title}</span>
      <span className="mt-1 block truncate text-[13px] text-stone">
        {e.spaceLabel} · {e.categoryLabel} · {formatNumber(e.actual ?? e.expected)} {e.actual !== null ? "participants" : "attendus"}
      </span>
    </button>
  );
}

export function ArchiveExplorer({
  events: initialEvents,
  today,
  variant,
  filters: controlled,
  onFiltersChange,
  communities = [],
  initialFilters,
}: {
  events: EventView[];
  today: string;
  variant: "home" | "full";
  filters?: ArchiveFilters;
  onFiltersChange?: (f: ArchiveFilters) => void;
  communities?: { id: string; name: string }[];
  initialFilters?: Partial<ArchiveFilters>;
}) {
  const [events, setEvents] = useState(initialEvents);
  const [local, setLocal] = useState<ArchiveFilters>({ ...EMPTY_FILTERS, ...initialFilters });
  const f = controlled ?? local;
  const [openId, setOpenId] = useState<string | null>(null);

  const setFilters = (patch: Partial<ArchiveFilters>) => {
    const next = { ...f, ...patch };
    if (onFiltersChange) onFiltersChange(next);
    else setLocal(next);
    if (variant === "full") {
      const qs = toQuery(next);
      window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
    }
  };

  const years = useMemo(() => [...new Set(initialEvents.map((e) => String(e.year)))].sort().reverse(), [initialEvents]);
  const categories = useMemo(() => [...new Set(initialEvents.map((e) => e.category))], [initialEvents]);
  const filtered = useMemo(() => events.filter((e) => matches(e, f)).sort((a, b) => b.startDate.localeCompare(a.startDate)), [events, f]);
  const recent = useMemo(() => {
    const past = filtered.filter((e) => e.startDate <= today);
    return (past.length ? past : filtered).slice(0, 4);
  }, [filtered, today]);
  const rows = variant === "home" ? filtered.slice(0, 10) : filtered;
  const open = events.find((e) => e.id === openId) ?? null;
  const onOpen = useCallback((e: EventView) => setOpenId(e.id), []);
  const onClose = useCallback(() => setOpenId(null), []);
  const onUpdate = useCallback((u: EventView) => setEvents((list) => list.map((e) => (e.id === u.id ? u : e))), []);

  const range = recent.length ? `${recent[recent.length - 1].cote} — ${recent[0].cote.replace(/^N° \d{4}-/, "")}` : "—";
  const empty = (
    <p className="border-b border-line py-12 text-center font-serif text-[22px] italic text-stone">
      Aucune archive ne correspond à ces critères.{" "}
      <button type="button" onClick={() => setFilters({ ...EMPTY_FILTERS, view: f.view })} className="not-italic text-blue underline underline-offset-4">
        Réinitialiser
      </button>
    </p>
  );

  const tabs = (
    <div role="tablist" aria-label="Lieux de l'IFT" className="flex gap-6 overflow-x-auto text-[14px] text-stone md:gap-[26px]">
      {[{ space: "" as const, name: "Tous" }, ...VENUES].map((v) => (
        <button key={v.space || "tous"} role="tab" type="button" aria-selected={f.space === v.space} onClick={() => setFilters({ space: v.space })} className="shrink-0 border-b border-transparent py-1 transition-colors hover:text-ink aria-selected:border-ink aria-selected:text-ink">
          {v.name}
        </button>
      ))}
    </div>
  );

  const selects = (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <Select label="Année" value={f.year} onChange={(v) => setFilters({ year: v })}>
        <option value="">Toutes</option>
        {years.map((y) => <option key={y} value={y}>{y}</option>)}
      </Select>
      <Select label="Pôle" value={f.category} onChange={(v) => setFilters({ category: v as EventCategory | "" })}>
        <option value="">Tous</option>
        {categories.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
      </Select>
      <Select label="Statut" value={f.status} onChange={(v) => setFilters({ status: v as EventStatus | "" })}>
        <option value="">Tous</option>
        {(Object.keys(EVENT_STATUS) as EventStatus[]).map((s) => <option key={s} value={s}>{EVENT_STATUS[s].label}</option>)}
      </Select>
      {variant === "full" && communities.length ? (
        <Select label="Communauté" value={f.community} onChange={(v) => setFilters({ community: v })}>
          <option value="">Toutes</option>
          {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      ) : null}
    </div>
  );

  const viewToggle = (
    <div role="radiogroup" aria-label="Affichage" className="flex gap-5 text-[14px] text-stone">
      {(["liste", "calendrier"] as const).map((v) => (
        <button key={v} type="button" role="radio" aria-checked={f.view === v} onClick={() => setFilters({ view: v })} className="border-b border-transparent py-1 capitalize transition-colors hover:text-ink aria-checked:border-ink aria-checked:text-ink">
          {v}
        </button>
      ))}
    </div>
  );

  return (
    <>
      {variant === "home" ? (
        <>
          <div className="border-t border-line pb-7 pt-6">
            <h2 className="font-serif text-[36px] font-light leading-[40px] tracking-[-0.01em] md:text-[44px] md:leading-[44px]">
              Archives récentes
              <small className="ml-4 whitespace-nowrap align-middle font-mono text-[11.5px] tracking-[0.08em] text-stone">{range}</small>
            </h2>
            <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              {tabs}
              {selects}
            </div>
          </div>
          {recent.length ? (
            <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 xl:grid-cols-4">
              <AnimatePresence mode="popLayout" initial={false}>
                {recent.map((e) => (
                  <motion.div key={e.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35, ease: EASE_OUT }} className="min-w-0">
                    <Card e={e} onOpen={onOpen} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          ) : (
            empty
          )}
        </>
      ) : (
        <div className="flex flex-col gap-4 border-t border-line pb-6 pt-5">
          {tabs}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            {selects}
            <label className="flex w-full items-center gap-2 lg:w-[300px]">
              <span className="sr-only">Rechercher dans les archives</span>
              <input value={f.q} onChange={(e) => setFilters({ q: e.target.value })} placeholder="Titre, lieu, communauté…" className="field" type="search" />
            </label>
          </div>
        </div>
      )}

      <div className={variant === "home" ? "mt-16 md:mt-14" : ""}>
        <div className="flex items-end justify-between gap-4 pb-3">
          <p className="mono-label">
            {variant === "home" ? "Catalogue raisonné · " : ""}
            {filtered.length} fiche{filtered.length > 1 ? "s" : ""}
          </p>
          {viewToggle}
        </div>
        {f.view === "calendrier" ? (
          filtered.length ? <div className="border-t border-line pt-6"><ArchiveCalendar events={filtered} today={today} onOpen={onOpen} /></div> : empty
        ) : rows.length ? (
          <div role="list" className="border-t border-line">
            <div aria-hidden className="hidden h-10 grid-cols-[104px_104px_minmax(0,1fr)_130px_92px] items-center gap-5 border-b border-line font-mono text-[11.5px] uppercase tracking-[0.08em] text-stone md:grid xl:grid-cols-[112px_112px_minmax(0,1fr)_150px_190px_64px_150px]">
              <span>Cote</span><span>Date</span><span>Événement</span><span>Lieu</span><span className="hidden xl:block">Communauté</span><span className="hidden text-right xl:block">Public</span><span>Convention</span>
            </div>
            {rows.map((e) => (
              <button key={e.id} role="listitem" type="button" onClick={() => onOpen(e)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b border-line py-3.5 text-left transition-colors hover:bg-paper-2 md:h-[58px] md:grid-cols-[104px_104px_minmax(0,1fr)_130px_92px] md:gap-5 md:py-0 xl:grid-cols-[112px_112px_minmax(0,1fr)_150px_190px_64px_150px]">
                <span className="mono-label order-1 md:order-none md:text-ink-2">{e.cote}</span>
                <span className="order-2 text-right text-[13.5px] text-stone md:order-none md:text-left">{e.dateLabel}</span>
                <span className="order-3 col-span-2 truncate font-serif text-[21px] leading-[26px] md:order-none md:col-span-1">{e.title}</span>
                <span className="order-4 truncate text-[13.5px] text-stone md:order-none">{e.spaceLabel}</span>
                <span className="hidden truncate text-[13.5px] text-stone xl:block">{e.communities.map((c) => c.name).join(", ") || "—"}</span>
                <span className="hidden text-right font-mono text-[13px] text-ink-2 xl:block">{e.actual ?? "—"}</span>
                <span className="order-5 text-right md:order-none md:text-left"><Status tone={e.convention.tone}>{e.convention.label}</Status></span>
              </button>
            ))}
          </div>
        ) : (
          empty
        )}
        {variant === "home" && filtered.length > rows.length && f.view === "liste" ? (
          <Link href={`/evenements?${toQuery(f)}`} className="mt-6 inline-flex items-center gap-2 border-b border-blue pb-[3px] text-[14.5px] text-blue">
            Voir les {filtered.length} fiches dans les archives <ArrowRight aria-hidden className="size-4" strokeWidth={1.4} />
          </Link>
        ) : null}
      </div>
      <EventDrawer event={open} onClose={onClose} onUpdate={onUpdate} />
    </>
  );
}
