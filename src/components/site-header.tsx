"use client";

import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { EASE_OUT } from "@/lib/motion";
import { NEW_EVENT_EVENT } from "./forms/event-form";
import { AdminGate, AdminStatus, useAdmin } from "./admin";
import { MemorySearch } from "./memory-search";

type NavItem = { href: string; label: string; scope?: "account" | "admin" };

/**
 * Rubriques, dans l'ordre du menu : l'espace de travail, ce qui se gère au quotidien, les résultats,
 * la synchronisation, puis la présentation du portail. Celles de l'espace de gestion ne sont proposées
 * qu'aux comptes (« account ») ou à l'administration (« admin ») ; un visiteur garde les quatre rubriques
 * publiques dans le même ordre. Le serveur les protège de toute façon.
 */
const NAV: NavItem[] = [
  { href: "/gestion", label: "Tableau de bord", scope: "account" },
  { href: "/communautes", label: "Communautés" },
  { href: "/evenements", label: "Événements" },
  { href: "/conventions", label: "Conventions", scope: "admin" },
  { href: "/impact", label: "Impact" },
  { href: "/notion", label: "Notion", scope: "admin" },
  { href: "/a-propos", label: "À propos" },
];

function isActive(pathname: string, href: string) {
  if (href === "/impact" && pathname.startsWith("/documents")) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ pathname, id, compact }: { pathname: string; id: string; compact?: boolean }) {
  const { admin, manager } = useAdmin();
  return NAV.filter((item) => !item.scope || admin || (item.scope === "account" && manager)).map((item) => {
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
          <motion.span layoutId={id} transition={{ duration: 0.35, ease: EASE_OUT }} className={`absolute bottom-0 h-[2.5px] rounded-t-[2px] bg-blue ${compact ? "inset-x-1" : "inset-x-3"}`} />
        ) : null}
      </Link>
    );
  });
}

/** CTA principal : ouvre le formulaire de création d'un événement. */
function NewEventCta() {
  const pathname = usePathname();
  return (
    <AdminGate scope="manager">
    <Link
      href="/evenements?nouveau=1"
      aria-label="Nouvel événement"
      onClick={(e) => {
        if (pathname === "/evenements") {
          e.preventDefault();
          window.dispatchEvent(new Event(NEW_EVENT_EVENT));
        }
      }}
      className="inline-flex h-[38px] items-center justify-center gap-[7px] whitespace-nowrap rounded-[2px] bg-blue px-3 text-[13.5px] font-semibold text-white shadow-[0_1px_2px_rgba(36,63,122,.25)] transition-[background-color,transform] duration-150 hover:bg-blue-hover active:scale-[0.98] sm:px-[15px]"
    >
      <Plus aria-hidden className="size-4" strokeWidth={1.9} />
      <span className="hidden sm:inline">Nouvel événement</span>
    </Link>
    </AdminGate>
  );
}

/** Rappel affiché tant que le compte n'a pas accepté les conditions ou remplacé son mot de passe provisoire. */
function PendingBanner() {
  const { session } = useAdmin();
  const pathname = usePathname();
  if (!session.pending || pathname === "/compte") return null;
  return (
    <p role="status" className="border-t border-[#E2E8F0] bg-[#EEF2FA] px-5 py-2 text-center text-[13px] leading-[19px] text-ink md:px-10">
      {session.pending === "consent" ? "Votre compte attend votre accord sur les conditions d'utilisation." : "Votre mot de passe provisoire doit être remplacé."}{" "}
      <Link href="/compte" className="font-semibold text-blue underline underline-offset-2">Activer mon compte</Link>
    </p>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const { session } = useAdmin();
  // Un visiteur n'a que les rubriques publiques : elles tiennent sur une ligne dès 1024 px.
  const account = Boolean(session.user);
  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-5 md:px-10 min-[1360px]:gap-7">
        <Link href="/" className="flex shrink-0 items-center" aria-label={`${BRAND.name}, accueil`}>
          <Image src={BRAND.logo.src} alt={BRAND.logo.alt} width={BRAND.logo.width} height={BRAND.logo.height} priority unoptimized className="h-8 w-auto" />
        </Link>
        <nav aria-label="Navigation principale" className={`ml-1.5 hidden h-16 items-center gap-0.5 ${account ? "min-[1360px]:flex" : "lg:flex"}`}>
          <NavLinks pathname={pathname} id="nav-desktop" />
        </nav>
        <div className="ml-auto flex items-center gap-2.5">
          <MemorySearch />
          <NewEventCta />
          <AdminStatus />
        </div>
      </div>
      <div className={`relative ${account ? "min-[1360px]:hidden" : "lg:hidden"}`}>
        <nav aria-label="Navigation principale (mobile)" className="flex gap-5 overflow-x-auto border-t border-[#E2E8F0] px-5 pr-12 md:px-10">
          <NavLinks pathname={pathname} id="nav-mobile" compact />
        </nav>
        {/* Indice de défilement : les rubriques continuent à droite. */}
        <span aria-hidden className="pointer-events-none absolute inset-y-px right-0 w-12 bg-gradient-to-l from-white to-transparent" />
      </div>
      <PendingBanner />
    </header>
  );
}
