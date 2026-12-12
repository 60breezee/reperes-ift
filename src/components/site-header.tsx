"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { MemorySearch } from "./memory-search";

const NAV = [
  { href: "/", label: "Collection" },
  { href: "/evenements", label: "Archives" },
  { href: "/communautes", label: "Communautés" },
  { href: "/documents", label: "Conventions" },
  { href: "/notion", label: "Notion" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function SiteHeader({ notionLive }: { notionLive: boolean }) {
  const pathname = usePathname();
  const links = NAV.map((item) => (
    <Link key={item.href} href={item.href} aria-current={isActive(pathname, item.href) ? "page" : undefined} className="rule-link shrink-0 py-1.5 transition-colors hover:text-ink aria-[current=page]:text-ink">
      {item.label}
    </Link>
  ));
  return (
    <header className="relative z-30">
      <div className="flex h-[72px] items-center gap-6 px-gutter lg:h-[88px] lg:gap-8 2xl:gap-14">
        <Link href="/" className="flex shrink-0 items-center gap-4 xl:gap-5" aria-label={`${BRAND.name} — ${BRAND.institution}, accueil`}>
          <Image src={BRAND.logo.src} alt={BRAND.logo.alt} width={90} height={60} priority className="hidden h-[60px] w-auto lg:block" />
          <span aria-hidden className="hidden h-11 w-px bg-line-strong lg:block" />
          <span className="flex flex-col leading-none">
            <span className="font-serif text-[28px] font-medium leading-none tracking-[0.005em] lg:text-[30px]">{BRAND.name}</span>
            <span className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-stone lg:text-[10px]">{BRAND.subtitle}</span>
          </span>
        </Link>
        <nav aria-label="Navigation principale" className="hidden gap-6 text-[14px] text-ink-2 lg:flex 2xl:gap-8">
          {links}
        </nav>
        <div className="ml-auto flex items-center gap-5 2xl:gap-7">
          <MemorySearch />
          <Link href="/notion" className="flex items-center gap-2 whitespace-nowrap text-[12.5px] text-ink-2 hover:text-ink">
            <span aria-hidden className={`size-1.5 rounded-full ${notionLive ? "bg-ok" : "bg-warn"}`} />
            <span className="hidden sm:inline">Notion · {notionLive ? "Synchronisé" : "Mode démo"}</span>
            <span className="sr-only sm:hidden">Notion · {notionLive ? "Synchronisé" : "Mode démo"}</span>
          </Link>
        </div>
      </div>
      <nav aria-label="Navigation principale (mobile)" className="flex gap-6 overflow-x-auto border-b border-line px-gutter pb-2 text-[14px] text-ink-2 lg:hidden">
        {links}
      </nav>
    </header>
  );
}
