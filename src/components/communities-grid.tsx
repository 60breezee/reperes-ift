import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { COMMUNITY_VISUALS } from "@/lib/community-images";
import { formatNumber } from "@/lib/text";
import type { Community } from "@/lib/types";
import { RevealGrid, RevealItem } from "./reveal";

export interface CommunityStats {
  events: number;
  attendees: number;
  measured: number;
  conventions: number;
}

const figure = "mt-0.5 text-[20px] font-bold leading-[26px] text-blue tabular-nums";
const noFigure = "mt-0.5 text-[13px] leading-[26px] text-stone tabular-nums";

/**
 * Carte d'une communauté : seules les informations enregistrées sont affichées.
 * Avec `stats`, le pied de carte porte les chiffres de suivi ; sans, un simple lien vers la fiche.
 */
export function CommunityCard({ community: c, stats: s, showConventions = false }: { community: Community; stats?: CommunityStats; showConventions?: boolean }) {
  const visual = COMMUNITY_VISUALS[c.slug];
  return (
    <Link href={`/communautes/${c.slug}`} className="community-card group relative isolate flex h-full flex-col overflow-hidden border border-line bg-white px-6 py-6 transition-colors hover:border-ink/40">
      {visual ? (
        <span aria-hidden="true" data-testid="community-visual" className="community-visual">
          <Image src={visual.src} alt="" fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" loading="lazy" className="object-cover" />
        </span>
      ) : null}
      <p className="mono-label">{c.domain}</p>
      <h3 className="mt-2 text-[19px] font-bold leading-[27px] transition-colors group-hover:text-blue">{c.name}</h3>
      {c.description ? <p className="mt-2 line-clamp-3 text-[14px] leading-[22px] text-ink-2">{c.description}</p> : null}
      {c.themes?.length ? (
        <ul aria-label="Thématiques" className="mt-3 flex flex-wrap gap-1.5">
          {c.themes.slice(0, 4).map((t) => (
            <li key={t} className="inline-flex h-6 items-center whitespace-nowrap rounded-card border border-line px-2 text-[11.5px] font-medium text-ink-2">{t}</li>
          ))}
        </ul>
      ) : null}
      {s ? (
        <dl className={`mt-auto grid gap-3 border-t border-line pt-4 ${showConventions ? "grid-cols-3" : "grid-cols-2"}`}>
          <div className="min-w-0">
            <dt className="tabular-nums text-[10px] uppercase tracking-[0.08em] text-stone">Événements</dt>
            <dd className={figure}>{s.events}</dd>
          </div>
          <div className="min-w-0">
            <dt className="tabular-nums text-[10px] uppercase tracking-[0.08em] text-stone">Participants</dt>
            <dd className={s.measured ? figure : noFigure}>{s.measured ? formatNumber(s.attendees) : "Non relevé"}</dd>
          </div>
          {showConventions ? (
            <div className="min-w-0">
              <dt className="tabular-nums text-[10px] uppercase tracking-[0.08em] text-stone">Conventions</dt>
              <dd className={s.conventions ? figure : noFigure}>{s.conventions || "Aucune"}</dd>
            </div>
          ) : null}
        </dl>
      ) : (
        <span className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4 text-[13.5px] font-semibold text-blue">
          Voir la fiche
          <ArrowRight aria-hidden className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-[3px]" strokeWidth={1.8} />
        </span>
      )}
    </Link>
  );
}

const EMPTY_STATS: CommunityStats = { events: 0, attendees: 0, measured: 0, conventions: 0 };

/** Grille des communautés. Sans `stats`, les cartes renvoient simplement à la fiche (page d'accueil). */
export function CommunitiesGrid({ communities, stats, showConventions = false }: { communities: Community[]; stats?: Record<string, CommunityStats>; showConventions?: boolean }) {
  return (
    <RevealGrid as="ul" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {communities.map((c) => (
        <RevealItem as="li" key={c.id} className="min-w-0">
          <CommunityCard community={c} stats={stats ? (stats[c.id] ?? EMPTY_STATS) : undefined} showConventions={showConventions} />
        </RevealItem>
      ))}
    </RevealGrid>
  );
}
