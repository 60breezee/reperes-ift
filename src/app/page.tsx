import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Search } from "lucide-react";
import { CommunitiesGrid } from "@/components/communities-grid";
import { EventTeaser } from "@/components/event-teaser";
import { Reveal, RevealGrid, RevealItem } from "@/components/reveal";
import { RobotIcon } from "@/components/robot-icon";
import { Band, Eyebrow, SectionHead, buttonClass } from "@/components/ui";
import { PUBLIC_ACTOR } from "@/lib/access/roles";
import { getScopedData } from "@/lib/auth";
import { BRAND, CONTACT, PHOTOS } from "@/lib/brand";
import { formatDate, todayIso } from "@/lib/dates";
import { isTechCommunity, techCommunityIds, techFirst } from "@/lib/tech";
import { formatNumber } from "@/lib/text";
import { toEventViews } from "@/lib/views";

export const dynamic = "force-dynamic";

/** Questions proposées : toutes trouvent leur réponse dans les informations publiques du portail. */
const QUESTIONS = ["Quelles communautés sont partenaires de l'IFT ?", "Quels sont les prochains événements ?", "Quelle est la capacité de la salle de conférence ?"];

const arrow = "size-4 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-[3px]";
const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

/**
 * Page d'accueil : vitrine publique de l'écosystème. Elle montre la même chose à tout le monde,
 * c'est-à-dire les seules informations publiques, quel que soit le compte connecté. Le suivi
 * (conventions, documents internes, indicateurs détaillés) se trouve dans l'espace de gestion.
 */
export default async function HomePage() {
  const data = await getScopedData(PUBLIC_ACTOR);
  const today = todayIso();
  const [stats, allEvents, allCommunities] = await Promise.all([data.getStats(today), data.listEvents({ sort: "date-asc" }), data.listCommunities()]);

  const communities = [...allCommunities.filter(isTechCommunity), ...allCommunities.filter((c) => !isTechCommunity(c))];
  const techCount = allCommunities.filter(isTechCommunity).length;
  const techIds = techCommunityIds(allCommunities);
  const held = allEvents.filter((e) => e.status !== "annule");
  const upcoming = techFirst(held.filter((e) => e.endDate >= today), techIds);
  // Sans rendez-vous annoncé, la page montre les plus récents plutôt qu'une section vide.
  const shown = toEventViews(upcoming.length ? upcoming.slice(0, 3) : held.filter((e) => e.endDate < today).reverse().slice(0, 3), allCommunities, [], today);

  // Uniquement des chiffres calculés sur les fiches publiées ; un indicateur sans donnée n'est pas affiché.
  const figures = [
    { value: stats.communitiesTotal, label: plural(stats.communitiesTotal, "communauté recensée", "communautés recensées"), detail: techCount ? `dont ${techCount} ${plural(techCount, "communauté tech", "communautés tech")}` : null },
    { value: stats.eventsTotal, label: plural(stats.eventsTotal, "événement enregistré", "événements enregistrés"), detail: stats.eventsPast ? `dont ${stats.eventsPast} déjà ${plural(stats.eventsPast, "tenu", "tenus")}` : null },
    { value: stats.eventsUpcoming, label: "rendez-vous à venir", detail: "à l'agenda du portail" },
    {
      value: stats.attendeesTotal,
      label: plural(stats.attendeesTotal, "participant relevé", "participants relevés"),
      detail: `sur ${stats.eventsWithAttendance} ${plural(stats.eventsWithAttendance, "événement", "événements")}`,
    },
  ].filter((f) => f.value > 0);

  return (
    <>
      {/* Entrée en matière */}
      <section aria-labelledby="accueil-titre" className="px-gutter pb-16 pt-12 md:pb-24 md:pt-20">
        <div className="mx-auto grid w-full max-w-[1280px] items-center gap-12 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-16">
          <Reveal className="min-w-0">
            <Eyebrow>{BRAND.name} · {BRAND.institution} · Lomé</Eyebrow>
            <h1 id="accueil-titre" className="mt-5 text-balance text-[40px] font-bold leading-[46px] tracking-[-0.03em] text-ink md:text-[58px] md:leading-[64px] xl:text-[68px] xl:leading-[74px]">
              L’écosystème numérique du Togo <span className="text-blue">prend forme ici.</span>
            </h1>
            <p className="mt-6 max-w-[560px] text-[17px] leading-[28px] text-ink-2 md:text-[19px] md:leading-[31px]">
              Découvrez les communautés, leurs initiatives et les opportunités qui font avancer le numérique.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/communautes" className={`${buttonClass.primary} group h-12 px-6 text-[15px]`}>
                Explorer les communautés <ArrowRight aria-hidden className={arrow} strokeWidth={1.8} />
              </Link>
              <Link href="/evenements" className={`${buttonClass.secondary} h-12 px-6 text-[15px]`}>
                Découvrir les événements
              </Link>
            </div>
          </Reveal>
          <Reveal delay={0.08} className="min-w-0">
            <figure>
              <div className="relative">
                <span aria-hidden className="dot-motif absolute -right-5 -top-5 hidden h-[52%] w-[42%] opacity-40 md:block" />
                <span aria-hidden className="absolute -bottom-3 -left-3 hidden h-24 w-24 bg-blue md:block" />
                <div className="relative aspect-[4/3] overflow-hidden border border-line bg-surface">
                  <Image src={PHOTOS.techMeetUp.src} alt={PHOTOS.techMeetUp.alt} fill priority sizes="(min-width: 1024px) 46vw, 100vw" className="photo object-cover" />
                </div>
              </div>
              <figcaption className="mt-6 text-[12.5px] leading-[18px] text-stone">Un Tech Meet-Up à l’{BRAND.institution} · {PHOTOS.techMeetUp.credit}</figcaption>
            </figure>
          </Reveal>
        </div>
      </section>

      {/* Communautés */}
      <Band tone="grey" label="Communautés">
        <SectionHead
          eyebrow="Communautés"
          title="Celles qui animent l’écosystème"
          lead="Collectifs tech, associations et partenaires qui organisent leurs rendez-vous avec l’Institut Français du Togo."
          aside={
            <Link href="/communautes" className={buttonClass.link}>
              Tout l’annuaire ({allCommunities.length}) <ArrowRight aria-hidden className={arrow} strokeWidth={1.8} />
            </Link>
          }
        />
        {communities.length ? (
          <CommunitiesGrid communities={communities.slice(0, 6)} />
        ) : (
          <p className="max-w-[60ch] text-[16px] leading-[27px] text-ink-2">Les premières communautés seront présentées ici dès leur publication par l’équipe de l’IFT.</p>
        )}
      </Band>

      {/* Chiffres */}
      {figures.length ? (
        <section aria-labelledby="chiffres-titre" className="bg-blue px-gutter py-16 text-white md:py-20">
          <div className="mx-auto w-full max-w-[1280px]">
            <Reveal className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <h2 id="chiffres-titre" className="text-[28px] font-bold leading-[36px] tracking-[-0.02em] md:text-[36px] md:leading-[44px]">{BRAND.name} en quelques chiffres</h2>
              <p className="text-[13px] leading-[19px] text-white/80">Calculés sur les fiches publiées du portail, au {formatDate(today)}.</p>
            </Reveal>
            <RevealGrid as="ul" className="mt-10 grid grid-cols-2 gap-x-8 gap-y-10 lg:grid-cols-4">
              {figures.map((f) => (
                <RevealItem as="li" key={f.label} className="min-w-0 border-t border-white/30 pt-5">
                  <span className="block text-[48px] font-bold leading-[52px] tracking-[-0.04em] tabular-nums md:text-[68px] md:leading-[72px]">{formatNumber(f.value)}</span>
                  <span className="mt-2 block text-[15px] font-semibold leading-[22px]">{f.label}</span>
                  {f.detail ? <span className="mt-0.5 block text-[13px] leading-[19px] text-white/80">{f.detail}</span> : null}
                </RevealItem>
              ))}
            </RevealGrid>
          </div>
        </section>
      ) : null}

      {/* Événements */}
      <Band label="Événements">
        <SectionHead
          eyebrow="Événements"
          title={upcoming.length ? "Les prochains rendez-vous" : "Les derniers rendez-vous"}
          lead={
            upcoming.length
              ? "Rencontres, ateliers et meet-ups ouverts au public, à l’Institut Français du Togo et hors les murs."
              : "Aucun rendez-vous n’est annoncé pour l’instant. Voici les plus récents ; les prochains paraîtront à l’agenda."
          }
          aside={
            <Link href="/evenements" className={buttonClass.link}>
              Tout l’agenda <ArrowRight aria-hidden className={arrow} strokeWidth={1.8} />
            </Link>
          }
        />
        {shown.length ? (
          <RevealGrid as="ul" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((e) => (
              <RevealItem as="li" key={e.id} className="min-w-0">
                <EventTeaser event={e} showYear />
              </RevealItem>
            ))}
          </RevealGrid>
        ) : (
          <p className="max-w-[60ch] text-[16px] leading-[27px] text-ink-2">Les rendez-vous seront annoncés ici dès leur publication par l’équipe de l’IFT.</p>
        )}
      </Band>

      {/* Impact */}
      <Band tone="grey" label="Impact">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
          <Reveal className="min-w-0">
            <Eyebrow className="mb-3">Impact</Eyebrow>
            <h2 className="text-balance text-[28px] font-bold leading-[36px] tracking-[-0.02em] md:text-[36px] md:leading-[44px]">Rendre visible ce que les communautés construisent</h2>
            <p className="mt-4 max-w-[520px] text-[16px] leading-[27px] text-ink-2">
              Chaque rendez-vous laisse une trace : combien de personnes sont venues, ce qui s’y est fait, ce qui a suivi. {BRAND.name} réunit ces éléments pour montrer, chiffres à l’appui, ce que l’écosystème apporte à la jeunesse.
            </p>
            <Link href="/impact" className={`${buttonClass.link} mt-7`}>
              Voir les indicateurs d’impact <ArrowRight aria-hidden className={arrow} strokeWidth={1.8} />
            </Link>
          </Reveal>
          <RevealGrid as="ol" className="min-w-0 border-t border-line-strong">
            {[
              { title: "Des participants relevés", text: "Après chaque événement, l’effectif est enregistré sur sa fiche. Seul le nombre est publié, jamais les noms." },
              { title: "Des comptes rendus", text: "Les comptes rendus que l’IFT choisit de rendre publics sont consultables par tous, événement par événement." },
              { title: "Des données protégées", text: "Les conventions, les documents internes et les coordonnées des personnes restent réservés à l’équipe de l’IFT." },
            ].map((step, i) => (
              <RevealItem as="li" key={step.title} className="grid grid-cols-[44px_minmax(0,1fr)] gap-x-4 border-b border-line-strong py-6 md:grid-cols-[64px_minmax(0,1fr)]">
                <span aria-hidden className="text-[15px] font-semibold tabular-nums text-blue">0{i + 1}</span>
                <span className="min-w-0">
                  <span className="block text-[18px] font-bold leading-[26px] tracking-[-0.01em]">{step.title}</span>
                  <span className="mt-1.5 block max-w-[52ch] text-[15px] leading-[25px] text-ink-2">{step.text}</span>
                </span>
              </RevealItem>
            ))}
          </RevealGrid>
        </div>
      </Band>

      {/* Repères Intelligence */}
      <Band label={`${BRAND.name} Intelligence`}>
        <div className="mx-auto max-w-[860px] text-center">
          <Reveal>
            <p className="mono-label inline-flex items-center gap-2">
              <RobotIcon className="size-[18px] text-blue" /> {BRAND.name} Intelligence
            </p>
            <h2 className="mt-4 text-balance text-[28px] font-bold leading-[36px] tracking-[-0.02em] md:text-[36px] md:leading-[44px]">Posez votre question, la réponse cite ses sources</h2>
            <p className="mx-auto mt-4 max-w-[600px] text-[16px] leading-[27px] text-ink-2">
              La {BRAND.memoryName} cherche dans les communautés, les événements et les espaces du portail. Sans compte, elle ne s’appuie que sur les informations publiques : les données internes restent protégées.
            </p>
          </Reveal>
          <Reveal delay={0.06}>
            <form action="/recherche" method="get" role="search" aria-label={`Interroger la ${BRAND.memoryName}`} className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-stretch">
              <label className="flex h-14 min-w-0 flex-1 items-center gap-3 border border-line-strong bg-white px-4 transition-colors focus-within:border-blue">
                <Search aria-hidden className="size-[18px] shrink-0 text-blue" strokeWidth={1.7} />
                <span className="sr-only">Votre question</span>
                <input name="q" type="search" required minLength={3} maxLength={300} placeholder="Ex. Quels événements ont lieu ce mois-ci ?" className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-stone" />
              </label>
              <button type="submit" className={`${buttonClass.primary} h-14 px-7 text-[15px]`}>Interroger</button>
            </form>
            <ul aria-label="Questions suggérées" className="mt-5 flex flex-wrap justify-center gap-2">
              {QUESTIONS.map((q) => (
                <li key={q}>
                  <Link href={`/recherche?q=${encodeURIComponent(q)}`} className="inline-flex min-h-9 items-center rounded-card border border-line px-3 py-1.5 text-left text-[13.5px] font-medium leading-[19px] text-ink-2 transition-colors hover:border-blue hover:text-blue">
                    {q}
                  </Link>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </Band>

      {/* Rôle de l'IFT et participation */}
      <Band tone="grey" label={BRAND.institution}>
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
          <Reveal className="min-w-0">
            <div className="relative aspect-[16/10] overflow-hidden border border-line bg-white">
              <Image src={PHOTOS.jardins.src} alt={PHOTOS.jardins.alt} fill sizes="(min-width: 1024px) 46vw, 100vw" className="photo object-cover" />
            </div>
            <Eyebrow className="mb-3 mt-8">{BRAND.institution}</Eyebrow>
            <h2 className="text-balance text-[28px] font-bold leading-[36px] tracking-[-0.02em] md:text-[36px] md:leading-[44px]">Un lieu et une équipe aux côtés des communautés</h2>
            <p className="mt-4 max-w-[540px] text-[16px] leading-[27px] text-ink-2">
              L’Institut Français du Togo accueille les rendez-vous des communautés dans ses espaces, de la médiathèque à la scène Jimi Hope, et garde avec elles la mémoire de ce qui s’y construit.
            </p>
            <Link href="/a-propos" className={`${buttonClass.link} mt-7`}>
              En savoir plus sur {BRAND.name} <ArrowRight aria-hidden className={arrow} strokeWidth={1.8} />
            </Link>
          </Reveal>
          <Reveal delay={0.06} className="min-w-0 lg:pt-2">
            <h3 className="mono-label">Comment participer</h3>
            <ul className="mt-4 border-t border-line-strong">
              {[
                { href: "/communautes", title: "Découvrir les communautés", text: "Parcourez l’annuaire, par domaine et par thématique, et trouvez celle qui vous ressemble.", external: false },
                { href: "/evenements", title: "Venir aux événements", text: "Consultez l’agenda, ajoutez un rendez-vous à votre calendrier et partagez-le autour de vous.", external: false },
                { href: `mailto:${CONTACT.email}`, title: "Écrire à l’équipe de l’IFT", text: `Pour présenter votre communauté ou proposer un rendez-vous : ${CONTACT.email}`, external: true },
              ].map((way) => {
                const Arrow = way.external ? ArrowUpRight : ArrowRight;
                const body = (
                  <>
                    <span className="min-w-0">
                      <span className="block text-[19px] font-bold leading-[27px] tracking-[-0.01em] transition-colors group-hover:text-blue">{way.title}</span>
                      <span className="mt-1 block max-w-[46ch] break-words text-[14.5px] leading-[23px] text-ink-2">{way.text}</span>
                    </span>
                    <Arrow aria-hidden className={`${arrow} mt-1.5 shrink-0 text-blue`} strokeWidth={1.8} />
                  </>
                );
                const row = "group flex items-start justify-between gap-5 border-b border-line-strong py-6";
                return <li key={way.href}>{way.external ? <a href={way.href} className={row}>{body}</a> : <Link href={way.href} className={row}>{body}</Link>}</li>;
              })}
            </ul>
          </Reveal>
        </div>
      </Band>
    </>
  );
}
