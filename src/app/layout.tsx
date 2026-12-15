import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { headers } from "next/headers";
import Image from "next/image";
import { AdminProvider } from "@/components/admin";
import { MotionProvider } from "@/components/motion-provider";
import { SiteHeader } from "@/components/site-header";
import { isAdmin } from "@/lib/auth";
import { BRAND, CONTACT, PHOTOS } from "@/lib/brand";
import { originFromHeaders } from "@/lib/site";
import "./globals.css";

const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

const DESCRIPTION = `${BRAND.tagline} Communautés tech de Lomé, événements, conventions, comptes rendus et impact auprès de la jeunesse.`;

export async function generateMetadata(): Promise<Metadata> {
  const h = await headers();
  const title = `${BRAND.name} — ${BRAND.subtitle}`;
  return {
    metadataBase: new URL(originFromHeaders((name) => h.get(name))),
    title: { default: title, template: `%s · ${BRAND.name}` },
    description: DESCRIPTION,
    applicationName: BRAND.name,
    authors: [{ name: BRAND.institution, url: BRAND.institutionUrl }],
    openGraph: {
      type: "website",
      locale: "fr_FR",
      siteName: BRAND.name,
      title,
      description: DESCRIPTION,
      images: [{ url: PHOTOS.facade.src, width: 1600, height: 1067, alt: PHOTOS.facade.alt }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: DESCRIPTION,
      images: [PHOTOS.facade.src],
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const admin = await isAdmin();
  return (
    <html lang="fr" className={`${jakarta.variable} ${geistMono.variable}`}>
      <body className="min-h-dvh overflow-x-clip bg-paper text-ink">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-card focus:bg-paper-2 focus:px-3 focus:py-2">
          Aller au contenu
        </a>
        <AdminProvider initialAdmin={admin}>
          <MotionProvider>
            <SiteHeader />
            <main id="contenu">{children}</main>
          </MotionProvider>
        </AdminProvider>
        <footer className="border-t border-line bg-paper px-gutter pb-10 pt-10">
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
              <span className="mt-1.5 text-[12.5px] text-stone">{BRAND.photoCredit} · Code source sous licence MIT</span>
            </address>
          </div>
        </footer>
      </body>
    </html>
  );
}
