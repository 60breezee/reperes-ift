"use client";

import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { filterCommunities } from "@/lib/repository/filters";
import { isTechCommunity } from "@/lib/tech";
import { normalize } from "@/lib/text";
import type { Community } from "@/lib/types";
import { CommunityCard, type CommunityStats } from "./communities-grid";

export interface DirectoryFilters {
  q: string;
  domain: string;
  theme: string;
}

const EMPTY: DirectoryFilters = { q: "", domain: "", theme: "" };

/** L'adresse porte les filtres : ?q=…&domaine=…&theme=… */
function fromQuery(params: URLSearchParams): DirectoryFilters {
  return { q: params.get("q") ?? "", domain: params.get("domaine") ?? "", theme: params.get("theme") ?? "" };
}

function toQuery(f: DirectoryFilters): string {
  const params = new URLSearchParams();
  if (f.q.trim()) params.set("q", f.q.trim());
  if (f.domain) params.set("domaine", f.domain);
  if (f.theme) params.set("theme", f.theme);
  return params.toString();
}

/** Valeurs distinctes (sans tenir compte de la casse ni des accents), avec leur nombre de communautés. */
function facet(communities: Community[], values: (c: Community) => string[]): { label: string; count: number }[] {
  const byKey = new Map<string, { label: string; count: number }>();
  for (const c of communities) {
    const seen = new Set<string>();
    for (const raw of values(c)) {
      const label = raw.trim();
      const key = normalize(label);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const entry = byKey.get(key);
      if (entry) entry.count += 1;
      else byKey.set(key, { label, count: 1 });
    }
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
}

const chip =
  "inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-card border px-3 text-[13.5px] font-medium transition-colors aria-pressed:border-blue aria-pressed:bg-blue aria-pressed:text-white aria-[pressed=false]:border-line aria-[pressed=false]:bg-white aria-[pressed=false]:text-ink-2 aria-[pressed=false]:hover:border-blue aria-[pressed=false]:hover:text-blue";

function Chips({ label, all, options, value, onChange }: { label: string; all: string; options: { label: string; count: number }[]; value: string; onChange: (v: string) => void }) {
  const selected = normalize(value);
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <span className="tabular-nums text-[10.5px] uppercase tracking-[0.1em] text-stone">{label}</span>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!value} onClick={() => onChange("")} className={chip}>{all}</button>
        {options.map((o) => (
          <button key={o.label} type="button" aria-pressed={normalize(o.label) === selected} onClick={() => onChange(normalize(o.label) === selected ? "" : o.label)} className={chip}>
            {o.label} <span className="tabular-nums opacity-70">{o.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Annuaire des communautés : recherche et filtres par domaine et par thématique. Il ne reçoit que
 * les fiches déjà limitées au périmètre du demandeur ; la recherche ne porte donc que sur ce qu'il peut lire.
 */
export function CommunityDirectory({
  communities,
  stats,
  showConventions = false,
  initialFilters = EMPTY,
}: {
  communities: Community[];
  stats: Record<string, CommunityStats>;
  showConventions?: boolean;
  initialFilters?: DirectoryFilters;
}) {
  const [f, setF] = useState<DirectoryFilters>(initialFilters);

  const setFilters = (patch: Partial<DirectoryFilters>) => {
    const next = { ...f, ...patch };
    setF(next);
    const qs = toQuery(next);
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };

  // Retour / Avancer du navigateur : les filtres suivent l'adresse.
  useEffect(() => {
    const onPop = () => setF(fromQuery(new URLSearchParams(window.location.search)));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const domains = useMemo(() => facet(communities, (c) => [c.domain]), [communities]);
  const themes = useMemo(() => facet(communities, (c) => c.themes ?? []), [communities]);
  const shown = useMemo(() => {
    const list = filterCommunities(communities, { q: f.q, domain: f.domain || undefined, theme: f.theme || undefined });
    // Communautés tech d'abord, puis les autres partenaires (culture, enseignement supérieur…).
    return [...list.filter(isTechCommunity), ...list.filter((c) => !isTechCommunity(c))];
  }, [communities, f]);
  const filtering = Boolean(f.q.trim() || f.domain || f.theme);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6 border-y border-line py-6" role="search" aria-label="Rechercher dans l'annuaire">
        <label className="flex min-w-0 max-w-[560px] flex-col gap-1.5">
          <span className="tabular-nums text-[10.5px] uppercase tracking-[0.1em] text-stone">Recherche</span>
          <span className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone" strokeWidth={1.8} />
            <input
              type="search"
              value={f.q}
              onChange={(e) => setFilters({ q: e.target.value })}
              placeholder="Nom, domaine, technologie, thématique…"
              aria-label="Rechercher une communauté"
              className="h-12 w-full rounded-card border border-line bg-white pl-9 pr-3 text-[15px] text-ink outline-none transition-[border-color,box-shadow] placeholder:text-stone hover:border-ink/40 focus:border-line focus-visible:shadow-[inset_0_-2px_0_0_var(--blue)]"
            />
          </span>
        </label>
        {domains.length > 1 ? <Chips label="Domaine" all="Tous les domaines" options={domains} value={f.domain} onChange={(v) => setFilters({ domain: v })} /> : null}
        {themes.length ? <Chips label="Technologie ou thématique" all="Toutes" options={themes} value={f.theme} onChange={(v) => setFilters({ theme: v })} /> : null}
      </div>

      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[13.5px] text-ink-2">
        <p role="status" aria-live="polite">
          {filtering ? `${shown.length} communauté${shown.length > 1 ? "s" : ""} sur ${communities.length}` : `${communities.length} communauté${communities.length > 1 ? "s" : ""}`}
        </p>
        {filtering ? (
          <button type="button" onClick={() => setFilters(EMPTY)} className="font-semibold text-blue underline-offset-4 hover:underline">
            Effacer les filtres
          </button>
        ) : null}
      </div>

      {shown.length ? (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => (
            <li key={c.id} className="min-w-0">
              <CommunityCard community={c} stats={stats[c.id]} showConventions={showConventions} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="border border-dashed border-line-strong bg-white px-6 py-14 text-center">
          <p className="text-[16px] font-semibold text-ink">Aucune communauté ne correspond à cette recherche.</p>
          <p className="mt-1 text-[14px] text-ink-2">Essayez un autre mot ou retirez un filtre.</p>
          <button type="button" onClick={() => setFilters(EMPTY)} className="mt-5 inline-flex h-10 items-center rounded-card border border-line-strong bg-white px-4 text-[13.5px] font-semibold text-ink transition-colors hover:border-blue hover:text-blue">
            Réinitialiser les filtres
          </button>
        </div>
      )}
    </div>
  );
}
