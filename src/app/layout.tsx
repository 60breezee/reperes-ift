import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import { BRAND } from "@/lib/brand";
import { DEMO_LABEL } from "@/lib/demo-data";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], style: ["normal"] });

export const metadata: Metadata = {
  title: { default: `${BRAND.name} — ${BRAND.subtitle}`, template: `%s · ${BRAND.name}` },
  description: `${BRAND.tagline} Archives des événements, communautés partenaires et conventions, synchronisées avec Notion.`,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${geist.variable} ${geistMono.variable} ${newsreader.variable}`}>
      <body className="min-h-dvh bg-bg text-fg">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2">
          Aller au contenu
        </a>
        <SiteHeader />
        <main id="contenu" className="mx-auto w-full max-w-[1200px] px-5 py-8 md:px-10 md:py-10">
          {children}
        </main>
        <footer className="mx-auto flex w-full max-w-[1200px] flex-wrap justify-between gap-2 border-t border-line px-5 py-6 text-xs text-muted md:px-10">
          <span>
            {BRAND.name} · {BRAND.subtitle}
          </span>
          <span>{DEMO_LABEL} : informations illustratives construites sur la programmation publique de l&apos;IFT.</span>
        </footer>
      </body>
    </html>
  );
}
