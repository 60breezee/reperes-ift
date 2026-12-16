import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { AdminProvider } from "@/components/admin";
import { MotionProvider } from "@/components/motion-provider";
import { SiteHeader } from "@/components/site-header";
import { getSessionInfo } from "@/lib/auth";
import { BRAND, CONTACT, PHOTOS } from "@/lib/brand";
import { originFromHeaders } from "@/lib/site";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

const DESCRIPTION = `${BRAND.tagline} Communautés tech de Lomé, événements, conventions, comptes rendus et impact auprès de la jeunesse.`;

export async function generateMetadata(): Promise<Metadata> {
  const h = await headers();
  const title = `${BRAND.name} — ${BRAND.subtitle}`;
  return {
    metadataBase: new URL(originFromHeaders((name) => h.get(name))),
    title: { default: title, template: `%s · ${BRAND.name}` },
    description: DESCRIPTION,
    alternates: { canonical: "./" },
    applicationName: BRAND.name,
    authors: [{ name: BRAND.institution, url: BRAND.institutionUrl }],
    openGraph: {
      type: "website",
      locale: "fr_FR",
      url: "./",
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
  const session = await getSessionInfo();
  const admin = session.user?.role === "ADMIN_IFT" && !session.pending;
  return (
    <html lang="fr" className={jakarta.variable}>
      <body className="min-h-dvh overflow-x-clip bg-paper text-ink">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-card focus:bg-paper-2 focus:px-3 focus:py-2">
          Aller au contenu
        </a>
        <AdminProvider session={session}>
          <MotionProvider>
            <SiteHeader />
            <main id="contenu">{children}</main>
          </MotionProvider>
        </AdminProvider>
        <footer className="border-t border-line bg-paper px-gutter pb-10 pt-10">
          <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-10 md:flex-row md:items-start md:justify-between">
            <Link href="/" aria-label={`${BRAND.name}. ${BRAND.tagline}`} className="flex flex-col gap-2">
              <Image src={BRAND.logo.src} alt={BRAND.logo.alt} width={BRAND.logo.width} height={BRAND.logo.height} unoptimized className="h-9 w-auto self-start" />
              <span className="text-[14px] text-ink-2">{BRAND.tagline}</span>
            </Link>
            <address className="flex flex-col gap-1.5 text-[13.5px] not-italic leading-[21px] text-ink-2 md:items-end md:text-right">
              <span className="font-semibold text-ink">{BRAND.institution}</span>
              <span>{CONTACT.address}</span>
              <span>
                <a href={CONTACT.phoneHref} className="hover:text-blue">{CONTACT.phone}</a> · <a href={`mailto:${CONTACT.email}`} className="hover:text-blue">{CONTACT.email}</a>
              </span>
              {admin ? (
                <nav aria-label="Administration du portail" className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold md:justify-end">
                  <Link href="/comptes" className="text-blue hover:text-blue-hover">Comptes et rôles</Link>
                  <Link href="/journal" className="text-blue hover:text-blue-hover">Journal d&apos;audit</Link>
                </nav>
              ) : null}
              <span className="mt-1.5 text-[12.5px] text-stone">
                {BRAND.photoCredit} · Open source · <Link href="/confidentialite" className="underline underline-offset-2 hover:text-blue">Confidentialité et données personnelles</Link>
              </span>
            </address>
          </div>
        </footer>
      </body>
    </html>
  );
}
