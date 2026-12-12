import { CommunitiesGrid, ConventionWatch } from "@/components/communities-grid";
import { HomeCollection } from "@/components/home/home-collection";
import { Timeline } from "@/components/home/timeline";
import { NotionBand } from "@/components/notion-band";
import { Band, SectionHead, buttonClass } from "@/components/ui";
import { VENUES } from "@/lib/brand";
import { todayIso } from "@/lib/dates";
import { SEASONS } from "@/lib/demo/seasons";
import { getNotionConfig } from "@/lib/notion/config";
import { getRepository } from "@/lib/repository";
import { toEventViews, venueStats } from "@/lib/views";
import Link from "next/link";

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
      <HomeCollection venues={venues} events={toEventViews(events, communities, documents, today)} today={today} />

      <Band tone="grey" id="communautes" label="Communautés partenaires">
        <SectionHead
          eyebrow="Communautés partenaires"
          title="Celles et ceux qui font vivre l’IFT"
          lead="Associations, collectifs et communautés tech qui co-organisent la programmation, avec leurs référents et leurs conventions."
          aside={<Link href="/communautes" className={buttonClass.secondary}>Toutes les communautés</Link>}
        />
        <CommunitiesGrid communities={featured} eventCounts={eventCounts} />
        <div className="mt-8">
          <ConventionWatch alerts={alerts} />
        </div>
      </Band>

      <Band label="Frise des saisons">
        <SectionHead eyebrow="Frise · données de démonstration" title="Huit saisons d’archives" />
        <Timeline seasons={SEASONS} currentYear={Number(today.slice(0, 4))} />
      </Band>

      <Band tone="grey" label="Notion">
        <NotionBand bases={bases} live={Boolean(notion)} lastSync={logs[0]?.timestamp ?? null} />
      </Band>
    </>
  );
}
