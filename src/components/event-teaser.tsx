import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import type { EventView } from "@/lib/views";

/** Carte d'annonce d'un événement : visuel, date, lieu, communauté organisatrice et lien vers la fiche. */
export function EventTeaser({ event: e, showYear = false }: { event: EventView; showYear?: boolean }) {
  const tag = showYear ? e.dateTag.replace(/^(\d+ \S+)/, `$1 ${e.year}`) : e.dateTag;
  const organisers = e.communities.map((c) => c.name).join(", ");
  return (
    <Link href={`/evenements/${e.slug}`} className="group flex h-full min-w-0 flex-col border border-line bg-white transition-colors duration-200 hover:border-ink/40">
      <span className="relative block aspect-[3/2] w-full overflow-hidden bg-surface">
        <Image
          src={e.image.src}
          alt=""
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="photo object-cover transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.03]"
        />
      </span>
      <span className="flex flex-1 flex-col px-5 pb-5 pt-4">
        <span className="tabular-nums text-[12px] font-medium uppercase tracking-[0.06em] text-blue">{tag}</span>
        <span className="mt-2.5 text-[18px] font-bold leading-[26px] tracking-[-0.01em] text-ink transition-colors group-hover:text-blue">{e.title}</span>
        {e.place ? (
          <span className="mt-2 flex min-w-0 items-center gap-1.5 text-[13.5px] text-ink-2">
            <MapPin aria-hidden className="size-3.5 shrink-0 text-stone" strokeWidth={1.8} />
            <span className="truncate">{e.place}</span>
          </span>
        ) : null}
        {organisers ? <span className="mt-1 line-clamp-2 text-[13.5px] leading-[20px] text-ink-2">Avec {organisers}</span> : null}
        <span className="mt-auto flex items-center justify-between gap-3 pt-5 text-[13.5px] font-semibold text-blue">
          Voir l&apos;événement
          <ArrowRight aria-hidden className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-[3px]" strokeWidth={1.8} />
        </span>
      </span>
    </Link>
  );
}
