import { CommunitiesGrid, ConventionWatch } from "@/components/communities-grid";
import { HomeCollection } from "@/components/home/home-collection";
import { Timeline } from "@/components/home/timeline";
import { NotionBand } from "@/components/notion-band";
import { Eyebrow } from "@/components/ui";
import { VENUES } from "@/lib/brand";
import { todayIso } from "@/lib/dates";
import { SEASONS } from "@/lib/demo/seasons";
import { getNotionConfig } from "@/lib/notion/config";
import { getRepository } from "@/lib/repository";
import { toEventViews, venueStats } from "@/lib/views";

export const dynamic = "force-dynamic";

/** Communautés mises en avant sur la page d'accueil (ordre de la grille 3 × 2). */
const FEATURED = ["com-notion-togo", "com-lpt", "com-figma-lome", "com-cine-club", "com-plume", "com-univ-lome"];

export default async function HomePage() {
  const repo = await getRepository();
  const today = todayIso();
  const [events, communities, documents, alerts, logs, notion] = await Promise.all([
    repo.listEvents({ sort: "date-desc" }),
    repo.listCommunities(),
    repo.listDocuments(),
    repo.getConventionAlerts({ today }),
    repo.listSyncLogs(1),
    getNotionConfig(),
  ]);

  const venues = VENUES.map((v) => ({ ...v, ...venueStats(events, v.space) }));
  const featured = FEATURED.map((id) => communities.find((c) => c.id === id)).filter((c) => c !== undefined);
  const eventCounts = Object.fromEntries(communities.map((c) => [c.id, events.filter((e) => e.communityIds.includes(c.id)).length]));
  const bases = [
    { label: "Événements", count: events.length },
    { label: "Communautés", count: communities.length },
    { label: "Conventions", count: documents.filter((d) => d.type === "convention").length },
    { label: "Documents", count: documents.length },
  ];

  return (
    <>
      <HomeCollection venues={venues} events={toEventViews(events, communities, documents)} today={today} />

      <section id="communautes" aria-labelledby="communautes-titre" className="scroll-mt-6 px-gutter pt-24 md:pt-[110px]">
        <Eyebrow>Communautés partenaires</Eyebrow>
        <h2 id="communautes-titre" className="mt-3.5 font-serif text-[42px] font-light leading-[44px] tracking-[-0.015em] md:text-[56px] md:leading-[56px]">
          Celles et ceux qui font vivre l’IFT
        </h2>
        <p className="mt-3.5 max-w-[520px] text-[16px] text-ink-2">
          Associations, collectifs et communautés tech qui co-organisent la programmation, avec leurs référents et leurs conventions.
        </p>
        <div className="mt-11">
          <CommunitiesGrid communities={featured} eventCounts={eventCounts} />
        </div>
        <div className="mt-10">
          <ConventionWatch alerts={alerts} />
        </div>
      </section>

      <section aria-labelledby="frise-titre" className="px-gutter pt-24 md:pt-[110px]">
        <Eyebrow>Frise · données d&apos;illustration</Eyebrow>
        <h2 id="frise-titre" className="mt-3.5 font-serif text-[42px] font-light leading-[44px] tracking-[-0.015em] md:text-[56px] md:leading-[56px]">
          Huit saisons d’archives
        </h2>
        <Timeline seasons={SEASONS} currentYear={Number(today.slice(0, 4))} />
      </section>

      <NotionBand bases={bases} live={Boolean(notion)} lastSync={logs[0]?.timestamp ?? null} />
    </>
  );
}
