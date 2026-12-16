import Image from "next/image";
import Link from "next/link";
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

/** Grille à filets des communautés : seules les informations enregistrées sont affichées. */
export function CommunitiesGrid({ communities, stats, showConventions = false }: { communities: Community[]; stats: Record<string, CommunityStats>; showConventions?: boolean }) {
  return (
    <RevealGrid as="ul" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {communities.map((c) => {
        const s = stats[c.id] ?? { events: 0, attendees: 0, measured: 0, conventions: 0 };
        const visual = COMMUNITY_VISUALS[c.slug];
        return (
          <RevealItem as="li" key={c.id} className="min-w-0">
            <Link href={`/communautes/${c.slug}`} className="community-card group relative isolate flex h-full flex-col overflow-hidden border border-line bg-white px-6 py-6 transition-colors hover:border-ink/40">
              {visual ? (
                <span aria-hidden="true" data-testid="community-visual" className="community-visual">
                  <Image src={visual.src} alt="" fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" loading="lazy" className="object-cover" />
                </span>
              ) : null}
              <p className="mono-label">{c.domain}</p>
              <h3 className="mt-2 text-[19px] font-bold leading-[27px] transition-colors group-hover:text-blue">{c.name}</h3>
              {c.description ? <p className="mt-2 line-clamp-3 text-[14px] leading-[22px] text-ink-2">{c.description}</p> : null}
              <dl className={`mt-auto grid gap-3 border-t border-line pt-4 ${showConventions ? "grid-cols-3" : "grid-cols-2"}`}>
                <div className="min-w-0">
                  <dt className="tabular-nums text-[10px] uppercase tracking-[0.08em] text-stone">Événements</dt>
                  <dd className="mt-0.5 text-[20px] font-bold leading-[26px] text-blue tabular-nums">{s.events}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="tabular-nums text-[10px] uppercase tracking-[0.08em] text-stone">Participants</dt>
                  <dd className={`mt-0.5 tabular-nums ${s.measured ? "text-[20px] font-bold leading-[26px] text-blue" : "text-[13px] leading-[26px] text-stone"}`}>{s.measured ? formatNumber(s.attendees) : "Non relevé"}</dd>
                </div>
                {showConventions ? (
                  <div className="min-w-0">
                    <dt className="tabular-nums text-[10px] uppercase tracking-[0.08em] text-stone">Conventions</dt>
                    <dd className={`mt-0.5 tabular-nums ${s.conventions ? "text-[20px] font-bold leading-[26px] text-blue" : "text-[13px] leading-[26px] text-stone"}`}>{s.conventions || "Aucune"}</dd>
                  </div>
                ) : null}
              </dl>
            </Link>
          </RevealItem>
        );
      })}
    </RevealGrid>
  );
}
