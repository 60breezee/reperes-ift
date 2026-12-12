import type { Metadata } from "next";
import { Cormorant_Garamond, Geist, Geist_Mono } from "next/font/google";
import Image from "next/image";
import { MotionProvider } from "@/components/motion-provider";
import { SiteHeader } from "@/components/site-header";
import { BRAND } from "@/lib/brand";
import { getNotionConfig } from "@/lib/notion/config";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: { default: `${BRAND.name} — ${BRAND.subtitle}`, template: `%s · ${BRAND.name}` },
  description: `${BRAND.tagline} Archives des événements, communautés partenaires et conventions, synchronisées avec Notion.`,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const notion = await getNotionConfig();
  return (
    <html lang="fr" className={`${geist.variable} ${geistMono.variable} ${cormorant.variable}`}>
      <body className="min-h-dvh overflow-x-clip bg-paper text-ink">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-card focus:bg-paper-2 focus:px-3 focus:py-2">
          Aller au contenu
        </a>
        <MotionProvider>
          <SiteHeader notionLive={Boolean(notion)} />
          <main id="contenu">{children}</main>
        </MotionProvider>
        <footer className="mt-24 border-t border-line px-gutter pb-14 pt-10 md:mt-28">
          <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
            <a href={BRAND.institutionUrl} target="_blank" rel="noreferrer" className="flex items-center gap-6">
              <Image src={BRAND.logo.src} alt={BRAND.logo.alt} width={96} height={64} className="h-16 w-auto" />
              <span className="flex flex-col">
                <span className="font-serif text-[24px] leading-[28px]">{BRAND.name}</span>
                <span className="text-[13px] text-stone">{BRAND.tagline}</span>
              </span>
            </a>
            <div className="flex flex-col gap-1 text-[13px] text-stone md:items-end md:text-right">
              <span>{BRAND.photoCredit} · Auditorium : visuel d&apos;illustration</span>
              <span>{BRAND.illustrationNote} · {BRAND.footerNote}</span>
            </div>
          </div>
        </footer>
        <p aria-hidden className="pointer-events-none fixed bottom-1.5 right-5 z-20 hidden md:block rounded-[4px] bg-paper px-2 py-0.5 font-mono text-[10.5px] tracking-[0.06em] text-stone">
          Données d&apos;illustration
        </p>
      </body>
    </html>
  );
}
