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

const FOOTER_LINKS = [
  { href: "/communautes", label: "Communautés" },
  { href: "/evenements", label: "Événements" },
  { href: "/impact", label: "Impact" },
  { href: "/recherche", label: BRAND.memoryName },
  { href: "/a-propos", label: "À propos" },
];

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
        <footer className="border-t border-line bg-paper px-gutter pb-8 pt-12">
          <div className="mx-auto w-full max-w-[1280px]">
            <div className="grid gap-10 md:grid-cols-[minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,1.3fr)_minmax(0,1fr)]">
              <Link href="/" aria-label={`${BRAND.name}. ${BRAND.tagline}`} className="flex flex-col gap-3 self-start">
                <Image src={BRAND.logo.src} alt={BRAND.logo.alt} width={BRAND.logo.width} height={BRAND.logo.height} unoptimized className="h-9 w-auto self-start" />
                <span className="max-w-[30ch] text-[14px] leading-[22px] text-ink-2">{BRAND.tagline}</span>
              </Link>
              <nav aria-label="Explorer le portail" className="flex flex-col gap-2 text-[14px] leading-[22px]">
                <span className="mono-label mb-1">Explorer</span>
                {FOOTER_LINKS.map((link) => (
                  <Link key={link.href} href={link.href} className="self-start text-ink-2 hover:text-blue">{link.label}</Link>
                ))}
              </nav>
              <address className="flex flex-col gap-2 text-[14px] not-italic leading-[22px] text-ink-2">
                <span className="mono-label mb-1">{BRAND.institution}</span>
                <span>{CONTACT.address}</span>
                <a href={CONTACT.phoneHref} className="self-start hover:text-blue">{CONTACT.phone}</a>
                <a href={`mailto:${CONTACT.email}`} className="self-start break-all hover:text-blue">{CONTACT.email}</a>
                <a href={BRAND.institutionUrl} target="_blank" rel="noreferrer" className="self-start font-semibold text-blue hover:text-blue-hover">Site officiel de l&apos;Institut</a>
              </address>
              <div className="flex flex-col gap-2 text-[14px] leading-[22px]">
                <span className="mono-label mb-1">Portail</span>
                <Link href="/confidentialite" className="self-start text-ink-2 hover:text-blue">Confidentialité et données personnelles</Link>
                {session.user ? (
                  <Link href="/gestion" className="self-start font-semibold text-blue hover:text-blue-hover">Espace de gestion</Link>
                ) : (
                  <Link href="/connexion" className="self-start font-semibold text-blue hover:text-blue-hover">Accès équipe IFT</Link>
                )}
                {admin ? (
                  <nav aria-label="Administration du portail" className="flex flex-col gap-2 font-semibold">
                    <Link href="/comptes" className="self-start text-blue hover:text-blue-hover">Comptes et rôles</Link>
                    <Link href="/journal" className="self-start text-blue hover:text-blue-hover">Journal d&apos;audit</Link>
                  </nav>
                ) : null}
              </div>
            </div>
            <p className="mt-10 border-t border-line pt-6 text-[12.5px] leading-[19px] text-stone">{BRAND.photoCredit} · Open source</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
