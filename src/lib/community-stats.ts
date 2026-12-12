import type { CommunityStats } from "@/components/communities-grid";
import type { Community, Convention, Event } from "./types";

/** Événements, participants relevés et conventions de chaque communauté (fiches « À valider » exclues). */
export function communityStats(communities: Community[], allEvents: Event[], conventions: Convention[]): Record<string, CommunityStats> {
  const events = allEvents.filter((e) => e.status !== "a-valider");
  return Object.fromEntries(
    communities.map((c) => {
      const linked = events.filter((e) => e.communityIds.includes(c.id));
      const measured = linked.filter((e) => typeof e.actualAttendees === "number");
      return [
        c.id,
        {
          events: linked.length,
          measured: measured.length,
          attendees: measured.reduce((s, e) => s + (e.actualAttendees ?? 0), 0),
          conventions: conventions.filter((x) => x.communityId === c.id).length,
        },
      ];
    }),
  );
}
