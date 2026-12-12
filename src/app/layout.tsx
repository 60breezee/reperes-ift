import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import Image from "next/image";
import { MotionProvider } from "@/components/motion-provider";
import { SiteHeader } from "@/components/site-header";
import { BRAND } from "@/lib/brand";
import { getNotionConfig } from "@/lib/notion/config";
import "./globals.css";

const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: `${BRAND.name} — ${BRAND.subtitle}`, template: `%s · ${BRAND.name}` },
  description: `${BRAND.tagline} Archives des événements, communautés partenaires et conventions, synchronisées avec Notion.`,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const notion = await getNotionConfig();
  return (
    <html lang="fr" className={`${jakarta.variable} ${geistMono.variable}`}>
      <body className="min-h-dvh overflow-x-clip bg-paper text-ink">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-card focus:bg-paper-2 focus:px-3 focus:py-2">
          Aller au contenu
        </a>
        <MotionProvider>
          <SiteHeader notionLive={Boolean(notion)} />
          <main id="contenu">{children}</main>
        </MotionProvider>
        <footer className="border-t border-line bg-paper px-gutter pb-14 pt-14">
          <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-10 md:flex-row md:items-start md:justify-between">
            <a href={BRAND.institutionUrl} target="_blank" rel="noreferrer" className="flex items-center gap-6">
              <Image src={BRAND.logo.src} alt={BRAND.logo.alt} width={96} height={64} className="h-16 w-auto" />
              <span className="flex flex-col">
                <span className="text-[18px] font-bold leading-[26px]">{BRAND.name}</span>
                <span className="text-[14px] text-ink-2">{BRAND.tagline}</span>
              </span>
            </a>
            <div className="flex flex-col gap-1.5 text-[13px] leading-[20px] text-stone md:items-end md:text-right">
              <span>{BRAND.photoCredit} · Auditorium : visuel d&apos;illustration</span>
              <span>{BRAND.illustrationNote} · {BRAND.footerNote}</span>
              <span>Projet étudiant, non affilié à l&apos;Institut français.</span>
            </div>
          </div>
        </footer>
        <p aria-hidden className="pointer-events-none fixed bottom-3 right-4 z-20 hidden border border-line bg-white px-2 py-0.5 font-mono text-[10.5px] tracking-[0.06em] text-stone md:block">
          Données de démonstration
        </p>
      </body>
    </html>
  );
}
