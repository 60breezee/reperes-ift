import Link from "next/link";
import type { Community } from "@/lib/types";
import { RevealGrid, RevealItem } from "./reveal";

/** Grille à filets des organisations partenaires : seules les informations connues sont affichées. */
export function CommunitiesGrid({ communities, eventCounts }: { communities: Community[]; eventCounts: Record<string, number> }) {
  return (
    <RevealGrid as="ul" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {communities.map((c) => {
        const count = eventCounts[c.id] ?? c.eventsCount;
        return (
          <RevealItem as="li" key={c.id} className="min-w-0">
            <Link href={`/communautes/${c.slug}`} className="group flex h-full flex-col border border-line bg-white px-6 py-6 transition-colors hover:border-ink/40">
              <p className="mono-label">{c.domain}</p>
              <h3 className="mt-2 text-[19px] font-bold leading-[27px] transition-colors group-hover:text-blue">{c.name}</h3>
              <p className="mt-2 line-clamp-3 text-[14px] leading-[22px] text-ink-2">{c.description}</p>
              {count > 0 ? (
                <div className="mt-auto border-t border-line pt-4 text-[13px] text-ink-2">
                  <b className="mr-2 text-[22px] font-bold leading-none text-blue">{count}</b>
                  événement{count > 1 ? "s" : ""} à l&apos;IFT
                </div>
              ) : null}
            </Link>
          </RevealItem>
        );
      })}
    </RevealGrid>
  );
}
