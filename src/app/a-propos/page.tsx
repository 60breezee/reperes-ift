import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Page, PageIntro, Panel, buttonClass } from "@/components/ui";
import { BRAND, CONTACT, PHOTOS } from "@/lib/brand";

export const metadata = {
  title: "À propos",
  description: `${BRAND.name} présente les communautés technologiques du Togo, leurs événements et leur impact, avec l'${BRAND.institution}.`,
};

const text = "max-w-[68ch] text-[16px] leading-[27px] text-ink-2";
const list = `${text} flex flex-col gap-2.5`;

/** Présentation du portail : ce qu'il montre au public, ce qui reste réservé, et comment y prendre part. */
export default function AboutPage() {
  return (
    <Page>
      <PageIntro
        eyebrow={`À propos · ${BRAND.institution}`}
        title={`${BRAND.name}, la vitrine des communautés tech du Togo`}
        lead={`${BRAND.name} réunit en un même lieu les communautés technologiques, leurs rendez-vous et ce qu'ils apportent à la jeunesse. Le portail est tenu par l'${BRAND.institution}.`}
      />
      <div className="grid gap-14 pb-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-20">
        <div className="flex min-w-0 flex-col gap-12">
          <Panel title="Ce que vous trouvez ici">
            <ul className={list}>
              <li><strong className="text-ink">Un annuaire des communautés</strong> : leur présentation, leurs domaines, leurs pages publiques et leurs rendez-vous passés et à venir.</li>
              <li><strong className="text-ink">Un agenda des événements</strong> : date, horaire, lieu, organisateurs, intervenants et informations pratiques, avec l&apos;ajout au calendrier et le partage.</li>
              <li><strong className="text-ink">Des indicateurs d&apos;impact</strong> : les participants relevés et les comptes rendus que l&apos;IFT rend publics.</li>
              <li><strong className="text-ink">Une recherche en langage naturel</strong> : la {BRAND.memoryName} répond à partir des informations du portail et cite ses sources.</li>
            </ul>
          </Panel>

          <Panel title={`Le rôle de l'${BRAND.institution}`}>
            <p className={text}>
              L&apos;Institut accueille les rendez-vous des communautés dans ses espaces, à Lomé, et tient ce portail : son équipe publie les fiches des communautés et des événements, relève la participation et archive les comptes rendus. Chaque information présentée au public est saisie ou validée par elle.
            </p>
          </Panel>

          <Panel title="Ce qui reste réservé">
            <p className={text}>
              La consultation du portail est libre et ne demande aucun compte. Le suivi des conventions, les documents internes, les coordonnées des personnes et les listes de participants ne sont jamais publiés : ils sont réservés à l&apos;équipe de l&apos;IFT et, pour leur seule communauté, aux responsables de communauté. Le détail figure sur la page{" "}
              <Link href="/confidentialite" className="font-semibold text-blue hover:text-blue-hover">Confidentialité et données personnelles</Link>.
            </p>
          </Panel>

          <Panel title="Prendre part">
            <ul className={list}>
              <li>Parcourez <Link href="/communautes" className="font-semibold text-blue hover:text-blue-hover">l&apos;annuaire des communautés</Link> et rejoignez celle qui vous correspond par ses pages publiques.</li>
              <li>Consultez <Link href="/evenements" className="font-semibold text-blue hover:text-blue-hover">l&apos;agenda</Link> et venez aux rendez-vous ouverts au public.</li>
              <li>
                Vous animez une communauté ou souhaitez proposer un rendez-vous ? Écrivez à l&apos;équipe de l&apos;IFT :{" "}
                <a href={`mailto:${CONTACT.email}`} className="break-words font-semibold text-blue hover:text-blue-hover">{CONTACT.email}</a>.
              </li>
            </ul>
          </Panel>
        </div>

        <aside className="min-w-0">
          <div className="relative aspect-[4/3] overflow-hidden border border-line bg-surface">
            <Image src={PHOTOS.facade.src} alt={PHOTOS.facade.alt} fill priority sizes="(min-width: 1024px) 440px, 100vw" className="photo object-cover" />
          </div>
          <address className="mt-6 flex flex-col gap-1.5 border-t border-line pt-5 text-[14.5px] not-italic leading-[23px] text-ink-2">
            <span className="text-[16px] font-bold text-ink">{BRAND.institution}</span>
            <span>{CONTACT.address}</span>
            <a href={CONTACT.phoneHref} className="hover:text-blue">{CONTACT.phone}</a>
            <a href={`mailto:${CONTACT.email}`} className="break-words hover:text-blue">{CONTACT.email}</a>
          </address>
          <a href={BRAND.institutionUrl} target="_blank" rel="noreferrer" className={`${buttonClass.link} mt-5`}>
            Site officiel de l&apos;Institut <ArrowRight aria-hidden className="size-4 transition-transform duration-200 group-hover:translate-x-[3px]" strokeWidth={1.8} />
          </a>
        </aside>
      </div>
    </Page>
  );
}
