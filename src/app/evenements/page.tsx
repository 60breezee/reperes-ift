import Link from "next/link";
import { EventCalendar } from "@/components/event-calendar";
import { EventTable } from "@/components/event-table";
import { PageHeader, Panel, buttonClass } from "@/components/ui";
import { CATEGORY_LABELS, EVENT_STATUS, SPACES } from "@/lib/labels";
import { getRepository } from "@/lib/repository";
import { eventFiltersSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const metadata = { title: "Archives" };

export default async function EventsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]).filter(([, v]) => v));
  const view = raw.vue === "calendrier" ? "calendrier" : "liste";
  const parsed = eventFiltersSchema.safeParse(raw);
  const filters = parsed.success ? parsed.data : {};
  const repo = await getRepository();
  const [events, communities] = await Promise.all([
    repo.listEvents({ ...filters, sort: view === "calendrier" ? "date-asc" : filters.sort }),
    repo.listCommunities(),
  ]);
  const query = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ ...(raw as Record<string, string>), ...extra });
    return `/evenements?${p.toString()}`;
  };
  const select = (name: string, label: string, options: [string, string][]) => (
    <label className="flex min-w-0 flex-col gap-1 text-[13px] text-fg-2">
      {label}
      <select name={name} defaultValue={(raw[name] as string) ?? ""} className="h-9 w-full min-w-0 rounded-control border border-line-strong bg-surface px-2 text-sm text-fg">
        <option value="">Tous</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <>
      <PageHeader title="Archives" description={`${events.length} événement${events.length > 1 ? "s" : ""} correspondant${events.length > 1 ? "s" : ""} aux filtres.`} />
      <form method="get" className="mb-6 grid grid-cols-2 gap-3 rounded-panel border border-line bg-surface p-4 md:grid-cols-4 lg:grid-cols-7">
        <input type="hidden" name="vue" value={view} />
        <label className="col-span-2 flex min-w-0 flex-col gap-1 text-[13px] text-fg-2">
          Recherche
          <input name="q" defaultValue={(raw.q as string) ?? ""} placeholder="Titre, lieu, notes…" className="h-9 rounded-control border border-line-strong px-3 text-sm text-fg" />
        </label>
        {select("space", "Espace IFT", Object.entries(SPACES).map(([k, v]) => [k, v.label]))}
        {select("category", "Catégorie", Object.entries(CATEGORY_LABELS))}
        {select("status", "Statut", Object.entries(EVENT_STATUS).map(([k, v]) => [k, v.label]))}
        {select("communityId", "Communauté", communities.map((c) => [c.id, c.name]))}
        {select("year", "Année", ["2025", "2026", "2027"].map((y) => [y, y]))}
        <div className="col-span-2 flex flex-wrap items-end gap-2 md:col-span-4 lg:col-span-7">
          <button type="submit" className={buttonClass.primary}>
            Filtrer
          </button>
          <Link href={`/evenements?vue=${view}`} className={buttonClass.secondary}>
            Réinitialiser
          </Link>
          <div role="group" aria-label="Affichage" className="ml-auto flex rounded-control border border-line-strong p-0.5">
            {(["liste", "calendrier"] as const).map((v) => (
              <Link
                key={v}
                href={query({ vue: v })}
                aria-current={view === v ? "true" : undefined}
                className={`rounded px-3 py-1.5 text-[13px] font-medium ${view === v ? "bg-accent-soft text-accent" : "text-fg-2"}`}
              >
                {v === "liste" ? "Liste" : "Calendrier"}
              </Link>
            ))}
          </div>
        </div>
      </form>
      {!parsed.success ? <p className="mb-4 text-err">Filtres invalides : ils ont été ignorés.</p> : null}
      <Panel>{view === "calendrier" ? <EventCalendar events={events} /> : <EventTable events={events} empty="Aucun résultat pour ces filtres." />}</Panel>
    </>
  );
}
