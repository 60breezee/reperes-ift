"use client";

import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { EASE_OUT } from "@/lib/motion";
import { NEW_EVENT_EVENT } from "./forms/event-form";
import { AdminGate, AdminStatus } from "./admin";
import { MemorySearch } from "./memory-search";

const NAV = [
  { href: "/", label: "Tableau de bord" },
  { href: "/evenements", label: "Événements" },
  { href: "/communautes", label: "Communautés" },
  { href: "/conventions", label: "Conventions" },
  { href: "/impact", label: "Impact & comptes rendus" },
  { href: "/notion", label: "Notion" },
];

function isActive(pathname: string, href: string) {
  if (href === "/impact" && pathname.startsWith("/documents")) return true;
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function NavLinks({ pathname, id, compact }: { pathname: string; id: string; compact?: boolean }) {
  return NAV.map((item) => {
    const active = isActive(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`relative flex shrink-0 items-center whitespace-nowrap text-[14px] font-medium text-[#475569] transition-colors hover:text-blue aria-[current=page]:font-semibold aria-[current=page]:text-blue ${compact ? "h-11 px-1" : "h-16 px-3"}`}
      >
        {item.label}
        {active ? (
          <motion.span layoutId={id} transition={{ duration: 0.35, ease: EASE_OUT }} className={`absolute bottom-0 h-[2.5px] rounded-t-[3px] bg-blue ${compact ? "inset-x-1" : "inset-x-3"}`} />
        ) : null}
      </Link>
    );
  });
}

/** CTA principal : ouvre le formulaire de création d'un événement. */
function NewEventCta() {
  const pathname = usePathname();
  return (
    <AdminGate>
    <Link
      href="/evenements?nouveau=1"
      aria-label="Nouvel événement"
      onClick={(e) => {
        if (pathname === "/evenements") {
          e.preventDefault();
          window.dispatchEvent(new Event(NEW_EVENT_EVENT));
        }
      }}
      className="inline-flex h-[38px] items-center justify-center gap-[7px] whitespace-nowrap rounded-[10px] bg-blue px-3 text-[13.5px] font-semibold text-white shadow-[0_1px_2px_rgba(36,63,122,.25)] transition-[background-color,transform] duration-150 hover:bg-blue-hover active:scale-[0.98] sm:px-[15px]"
    >
      <Plus aria-hidden className="size-4" strokeWidth={1.9} />
      <span className="hidden sm:inline">Nouvel événement</span>
    </Link>
    </AdminGate>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-5 md:px-10 min-[1360px]:gap-7">
        <Link href="/" className="flex shrink-0 items-center gap-3" aria-label={`${BRAND.name} — ${BRAND.institution}, tableau de bord`}>
          <Image src={BRAND.logoCompact.src} alt={BRAND.logoCompact.alt} width={BRAND.logoCompact.width} height={BRAND.logoCompact.height} priority className="h-10 w-auto" />
          <span aria-hidden className="h-7 w-px bg-[#E2E8F0]" />
          <span className="text-[15px] font-bold tracking-[-0.01em]">{BRAND.name}</span>
        </Link>
        <nav aria-label="Navigation principale" className="ml-1.5 hidden h-16 items-center gap-0.5 min-[1360px]:flex">
          <NavLinks pathname={pathname} id="nav-desktop" />
        </nav>
        <div className="ml-auto flex items-center gap-2.5">
          <MemorySearch />
          <NewEventCta />
          <AdminStatus />
        </div>
      </div>
      <div className="relative min-[1360px]:hidden">
        <nav aria-label="Navigation principale (mobile)" className="flex gap-5 overflow-x-auto border-t border-[#E2E8F0] px-5 pr-12 md:px-10">
          <NavLinks pathname={pathname} id="nav-mobile" compact />
        </nav>
        {/* Indice de défilement : les rubriques continuent à droite. */}
        <span aria-hidden className="pointer-events-none absolute inset-y-px right-0 w-12 bg-gradient-to-l from-white to-transparent" />
      </div>
    </header>
  );
}
