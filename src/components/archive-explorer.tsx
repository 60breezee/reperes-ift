"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EventFormSheet, useNewEventRequest, type CommunityOption } from "./forms/event-form";
import { CATEGORY_LABELS, EVENT_STATUS, SPACES } from "@/lib/labels";
import { EASE_OUT } from "@/lib/motion";
import type { EventCategory, EventStatus, IftSpace } from "@/lib/types";
import type { EventView } from "@/lib/views";
import { ArchiveCalendar } from "./archive-calendar";
import { EventCard } from "./event-card";
import { EventDrawer } from "./event-drawer";
import { Status } from "./ui";

export type ArchiveView = "cartes" | "liste" | "calendrier";

export interface ArchiveFilters {
  /** « tech » : numérique et communautés tech ; vide : toute la programmation. */
  scope: "tech" | "";
  space: IftSpace | "";
  year: string;
  /** Mois affiché (« 2026-12 »), vide pour toute la période. */
  month: string;
  category: EventCategory | "";
  status: EventStatus | "";
  community: string;
  q: string;
  view: ArchiveView;
}

export const EMPTY_FILTERS: ArchiveFilters = { scope: "", space: "", year: "", month: "", category: "", status: "", community: "", q: "", view: "cartes" };

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthName(month: string) {
  return MONTHS[Number(month.slice(5, 7)) - 1];
}

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function matches(e: EventView, f: ArchiveFilters) {
  if (f.scope === "tech" && !e.isTech) return false;
  if (f.space && e.space !== f.space) return false;
  if (f.year && String(e.year) !== f.year) return false;
  if (f.month && !(e.startDate.slice(0, 7) <= f.month && e.endDate.slice(0, 7) >= f.month)) return false;
  if (f.category && e.category !== f.category) return false;
  if (f.status && e.status !== f.status) return false;
  if (f.community && !e.communities.some((c) => c.id === f.community)) return false;
  if (f.q) {
    const hay = fold(`${e.title} ${e.summary} ${e.venue} ${e.spaceLabel} ${e.communities.map((c) => c.name).join(" ")}`);
    if (!fold(f.q).split(/\s+/).every((t) => hay.includes(t))) return false;
  }
  return true;
}

function toQuery(f: ArchiveFilters) {
  const p = new URLSearchParams();
  if (f.scope === "") p.set("programme", "tout");
  if (f.month) p.set("mois", f.month);
  if (f.space) p.set("espace", f.space);
  if (f.year) p.set("annee", f.year);
  if (f.category) p.set("categorie", f.category);
  if (f.status) p.set("statut", f.status);
  if (f.community) p.set("communaute", f.community);
  if (f.q) p.set("q", f.q);
  if (f.view !== "cartes") p.set("vue", f.view);
  return p.toString();
}

const ALLOWED_VIEWS: ArchiveView[] = ["cartes", "liste", "calendrier"];

/** Filtres lus dans l'adresse (même format que toQuery). */
export function fromQuery(p: URLSearchParams): ArchiveFilters {
  const view = p.get("vue") as ArchiveView | null;
  return {
    scope: p.get("programme") === "tout" ? "" : "tech",
    space: (p.get("espace") ?? "") as IftSpace | "",
    year: p.get("annee") ?? "",
    month: p.get("mois") ?? "",
    category: (p.get("categorie") ?? "") as EventCategory | "",
    status: (p.get("statut") ?? "") as EventStatus | "",
    community: p.get("communaute") ?? "",
    q: p.get("q") ?? "",
    view: view && ALLOWED_VIEWS.includes(view) ? view : "cartes",
  };
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="tabular-nums text-[10.5px] uppercase tracking-[0.1em] text-stone">{label}</span>
      <span className="relative">
        <select value={value} onChange={(e) => onChange(e.target.value)} className="h-11 w-full cursor-pointer appearance-none rounded-card border border-line bg-white pl-3 pr-9 text-[14px] font-medium text-ink outline-none transition-[border-color,box-shadow] hover:border-ink/40 focus:border-line focus-visible:shadow-[inset_0_-2px_0_0_var(--blue)]">
          {children}
        </select>
        <ChevronRight aria-hidden className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 rotate-90 text-stone" strokeWidth={1.8} />
      </span>
    </label>
  );
}

/** Navigation mensuelle : « < NOVEMBRE | DÉCEMBRE 2026 | JANVIER > ». */
function MonthNav({ month, onChange, dir }: { month: string; onChange: (m: string, dir: number) => void; dir: number }) {
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const side = "flex items-center gap-2 tabular-nums text-[12px] uppercase tracking-[0.1em] text-stone transition-colors hover:text-blue";
  return (
    <nav aria-label="Navigation par mois" className="flex items-center justify-between gap-3 border-y border-line bg-white px-2 py-3 sm:justify-center sm:gap-0">
      <button type="button" onClick={() => onChange(prev, -1)} className={side} aria-label={`Mois précédent : ${monthName(prev)} ${prev.slice(0, 4)}`}>
        <ChevronLeft aria-hidden className="size-4" strokeWidth={1.8} />
        <span className="hidden sm:inline">{monthName(prev)}</span>
      </button>
      <span aria-hidden className="mx-6 hidden h-5 w-px bg-line sm:block" />
      <span className="relative h-7 w-[220px] overflow-hidden text-center" aria-live="polite">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.span
            key={month}
            custom={dir}
            initial={{ opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -24 }}
            transition={{ duration: 0.32, ease: EASE_OUT }}
            className="absolute inset-0 tabular-nums text-[15px] font-semibold uppercase leading-7 tracking-[0.12em] text-blue"
          >
            {monthName(month)} {month.slice(0, 4)}
          </motion.span>
        </AnimatePresence>
      </span>
      <span aria-hidden className="mx-6 hidden h-5 w-px bg-line sm:block" />
      <button type="button" onClick={() => onChange(next, 1)} className={side} aria-label={`Mois suivant : ${monthName(next)} ${next.slice(0, 4)}`}>
        <span className="hidden sm:inline">{monthName(next)}</span>
        <ChevronRight aria-hidden className="size-4" strokeWidth={1.8} />
      </button>
    </nav>
  );
}

/** Onglets à soulignement animé (layoutId). */
function Tabs<T extends string>({ id, label, items, value, onChange, role = "tab" }: { id: string; label: string; items: { value: T; label: string }[]; value: T; onChange: (v: T) => void; role?: "tab" | "radio" }) {
  return (
    <div role={role === "tab" ? "tablist" : "radiogroup"} aria-label={label} className="flex gap-6 overflow-x-auto text-[14px] font-medium text-ink-2">
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value || "tous"}
            type="button"
            role={role}
            aria-selected={role === "tab" ? active : undefined}
            aria-checked={role === "radio" ? active : undefined}
            onClick={() => onChange(it.value)}
            className={`relative shrink-0 py-2 transition-colors hover:text-blue ${active ? "text-ink" : ""}`}
          >
            {it.label}
            {active ? <motion.span layoutId={id} transition={{ duration: 0.35, ease: EASE_OUT }} className="absolute inset-x-0 bottom-0 h-[2px] bg-blue" /> : null}
          </button>
        );
      })}
    </div>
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
  admin,
}: {
  events: EventView[];
  today: string;
  variant: "home" | "full";
  filters?: ArchiveFilters;
  onFiltersChange?: (f: ArchiveFilters) => void;
  communities?: { id: string; name: string }[];
  initialFilters?: Partial<ArchiveFilters>;
  /** Active la saisie : création et mise à jour des événements. */
  admin?: { communities: CommunityOption[]; openNew?: boolean };
}) {
  const events = initialEvents;
  const [local, setLocal] = useState<ArchiveFilters>({ ...EMPTY_FILTERS, ...initialFilters });
  const f = controlled ?? local;
  const [openId, setOpenId] = useState<string | null>(null);
  const [dir, setDir] = useState(1);
  const [creating, setCreating] = useState(Boolean(admin?.openNew));
  const [editing, setEditing] = useState<EventView | null>(null);
  useNewEventRequest(useCallback(() => setCreating(true), []));
  const closeForm = useCallback(() => {
    setCreating(false);
    setEditing(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has("nouveau")) {
      url.searchParams.delete("nouveau");
      window.history.replaceState(null, "", url.pathname + (url.search || ""));
    }
  }, []);
  const onEdit = useCallback((e: EventView) => {
    setOpenId(null);
    setEditing(e);
  }, []);

  /**
   * Met à jour les filtres et l'adresse. Changer de mois, de vue, de programme ou de filtre crée une entrée
   * d'historique (le bouton Retour y revient) ; la frappe dans la recherche remplace l'entrée courante.
   */
  const setFilters = (patch: Partial<ArchiveFilters>) => {
    const next = { ...f, ...patch };
    if (onFiltersChange) onFiltersChange(next);
    else setLocal(next);
    if (variant === "full") {
      const qs = toQuery(next);
      const url = qs ? `?${qs}` : window.location.pathname;
      const typing = Object.keys(patch).length === 1 && "q" in patch;
      if (typing) window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
    }
  };

  // Retour / Avancer du navigateur : les filtres suivent l'adresse.
  useEffect(() => {
    if (variant !== "full" || controlled) return;
    const onPop = () => setLocal(fromQuery(new URLSearchParams(window.location.search)));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [variant, controlled]);

  const years = useMemo(() => [...new Set(initialEvents.map((e) => String(e.year)))].sort().reverse(), [initialEvents]);
  const categories = useMemo(() => [...new Set(initialEvents.map((e) => e.category))].sort((a, b) => CATEGORY_LABELS[a].localeCompare(CATEGORY_LABELS[b], "fr")), [initialEvents]);
  const spaces = useMemo(() => (Object.keys(SPACES) as IftSpace[]).filter((s) => initialEvents.some((e) => e.space === s)), [initialEvents]);
  const filtered = useMemo(() => {
    const list = events.filter((e) => matches(e, f));
    return f.month ? list.sort((a, b) => a.startDate.localeCompare(b.startDate) || (a.startTime ?? "").localeCompare(b.startTime ?? "")) : list.sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [events, f]);
  const limit = variant === "home" ? 8 : filtered.length;
  const shown = filtered.slice(0, limit);
  const open = events.find((e) => e.id === openId) ?? null;
  const onOpen = useCallback((e: EventView) => setOpenId(e.id), []);
  const onClose = useCallback(() => setOpenId(null), []);
  const currentMonth = today.slice(0, 7);

  const reset = () => setFilters({ ...EMPTY_FILTERS, scope: f.scope, month: variant === "home" ? currentMonth : "", view: f.view });
  const empty = (
    <div className="border border-dashed border-line-strong bg-white px-6 py-14 text-center">
      <p className="text-[16px] font-semibold text-ink">Aucun événement ne correspond à ces critères.</p>
      <p className="mt-1 text-[14px] text-ink-2">{f.month ? `Rien de programmé en ${monthName(f.month)} ${f.month.slice(0, 4)} avec ces filtres.` : "Essayez d'élargir la recherche."}</p>
      <button type="button" onClick={reset} className="mt-5 inline-flex h-10 items-center rounded-card border border-line-strong bg-white px-4 text-[13.5px] font-semibold text-ink transition-colors hover:border-blue hover:text-blue">
        Réinitialiser les filtres
      </button>
    </div>
  );

  const filtersRow = (
    <div className={`grid gap-4 ${variant === "full" ? "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.3fr)]" : "sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.6fr]"}`}>
      <Select label="Disciplines" value={f.category} onChange={(v) => setFilters({ category: v as EventCategory | "" })}>
        <option value="">Toutes les disciplines</option>
        {categories.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
      </Select>
      <Select label="Lieu" value={f.space} onChange={(v) => setFilters({ space: v as IftSpace | "" })}>
        <option value="">Tous les lieux</option>
        {spaces.map((s) => <option key={s} value={s}>{SPACES[s].label}</option>)}
      </Select>
      {variant === "full" ? (
        <>
          <Select label="Année" value={f.year} onChange={(v) => setFilters({ year: v, month: "" })}>
            <option value="">Toutes</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
          <Select label="Communauté" value={f.community} onChange={(v) => setFilters({ community: v })}>
            <option value="">Toutes</option>
            {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select label="Statut" value={f.status} onChange={(v) => setFilters({ status: v as EventStatus | "" })}>
            <option value="">Tous</option>
            {(Object.keys(EVENT_STATUS) as EventStatus[]).map((s) => <option key={s} value={s}>{EVENT_STATUS[s].label}</option>)}
          </Select>
        </>
      ) : null}
      <label className={`flex min-w-0 flex-col gap-1.5 ${variant === "home" ? "sm:col-span-2 lg:col-span-1" : "sm:col-span-2 lg:col-span-3 xl:col-span-1"}`}>
        <span className="tabular-nums text-[10.5px] uppercase tracking-[0.1em] text-stone">Recherche</span>
        <span className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone" strokeWidth={1.8} />
          <input value={f.q} onChange={(e) => setFilters({ q: e.target.value })} placeholder="Titre, artiste, lieu, communauté…" aria-label="Rechercher un événement" className="h-11 w-full rounded-card border border-line bg-white pl-9 pr-3 text-[14px] text-ink outline-none transition-[border-color,box-shadow] placeholder:text-stone hover:border-ink/40 focus:border-line focus-visible:shadow-[inset_0_-2px_0_0_var(--blue)]" type="search" />
        </span>
      </label>
    </div>
  );

  const changeMonth = (m: string, d: number) => {
    setDir(d);
    setFilters({ month: m, year: "" });
  };

  const viewTabs = (
    <Tabs<ArchiveView>
      id={`vue-${variant}`}
      label="Affichage"
      role="radio"
      value={f.view}
      onChange={(v) => setFilters({ view: v })}
      items={[{ value: "cartes", label: "Cartes" }, { value: "liste", label: "Liste" }, { value: "calendrier", label: "Calendrier" }]}
    />
  );

  const grid = (
    <motion.div key={`${f.month}|${f.space}|${f.category}|${f.year}|${f.community}|${f.status}`} initial="hidden" animate="shown" variants={{ hidden: {}, shown: { transition: { staggerChildren: 0.06 } } }} className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
      {shown.map((e) => (
        <motion.div key={e.id} variants={{ hidden: { opacity: 0, y: 12 }, shown: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE_OUT } } }} className="min-w-0">
          <EventCard e={e} onOpen={onOpen} showYear={!f.month} />
        </motion.div>
      ))}
    </motion.div>
  );

  const list = (
    <div role="list" className="border-t border-line bg-white">
      <div aria-hidden className="hidden h-11 grid-cols-[132px_minmax(0,1fr)_160px_130px] items-center gap-5 border-b border-line px-4 tabular-nums text-[10.5px] uppercase tracking-[0.1em] text-stone md:grid xl:grid-cols-[150px_minmax(0,1fr)_190px_220px_120px]">
        <span>Date</span><span>Événement</span><span>Lieu</span><span className="hidden xl:block">Communauté</span><span>Statut</span>
      </div>
      {shown.map((e) => (
        <button key={e.id} role="listitem" type="button" onClick={() => onOpen(e)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b border-line px-4 py-3.5 text-left transition-colors hover:bg-surface md:h-[60px] md:grid-cols-[132px_minmax(0,1fr)_160px_130px] md:gap-5 md:py-0 xl:grid-cols-[150px_minmax(0,1fr)_190px_220px_120px]">
          <span className="whitespace-nowrap tabular-nums text-[12px] font-medium uppercase tracking-[0.04em] text-blue">{e.dateTag.split(" · ")[0]} {e.year}</span>
          <span className="order-3 col-span-2 truncate text-[15px] font-semibold leading-[22px] md:order-none md:col-span-1">{e.title}</span>
          <span className="order-4 truncate text-[13.5px] text-ink-2 md:order-none">{e.place}</span>
          <span className="hidden truncate text-[13.5px] text-ink-2 xl:block">{e.communities.map((c) => c.name).join(", ")}</span>
          <span className="order-2 text-right md:order-none md:text-left"><Status tone={e.archive.tone}>{e.archive.label}</Status></span>
        </button>
      ))}
    </div>
  );

  return (
    <>
      {variant === "home" ? (
        <div className="flex flex-col gap-6">
          <MonthNav month={f.month || currentMonth} onChange={changeMonth} dir={dir} />
          {filtersRow}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <Tabs<"tech" | "">
            id="programme-full"
            label="Programme"
            value={f.scope}
            onChange={(v) => setFilters({ scope: v })}
            items={[{ value: "tech", label: "Numérique et communautés tech" }, { value: "", label: "Toute la programmation IFT" }]}
          />
          <Tabs<IftSpace | "">
            id="lieux-full"
            label="Lieux de l'IFT"
            value={f.space}
            onChange={(v) => setFilters({ space: v })}
            items={[{ value: "", label: "Tous" }, ...spaces.map((s) => ({ value: s, label: SPACES[s].label }))]}
          />
          {filtersRow}
          {f.month ? (
            <div className="flex flex-col gap-2">
              <MonthNav month={f.month} onChange={changeMonth} dir={dir} />
              <button type="button" onClick={() => setFilters({ month: "" })} className="self-end text-[13px] font-medium text-ink-2 underline underline-offset-4 hover:text-blue">Toute la période</button>
            </div>
          ) : (
            <button type="button" onClick={() => changeMonth(currentMonth, 1)} className="self-start text-[13px] font-medium text-blue underline underline-offset-4">
              Parcourir mois par mois
            </button>
          )}
        </div>
      )}

      <div className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-2">
          <p className="tabular-nums text-[11px] uppercase tracking-[0.1em] text-stone">
            {filtered.length} événement{filtered.length > 1 ? "s" : ""}
            {f.month ? ` · ${monthName(f.month)} ${f.month.slice(0, 4)}` : ""}
          </p>
          {viewTabs}
        </div>
        <div className="mt-8">
          {f.view === "calendrier" ? (
            filtered.length ? <div className="border border-line bg-white p-5 md:p-8"><ArchiveCalendar events={filtered} today={today} onOpen={onOpen} /></div> : empty
          ) : shown.length ? (
            f.view === "liste" ? list : grid
          ) : (
            empty
          )}
        </div>
        {variant === "home" ? (
          <Link href={`/evenements?${toQuery(f)}`} className="group mt-10 inline-flex items-center gap-2 text-[15px] font-semibold text-blue hover:text-blue-hover">
            {filtered.length > shown.length ? `Voir les ${filtered.length} événements` : "Tout l'agenda et les archives"}
            <ArrowRight aria-hidden className="size-4 transition-transform duration-200 group-hover:translate-x-[3px]" strokeWidth={1.8} />
          </Link>
        ) : null}
      </div>
      <EventDrawer event={open} onClose={onClose} onEdit={admin ? onEdit : undefined} />
      {admin ? <EventFormSheet open={creating || Boolean(editing)} onClose={closeForm} event={editing} communities={admin.communities} today={today} /> : null}
    </>
  );
}
