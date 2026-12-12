"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND } from "@/lib/brand";

const NAV = [
  { href: "/", label: "Tableau de bord" },
  { href: "/evenements", label: "Archives" },
  { href: "/communautes", label: "Communautés" },
  { href: "/documents", label: "Documents" },
  { href: "/recherche", label: "Recherche" },
  { href: "/notion", label: "Notion" },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-3 px-5 py-4 md:flex-row md:items-center md:justify-between md:px-10">
        <Link href="/" className="flex items-center gap-3">
          <span aria-hidden className="grid size-8 place-items-center rounded bg-brand font-serif text-[20px] text-white">
            {BRAND.monogram}
          </span>
          <span className="leading-tight">
            <span className="block font-serif text-[19px]">{BRAND.name}</span>
            <span className="block text-xs text-muted">{BRAND.subtitle}</span>
          </span>
        </Link>
        <nav aria-label="Navigation principale" className="-mx-1 flex gap-1 overflow-x-auto">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded-control px-3 py-2 font-medium transition-colors duration-150 ${
                  active ? "bg-accent-soft text-accent" : "text-fg-2 hover:bg-surface-2"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
