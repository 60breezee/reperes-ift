import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { MotionProvider } from "@/components/motion-provider";
import { SiteHeader } from "@/components/site-header";
import { BRAND, CONTACT } from "@/lib/brand";
import "./globals.css";

const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: `${BRAND.name} — ${BRAND.subtitle}`, template: `%s · ${BRAND.name}` },
  description: `${BRAND.tagline} Agenda, archives des événements et organisations partenaires de l'Institut Français du Togo.`,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${jakarta.variable} ${geistMono.variable}`}>
      <body className="min-h-dvh overflow-x-clip bg-paper text-ink">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-card focus:bg-paper-2 focus:px-3 focus:py-2">
          Aller au contenu
        </a>
        <MotionProvider>
          <SiteHeader />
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
            <address className="flex flex-col gap-1.5 text-[13.5px] not-italic leading-[21px] text-ink-2 md:items-end md:text-right">
              <span className="font-semibold text-ink">{BRAND.institution}</span>
              <span>{CONTACT.address}</span>
              <span>
                <a href={CONTACT.phoneHref} className="hover:text-blue">{CONTACT.phone}</a> · <a href={`mailto:${CONTACT.email}`} className="hover:text-blue">{CONTACT.email}</a>
              </span>
              <span className="mt-1.5 text-[12.5px] text-stone">{BRAND.photoCredit}</span>
              <Link href="/notion" className="text-[12.5px] text-stone underline-offset-4 hover:text-ink hover:underline">Espace équipe</Link>
            </address>
          </div>
        </footer>
      </body>
    </html>
  );
}
