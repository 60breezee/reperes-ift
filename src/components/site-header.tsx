"use client";

import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { EASE_OUT } from "@/lib/motion";
import { MemorySearch } from "./memory-search";

const NAV = [
  { href: "/", label: "Accueil" },
  { href: "/evenements", label: "Agenda & archives" },
  { href: "/communautes", label: "Communautés" },
  { href: "/documents", label: "Conventions" },
  { href: "/recherche", label: "Recherche" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function NavLinks({ pathname, id }: { pathname: string; id: string }) {
  return NAV.map((item) => {
    const active = isActive(pathname, item.href);
    return (
      <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className="relative shrink-0 py-2 transition-colors hover:text-blue aria-[current=page]:text-ink">
        {item.label}
        {active ? <motion.span layoutId={id} transition={{ duration: 0.35, ease: EASE_OUT }} className="absolute inset-x-0 -bottom-px h-[2px] bg-blue" /> : null}
      </Link>
    );
  });
}

export function SiteHeader({ notionLive }: { notionLive: boolean }) {
  const pathname = usePathname();
  const notionLabel = `Notion · ${notionLive ? "Synchronisé" : "Mode démo"}`;
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <div className="mx-auto flex h-[84px] max-w-[1440px] items-center gap-5 px-gutter lg:h-[96px] xl:gap-8">
        <Link href="/" className="flex shrink-0 items-center gap-5" aria-label={`${BRAND.name} — ${BRAND.institution}, accueil`}>
          <Image src={BRAND.logo.src} alt={BRAND.logo.alt} width={90} height={60} priority className="h-[60px] w-auto" />
          <span aria-hidden className="hidden h-10 w-px bg-line sm:block xl:hidden 2xl:block" />
          <span className="hidden flex-col leading-none sm:flex xl:hidden 2xl:flex">
            <span className="text-[19px] font-bold tracking-[-0.01em]">{BRAND.name}</span>
            <span className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-stone">{BRAND.subtitle}</span>
          </span>
        </Link>
        <nav aria-label="Navigation principale" className="hidden items-center gap-6 text-[14px] font-medium text-ink-2 xl:flex 2xl:gap-8">
          <NavLinks pathname={pathname} id="nav-desktop" />
        </nav>
        <div className="ml-auto flex items-center gap-3 2xl:gap-4">
          <Link href="/notion" className="flex h-10 items-center gap-2 whitespace-nowrap border border-line px-3 text-[12.5px] font-medium text-ink-2 transition-colors hover:border-blue hover:text-blue" aria-label={notionLabel}>
            <span aria-hidden className={`size-1.5 rounded-full ${notionLive ? "bg-ok" : "bg-warn"}`} />
            <span className="hidden sm:inline 2xl:hidden">Notion</span>
            <span className="hidden 2xl:inline">{notionLabel}</span>
          </Link>
          <MemorySearch />
          <Link href="/recherche#depot" className="hidden h-10 items-center whitespace-nowrap rounded-card bg-blue px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-blue-hover lg:inline-flex">
            Déposer un document
          </Link>
        </div>
      </div>
      <nav aria-label="Navigation principale (mobile)" className="flex gap-6 overflow-x-auto border-t border-line px-gutter text-[14px] font-medium text-ink-2 xl:hidden">
        <NavLinks pathname={pathname} id="nav-mobile" />
      </nav>
    </header>
  );
}
