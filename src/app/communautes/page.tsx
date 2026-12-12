import Link from "next/link";
import { ConventionWatch } from "@/components/communities-grid";
import { Page, PageIntro, Status } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { PARTNERSHIP_STATUS } from "@/lib/labels";
import { getRepository } from "@/lib/repository";
import { formatNumber } from "@/lib/text";
import { CONVENTION_SHORT } from "@/lib/views";

export const dynamic = "force-dynamic";
export const metadata = { title: "Communautés" };

export default async function CommunitiesPage() {
  const repo = await getRepository();
  const [communities, alerts, events] = await Promise.all([repo.listCommunities(), repo.getConventionAlerts(), repo.listEvents()]);
  return (
    <Page>
      <PageIntro
        eyebrow={`Communautés partenaires · ${communities.length}`}
        title={<>Celles et ceux qui font <em className="font-normal italic">vivre</em> l’IFT</>}
        lead="Annuaire des associations, collectifs et communautés qui co-organisent la programmation, avec leurs référents et le suivi de leurs conventions."
      />
      <ConventionWatch alerts={alerts} />
      <ul className="mt-12 grid gap-px border-y border-line bg-line md:grid-cols-2">
        {communities.map((c, i) => {
          const conv = CONVENTION_SHORT[c.conventionStatus];
          const partnership = PARTNERSHIP_STATUS[c.partnershipStatus];
          const count = events.filter((e) => e.communityIds.includes(c.id)).length;
          return (
            <li key={c.id} className="min-w-0 bg-paper md:px-8 md:[&:nth-child(odd)]:pl-0 md:[&:last-child:nth-child(odd)]:col-span-2">
              <Link href={`/communautes/${c.slug}`} className="group flex h-full flex-col py-7">
                <span className="flex items-center justify-between gap-3">
                  <span className="mono-label truncate">N° {String(i + 1).padStart(2, "0")} · {c.domain}</span>
                  <Status tone={partnership.tone}>{partnership.label}</Status>
                </span>
                <span className="mt-2 font-serif text-[30px] leading-[32px] transition-colors group-hover:text-blue">{c.name}</span>
                <span className="mt-2 line-clamp-2 text-[14px] leading-[22px] text-ink-2">{c.description}</span>
                <span className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-3 text-[13px] text-ink-2">
                  <span><b className="block font-serif text-[26px] font-normal leading-none text-ink">{count}</b>événements co-organisés</span>
                  {c.memberCount ? <span><b className="block font-serif text-[26px] font-normal leading-none text-ink">{formatNumber(c.memberCount)}</b>membres</span> : null}
                  <span className="pb-0.5">
                    <Status tone={conv.tone}>{conv.label}</Status>
                    <span className="block">{c.conventionEndDate ? `jusqu'au ${formatDate(c.conventionEndDate)}` : "convention"}</span>
                  </span>
                </span>
                <span className="mt-4 text-[13px] text-stone">Référent : {c.contactName}, {c.contactRole.toLowerCase()}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
